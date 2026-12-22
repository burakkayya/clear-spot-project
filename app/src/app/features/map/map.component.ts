import { afterNextRender, ChangeDetectionStrategy, Component, DestroyRef, effect, ElementRef, inject, input, output, viewChild } from '@angular/core';
import type { FeatureCollection } from 'geojson';
import type { GeoJSONSource, Map as MlMap } from 'maplibre-gl';
import type { LiveData, Weather } from '@clearspot/engine';
import type { Overlay } from '../../core/reco.service';
import { createWeatherLayer, weatherTexture } from './weather-layer';
import { ThemeService } from '../../core/theme.service';
import { centredBounds, discRing, fitPadding, mapStyle, recolor, relabel, spotLabelLayer } from './map-style';

export interface MapPoint { id: string; lat: number; lon: number; name: string; value: number; rank: number; kind: 'sun' | 'shade' | 'sea' | 'wind' | 'night' }

/** MapLibre map: base PMTiles, sun wash overlay, place discs filled by probability, the user's dot. */
@Component({
  selector: 'cs-map',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: '<div #el class="map" role="region" [attr.aria-label]="label()"></div>',
  styles: ':host{display:block;position:absolute;inset:0} .map{position:absolute;inset:0;background:var(--sky-2)}',
})
export class MapComponent {
  readonly tilesUrl = input.required<string>();
  readonly lang = input('tr');
  readonly label = input('');
  readonly center = input<{ lat: number; lon: number } | null>(null);
  readonly points = input<MapPoint[]>([]);
  readonly overlays = input<Overlay[]>([]);
  /** Live tiles and the wind where the user is: drive the light-and-weather layer. */
  readonly live = input<LiveData | null>(null);
  readonly weather = input<Weather | null>(null);
  private readonly wx = createWeatherLayer();
  readonly selected = input<string | null>(null);
  readonly pick = output<string>();
  readonly longPress = output<{ lat: number; lon: number }>();
  private readonly el = viewChild.required<ElementRef<HTMLDivElement>>('el');
  private map: MlMap | null = null;
  private ready = false;
  private shownOverlays = new Set<string>();
  private readonly themes = inject(ThemeService);

