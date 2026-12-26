import { afterNextRender, ChangeDetectionStrategy, Component, DestroyRef, effect, ElementRef, inject, input, signal, viewChild } from '@angular/core';
import { DataService } from '../core/data.service';
import { I18nService } from '../core/i18n.service';
import { PROFILES, pickQuality, type Quality } from './quality';
import { addLiveEffects, type SceneLive } from './live-effects';
import { RADIUS, buildScene, loadData, type BuiltScene, type SceneSources } from './scene-builder';
import type { TerrainTile } from './terrain';

/** Live low-poly diorama of ~500 m around a place: real terrain, buildings, roads, water, greenery and the real sun. */
@Component({
  selector: 'cs-scene',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="frame" [class.ready]="state() === 'ready'" role="img" [attr.aria-label]="i18n.t('scene.label')">
      <canvas #canvas></canvas>
      @if (state() === 'loading') { <div class="veil"><span class="rise"></span><span>{{ i18n.t('scene.loading') }}</span></div> }
      @if (!quiet() && (state() === 'error' || state() === '2d')) { <div class="veil"><span>{{ i18n.t(state() === '2d' ? 'scene.flat' : 'scene.error') }}</span></div> }
    </div>
  `,
  styles: `
    :host { display: block; }
    .frame { position: relative; width: 100%; height: 100%; }
    canvas { position: absolute; inset: 0; width: 100%; height: 100%; display: block; opacity: 0; transition: opacity 700ms var(--cs-ease); cursor: grab; }
    canvas:active { cursor: grabbing; }
    .ready canvas { opacity: 1; }
    .veil { position: absolute; inset: 0; display: grid; place-items: center; align-content: center; gap: 14px; color: var(--cs-ink-2); font-size: var(--cs-t-sm); text-align: center; padding: 24px; }
    .rise { width: 88px; height: 44px; border-radius: 88px 88px 0 0; background: var(--cs-sun); animation: rise 1.4s var(--cs-ease) infinite alternate; }
    @keyframes rise { from { clip-path: inset(80% 0 0 0); translate: 0 -34px; } to { clip-path: inset(0); translate: 0 0; } }
  `,
})
export class SceneComponent {
  protected readonly i18n = inject(I18nService);
  private readonly data = inject(DataService);
  readonly center = input.required<{ lat: number; lon: number }>();
  readonly now = input<Date>(new Date());
  readonly live = input<SceneLive | null>(null);
  /** Decorative use: say nothing when 3D is unavailable. */
  readonly quiet = input(false);
  /** Wheel and pinch zoom (off where the page itself scrolls past the scene). */
  readonly zoom = input(true);
  /** Look due south and hold still, so the sun crosses from left to right as it does in the page's sky. */
  readonly south = input(false);
  /** The scene as it is turned now, drawn at another size and moment (on a clear background); null while there is none. */
  picture: (width: number, height: number, at: Date) => HTMLCanvasElement | null = () => null;
  private readonly built = signal<BuiltScene | null>(null);
  protected readonly state = signal<'loading' | 'ready' | 'error' | '2d'>('loading');
  private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');

  constructor() {
    const destroyRef = inject(DestroyRef);
    afterNextRender(() => void this.start(destroyRef));
    effect(() => { const at = this.now(); this.built()?.setTime(at); });
  }

  private sources(): SceneSources {
    let vec: any, ter: any;
    const lib = import('pmtiles');
    return {
      vector: async (z, x, y) => {
        vec ??= new (await lib).PMTiles(this.data.url('tiles/turkey.pmtiles'));
        return ((await vec.getZxy(z, x, y))?.data as ArrayBuffer) ?? null;
      },
      terrain: async (z, x, y): Promise<TerrainTile | null> => {
        ter ??= new (await lib).PMTiles(this.data.url('tiles/terrain.pmtiles'));
        const t = await ter.getZxy(z, x, y);
        if (!t) return null;
        const bmp = await createImageBitmap(new Blob([t.data], { type: 'image/webp' }), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
        const cv = document.createElement('canvas');
        cv.width = bmp.width; cv.height = bmp.height;
        const ctx = cv.getContext('2d', { willReadFrequently: true })!;
        ctx.drawImage(bmp, 0, 0);
        return { z, x, y, size: bmp.width, pixels: ctx.getImageData(0, 0, bmp.width, bmp.height).data };
      },
    };
  }

  private async start(destroyRef: DestroyRef): Promise<void> {
    let setting: string | null = null;
    try { setting = localStorage.getItem('cs.quality'); } catch { /* ignore */ }
    const q: Quality = pickQuality(setting);
    if (q === '2d') { this.state.set('2d'); return; }
    const profile = PROFILES[q];
    try {
      const [THREE, { OrbitControls }] = await Promise.all([import('three'), import('three/examples/jsm/controls/OrbitControls.js')]);
      const c = this.center();
      const loaded = await loadData(c, this.sources());
      const live = this.live();
      const built = buildScene(THREE, c, loaded, this.now(), profile, live?.sea?.depthM ?? 6);
      if (live) addLiveEffects(THREE, built, live, q);
      const canvas = this.canvas().nativeElement;
      const renderer = new THREE.WebGLRenderer({ canvas, antialias: profile.antialias, alpha: true, powerPreference: 'low-power' });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, profile.pixelRatio));
      renderer.shadowMap.enabled = profile.shadows;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      const scene = new THREE.Scene();
      scene.add(built.group);
      const camera = new THREE.PerspectiveCamera(30, 4 / 3, 2, 5000);
      // a lower, more oblique view: hills and façades read from the side, the horizon shows
      // side light: the camera stands ~120° round from the sun, so shadows fall across the view and the shafts cross it
      const [sdx, , sdz] = built.sunDir;
      const sunAz = Math.atan2(sdx, -sdz);
      const camAz = this.south() ? 0 : built.sunElevation > 0 ? sunAz + (120 * Math.PI) / 180 : (205 * Math.PI) / 180;
      const camEl = (27 * Math.PI) / 180;
      const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
      /** Arrival: k = 0 looks down like the map did, k = 1 is the resting view. The whole plate always fits the frame's width. */
      const place = (k: number) => {
        const fit = Math.max(1, 1.02 / camera.aspect), az = camAz - (1 - k) * 0.9, el = camEl + (1 - k) * 0.85, dist = RADIUS * 3.95 * fit * (0.62 + 0.38 * k);
        camera.position.set(Math.sin(az) * Math.cos(el) * dist, Math.sin(el) * dist, -Math.cos(az) * Math.cos(el) * dist);
      };
      built.group.userData['camera'] = camera;
      const controls = new OrbitControls(camera, canvas);
      canvas.style.touchAction = 'pan-y'; // sideways turns the scene, up and down scrolls the page
      controls.enableDamping = true; controls.autoRotate = !still && !this.south(); controls.autoRotateSpeed = 0.35; controls.enableZoom = this.zoom();
      controls.maxPolarAngle = 1.45; controls.minDistance = RADIUS * 0.7; controls.maxDistance = RADIUS * 9; controls.enablePan = false;
      controls.target.set(0, -12, 0);
      const resize = () => {
        const w = canvas.clientWidth || 640, h = canvas.clientHeight || 480;
        renderer.setSize(w, h, false);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
      };
      const ro = new ResizeObserver(resize);
      ro.observe(canvas);
      resize();
      let visible = true, raf = 0, k = still ? 1 : 0, prev = 0;
      place(still ? 1 : 0);
      controls.enabled = still;
      const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; });
      io.observe(canvas);
      const tick = (t: number) => {
        raf = requestAnimationFrame(tick);
        if (!visible) return;
        const dt = Math.max(0.016, Math.min(0.1, (t - prev) / 1000)); prev = t;
        if (k < 1) { k = Math.min(1, k + dt / 1.9); place(1 - Math.pow(1 - k, 4)); if (k === 1) controls.enabled = true; }
        built.group.userData['animate']?.(still ? 1 : t / 1000);
        controls.update();
        renderer.render(scene, camera);
      };
      raf = requestAnimationFrame(tick);
      this.picture = (w, h, at) => {
        const size = renderer.getSize(new THREE.Vector2()), ratio = renderer.getPixelRatio(), cam = camera.clone();
        cam.aspect = w / h; cam.updateProjectionMatrix();
        renderer.setPixelRatio(1); renderer.setSize(w, h, false);
        built.setTime(at); renderer.render(scene, cam);
        const copy = document.createElement('canvas');
        copy.width = w; copy.height = h;
        copy.getContext('2d')!.drawImage(canvas, 0, 0);
        renderer.setPixelRatio(ratio); renderer.setSize(size.x, size.y, false);
        built.setTime(this.now()); renderer.render(scene, camera);
        return copy;
      };
      (canvas as any).__cs = { renderer, scene, camera, built };
      this.built.set(built);
      this.state.set('ready');
      destroyRef.onDestroy(() => {
        this.picture = () => null;
        cancelAnimationFrame(raf); ro.disconnect(); io.disconnect(); controls.dispose();
        scene.traverse((o: any) => { o.geometry?.dispose?.(); (Array.isArray(o.material) ? o.material : [o.material]).forEach((m: any) => m?.dispose?.()); });
        renderer.dispose();
      });
    } catch (e) {
      console.warn('3D scene unavailable', (e as Error)?.stack ?? e);
      this.state.set('error');
    }
  }
}
