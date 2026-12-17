import { afterNextRender, ChangeDetectionStrategy, Component, DestroyRef, ElementRef, inject, input, signal, viewChild } from '@angular/core';
import { DataService } from '../core/data.service';
import { I18nService } from '../core/i18n.service';
import { PROFILES, pickQuality, type Quality } from './quality';
import { addLiveEffects, type SceneLive } from './live-effects';
import { RADIUS, buildScene, loadData, type SceneSources } from './scene-builder';
import type { TerrainTile } from './terrain';

/** Live low-poly diorama of ~500 m around a place: real terrain, buildings, roads, water, greenery and the real sun. */
@Component({
  selector: 'cs-scene',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="frame" [class.ready]="state() === 'ready'" role="img" [attr.aria-label]="i18n.t('scene.label')">
      <canvas #canvas></canvas>
      @if (state() === 'loading') { <div class="veil"><span class="pulse"></span><span>{{ i18n.t('scene.loading') }}</span></div> }
      @if (state() === 'error' || state() === '2d') { <div class="veil flat"><span>{{ i18n.t(state() === '2d' ? 'scene.flat' : 'scene.error') }}</span></div> }
    </div>
    @if (state() === 'ready') { <p class="hint">{{ i18n.t('scene.hint') }}</p> }
  `,
  styles: `
    :host { display: block; }
    .frame { position: relative; aspect-ratio: 4 / 3; border-radius: var(--cs-r-sheet); overflow: hidden; background: radial-gradient(ellipse at 50% 40%, var(--cs-card), var(--cs-ground-2)); box-shadow: var(--cs-shadow-sm); }
    canvas { position: absolute; inset: 0; width: 100%; height: 100%; display: block; touch-action: none; opacity: 0; transition: opacity 400ms var(--cs-ease); }
    .ready canvas { opacity: 1; }
    .veil { position: absolute; inset: 0; display: grid; place-items: center; align-content: center; gap: 12px; color: var(--cs-ink-2); font-size: var(--cs-t-sm); }
    .pulse { width: 46px; height: 46px; border-radius: 50%; background: var(--cs-sun-soft); animation: pulse 1.6s var(--cs-ease) infinite; }
    @keyframes pulse { 0%, 100% { transform: scale(0.85); opacity: 0.7; } 50% { transform: scale(1); opacity: 1; } }
    .hint { font-size: var(--cs-t-xs); color: var(--cs-ink-3); padding-block-start: 6px; text-align: center; }
  `,
})
export class SceneComponent {
  protected readonly i18n = inject(I18nService);
  private readonly data = inject(DataService);
  readonly center = input.required<{ lat: number; lon: number }>();
  readonly now = input<Date>(new Date());
  readonly live = input<SceneLive | null>(null);
  protected readonly state = signal<'loading' | 'ready' | 'error' | '2d'>('loading');
  private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');

  constructor() {
    const destroyRef = inject(DestroyRef);
    afterNextRender(() => void this.start(destroyRef));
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
      scene.fog = new THREE.Fog(built.group.userData['sky'], 1400, 3200);
      const camera = new THREE.PerspectiveCamera(34, 4 / 3, 2, 5000);
      // a lower, more oblique view: hills and façades read from the side, the horizon shows
      // side light: the camera stands ~120° round from the sun, so shadows fall across the view and the shafts cross it
      const [sdx, , sdz] = built.sunDir;
      const sunAz = Math.atan2(sdx, -sdz);
      const camAz = built.sunElevation > 0 ? sunAz + (120 * Math.PI) / 180 : (205 * Math.PI) / 180;
      const camEl = (24 * Math.PI) / 180, dist = RADIUS * 2.7;
      camera.position.set(Math.sin(camAz) * Math.cos(camEl) * dist, Math.sin(camEl) * dist, -Math.cos(camAz) * Math.cos(camEl) * dist);
      built.group.userData['camera'] = camera;
      const controls = new OrbitControls(camera, canvas);
      controls.enableDamping = true; controls.autoRotate = true; controls.autoRotateSpeed = 0.35;
      controls.maxPolarAngle = 1.45; controls.minDistance = RADIUS * 0.7; controls.maxDistance = RADIUS * 4.2; controls.enablePan = false;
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
      let visible = true, raf = 0;
      const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; });
      io.observe(canvas);
      const tick = (t: number) => {
        raf = requestAnimationFrame(tick);
        if (!visible) return;
        built.group.userData['animate']?.(t / 1000);
        controls.update();
        renderer.render(scene, camera);
      };
      raf = requestAnimationFrame(tick);
      (canvas as any).__cs = { renderer, scene, camera, built };
      this.state.set('ready');
      destroyRef.onDestroy(() => {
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