  constructor() {
    const destroy = inject(DestroyRef);
    afterNextRender(async () => {
      const [{ default: maplibregl }, { Protocol }] = await Promise.all([import('maplibre-gl'), import('pmtiles')]);
      const protocol = new Protocol();
      maplibregl.addProtocol('pmtiles', protocol.tile);
      // Arabic shaping and bidi: the RTL plugin ships with the app and loads only when Arabic text appears.
      if (maplibregl.getRTLTextPluginStatus() === 'unavailable') {
        void maplibregl.setRTLTextPlugin(new URL('vendor/mapbox-gl-rtl-text.js', document.baseURI).href, true).catch(() => undefined);
      }
      const c = this.center() ?? { lat: 39.92, lon: 32.85 };
      const map = new maplibregl.Map({
        container: this.el().nativeElement, style: mapStyle(this.tilesUrl(), this.lang(), new URL('fonts', document.baseURI).href.replace(/\/$/, ''), this.themes.theme()), center: [c.lon, c.lat], zoom: 10.5,
        attributionControl: false, dragRotate: false, pitchWithRotate: false,
      });
      this.map = map;
      // clear of the sky fade: under the search row on phones, in the free bottom corner on wide screens
      map.addControl(new maplibregl.AttributionControl({ compact: true }), innerWidth < 900 ? 'top-right' : document.documentElement.dir === 'rtl' ? 'bottom-left' : 'bottom-right');
      destroy.onDestroy(() => map.remove());
      // on phones the credit is read first, then folds into its (i) so it never sits on a place
      if (innerWidth < 900) { const fold = setTimeout(() => this.el().nativeElement.querySelector('.maplibregl-ctrl-attrib')?.classList.remove('maplibregl-compact-show'), 6000); destroy.onDestroy(() => clearTimeout(fold)); }
      map.on('load', () => {
        map.addSource('spots', { type: 'geojson', data: this.geojson() });
        map.addSource('me', { type: 'geojson', data: this.meGeojson() });
        map.addLayer({ id: 'spot-halo', type: 'circle', source: 'spots', paint: {
          'circle-radius': ['case', ['get', 'sel'], 22, ['<=', ['get', 'rank'], 3], 15, 10],
          'circle-color': ['match', ['get', 'kind'], 'sea', '#00a5ad', 'night', '#8b9cff', 'shade', '#3fae4e', 'wind', '#ff7a3d', '#ffc400'],
          'circle-opacity': ['*', ['get', 'value'], 0.28], 'circle-blur': 0.6 } });
        map.addLayer({ id: 'spot-dot', type: 'circle', source: 'spots', paint: {
          'circle-radius': ['case', ['get', 'sel'], 10, ['<=', ['get', 'rank'], 3], 8, 5.5],
          'circle-color': ['match', ['get', 'kind'],
            'sea', ['interpolate', ['linear'], ['get', 'value'], 0, '#a9b8cc', 0.5, '#4cc3c9', 1, '#00838f'],
            'night', ['interpolate', ['linear'], ['get', 'value'], 0, '#56648f', 0.5, '#7f8fe6', 1, '#c3ccff'],
            'shade', ['interpolate', ['linear'], ['get', 'value'], 0, '#a9b8cc', 0.5, '#79c783', 1, '#2b9440'],
            'wind', ['interpolate', ['linear'], ['get', 'value'], 0, '#a9b8cc', 0.5, '#ffa77d', 1, '#f2622a'],
            ['interpolate', ['linear'], ['get', 'value'], 0, '#a9b8cc', 0.45, '#ffe28a', 1, '#ffc400']],
          'circle-stroke-color': discRing(this.themes.theme()), 'circle-stroke-width': ['case', ['get', 'sel'], 2.5, 1.75] } });
        map.addLayer(spotLabelLayer(this.themes.theme()));
        map.addLayer({ id: 'me', type: 'circle', source: 'me', paint: { 'circle-radius': 7, 'circle-color': '#1557e6', 'circle-stroke-color': '#fff', 'circle-stroke-width': 3 } });
        // invisible, but keeps place names from running under the user's dot
        map.addLayer({ id: 'me-space', type: 'symbol', source: 'me', layout: { 'text-field': 'O', 'text-font': ['cs-semibold'], 'text-size': 20, 'text-allow-overlap': true }, paint: { 'text-opacity': 0 } });
        map.on('click', 'spot-dot', (e) => { const id = e.features?.[0]?.properties?.['id']; if (id) this.pick.emit(String(id)); });
        map.on('mouseenter', 'spot-dot', () => (map.getCanvas().style.cursor = 'pointer'));
        map.on('mouseleave', 'spot-dot', () => (map.getCanvas().style.cursor = ''));
        map.on('contextmenu', (e) => this.longPress.emit({ lat: e.lngLat.lat, lon: e.lngLat.lng }));
        let timer: ReturnType<typeof setTimeout> | null = null;
        const cancel = () => { if (timer) clearTimeout(timer); timer = null; };
        map.on('touchstart', (e) => { cancel(); if (e.points.length === 1) timer = setTimeout(() => this.longPress.emit({ lat: e.lngLat.lat, lon: e.lngLat.lng }), 650); });
        map.on('touchmove', cancel); map.on('touchend', cancel); map.on('touchcancel', cancel);
        // Captures and tests wait for this instead of guessing how long tiles take.
        // (the animated weather layer keeps repainting, so MapLibre never reports 'idle'; tiles loaded is the real signal)
        map.on('render', () => { if (map.areTilesLoaded()) this.el().nativeElement.setAttribute('data-map-idle', ''); });
        map.on('movestart', () => this.el().nativeElement.removeAttribute('data-map-idle'));
        map.addLayer(this.wx.layer, 'spot-halo');
        this.ready = true;
        this.syncWeather();
        this.fit();
      });
    });
    effect(() => { this.points(); this.selected(); if (this.ready) (this.map!.getSource('spots') as GeoJSONSource).setData(this.geojson()); });
    effect(() => { this.center(); if (this.ready) { (this.map!.getSource('me') as GeoJSONSource).setData(this.meGeojson()); this.fit(); } });
    effect(() => { this.live(); this.weather(); this.themes.theme(); if (this.ready) this.syncWeather(); });
    // the forecast moves on every 15 minutes: refresh the layer's step
    const timer = setInterval(() => { if (this.ready) this.syncWeather(); }, 5 * 60_000);
    destroy.onDestroy(() => clearInterval(timer));
    effect(() => { const lang = this.lang(); if (this.ready) { relabel(this.map!, lang); this.fit(); } });
    effect(() => { const t = this.themes.theme(); if (this.ready) recolor(this.map!, t); });
  }

  private geojson(): FeatureCollection {
    const sel = this.selected();
    return { type: 'FeatureCollection', features: this.points().map((p) => ({ type: 'Feature', geometry: { type: 'Point', coordinates: [p.lon, p.lat] },
      properties: { id: p.id, name: p.name, value: p.value, rank: p.rank, kind: p.kind, sel: p.id === sel } })) };
  }

  private meGeojson(): FeatureCollection {
    const c = this.center();
    return { type: 'FeatureCollection', features: c ? [{ type: 'Feature', geometry: { type: 'Point', coordinates: [c.lon, c.lat] }, properties: {} }] : [] };
  }

  private syncWeather(): void {
    const live = this.live();
    const textures = live ? [...live.sun.tiles.keys()].map((t) => weatherTexture(live, t, new Date())).filter((t) => !!t) : [];
    const w = this.weather();
    const to = ((w?.windFromDeg ?? 0) + 180) * (Math.PI / 180);
    // mercator y grows southwards: a wind blowing to the north moves features towards smaller y
    this.wx.update(textures as any, { toX: Math.sin(to), toY: -Math.cos(to), speed: w?.windMs ?? 0 }, this.themes.theme() === 'dark');
  }

  private syncOverlays(): void {
    const map = this.map!;
    for (const o of this.overlays()) {
      const id = `sun-${o.tile}`;
      const coords: [[number, number], [number, number], [number, number], [number, number]] =
        [[o.bounds[0], o.bounds[3]], [o.bounds[2], o.bounds[3]], [o.bounds[2], o.bounds[1]], [o.bounds[0], o.bounds[1]]];
      if (this.shownOverlays.has(id)) { (map.getSource(id) as any).updateImage({ url: o.url, coordinates: coords }); continue; }
      map.addSource(id, { type: 'image', url: o.url, coordinates: coords });
      map.addLayer({ id, type: 'raster', source: id, paint: { 'raster-opacity': 0.85, 'raster-resampling': 'linear', 'raster-fade-duration': 0 } }, 'spot-halo');
      this.shownOverlays.add(id);
    }
  }

  /** Tilt and fly down to a place; resolves when the camera is close enough for its 3D scene to take over. */
  async dive(p: { lat: number; lon: number }): Promise<void> {
    const map = this.map;
    if (!map || !this.ready || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const ms = 900;
    map.easeTo({ center: [p.lon, p.lat], zoom: 15.6, pitch: 58, bearing: -18, duration: ms, easing: (t) => 1 - Math.pow(1 - t, 4), padding: { top: 0, bottom: 0, left: 0, right: 0 } });
    await new Promise((r) => setTimeout(r, ms * 0.72));
  }

  private fit(): void {
    const c = this.center();
    const top = this.points().filter((p) => p.rank <= 3);
    if (!this.map || !c) return;
    if (!top.length) { this.map.jumpTo({ center: [c.lon, c.lat], zoom: 11 }); return; }
    const padding = fitPadding(window.innerWidth >= 900, document.documentElement.dir === 'rtl', this.map.getContainer().clientHeight);
    this.map.fitBounds(centredBounds(c, top), { padding, maxZoom: 13.5, duration: 0 });
  }
}
