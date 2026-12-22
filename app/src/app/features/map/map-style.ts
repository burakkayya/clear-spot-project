import type { StyleSpecification, SymbolLayerSpecification } from 'maplibre-gl';

/** Label expression: the UI language's OSM name, then Latin, then the local name. */
export const labelName = (lang: string) => ['coalesce', ['get', `name:${lang === 'zh-Hans' ? 'zh' : lang}`], ['get', 'name:latin'], ['get', 'name']];
const LABEL_LAYERS = ['place', 'water-name'];

/**
 * Sky-toned base map from OpenMapTiles-schema PMTiles. Glyphs are bundled with the app (`fonts/cs-*`: Open Sans for
 * Latin/Greek/Cyrillic plus Noto Sans Arabic); CJK ideographs are drawn by the device font (MapLibre's local ideographs).
 */
export type MapTheme = 'light' | 'dark';
const PAPER = {
  light: { bg: '#e2ecf6', wood: '#bfdccb', grass: '#d2e6da', sand: '#f3e6bd', res: '#d9e5f1', park: '#bfe0c6', water: '#86bfea', waterway: '#86bfea',
    building: '#cbd9ea', buildingLine: '#b6c8de', roadMinor: '#f4f8fc', roadMajor: '#ffffff', motorway: '#ffffff', boundary: '#7f97b6',
    placeText: '#33476a', placeHalo: '#e2ecf6', waterText: '#0f4674', waterHalo: '#86bfea', spotText: '#0b1a35', spotHalo: '#ffffff' },
  dark: { bg: '#0d1536', wood: '#112a3c', grass: '#112338', sand: '#2a2c45', res: '#121c43', park: '#123040', water: '#071030', waterway: '#1a3470',
    building: '#1b2858', buildingLine: '#28386f', roadMinor: '#1e2c60', roadMajor: '#2f4180', motorway: '#43579e', boundary: '#5468a5',
    placeText: '#c3cff0', placeHalo: '#0d1536', waterText: '#8fb1f0', waterHalo: '#071030', spotText: '#f6f8ff', spotHalo: '#0d1536' },
} as const;
/** layer id → [paint property, palette key] */
const PAINT: [string, string, keyof (typeof PAPER)['light']][] = [
  ['bg', 'background-color', 'bg'], ['landcover-wood', 'fill-color', 'wood'], ['landcover-grass', 'fill-color', 'grass'], ['landcover-sand', 'fill-color', 'sand'],
  ['landuse-res', 'fill-color', 'res'], ['park', 'fill-color', 'park'], ['water', 'fill-color', 'water'], ['waterway', 'line-color', 'waterway'],
  ['building', 'fill-color', 'building'], ['building', 'fill-outline-color', 'buildingLine'], ['road-minor', 'line-color', 'roadMinor'],
  ['road-major', 'line-color', 'roadMajor'], ['road-motorway', 'line-color', 'motorway'], ['boundary', 'line-color', 'boundary'],
  ['place', 'text-color', 'placeText'], ['place', 'text-halo-color', 'placeHalo'], ['water-name', 'text-color', 'waterText'], ['water-name', 'text-halo-color', 'waterHalo'],
  ['spot-label', 'text-color', 'spotText'], ['spot-label', 'text-halo-color', 'spotHalo'],
];

/** Day and night map: repaint a live map without rebuilding its style. */
export function recolor(map: { getLayer(id: string): unknown; setPaintProperty(id: string, k: string, v: unknown): void }, theme: MapTheme): void {
  for (const [id, prop, key] of PAINT) if (map.getLayer(id)) map.setPaintProperty(id, prop, PAPER[theme][key]);
  if (map.getLayer('spot-dot')) map.setPaintProperty('spot-dot', 'circle-stroke-color', discRing(theme));
}

export function mapStyle(tilesUrl: string, lang: string, glyphBase: string, theme: MapTheme = 'light'): StyleSpecification {
  const name = labelName(lang);
  const c = PAPER[theme];
  return {
    version: 8,
    glyphs: `${glyphBase}/{fontstack}/{range}.pbf`,
    sources: { omt: { type: 'vector', url: `pmtiles://${tilesUrl}`, attribution: '© OpenStreetMap contributors' } },
    layers: [
      { id: 'bg', type: 'background', paint: { 'background-color': c.bg } },
      { id: 'landcover-wood', type: 'fill', source: 'omt', 'source-layer': 'landcover', filter: ['in', ['get', 'class'], ['literal', ['wood', 'forest']]], paint: { 'fill-color': c.wood, 'fill-opacity': 0.8 } },
      { id: 'landcover-grass', type: 'fill', source: 'omt', 'source-layer': 'landcover', filter: ['in', ['get', 'class'], ['literal', ['grass', 'farmland', 'wetland']]], paint: { 'fill-color': c.grass, 'fill-opacity': 0.7 } },
      { id: 'landcover-sand', type: 'fill', source: 'omt', 'source-layer': 'landcover', filter: ['==', ['get', 'class'], 'sand'], paint: { 'fill-color': c.sand } },
      { id: 'landuse-res', type: 'fill', source: 'omt', 'source-layer': 'landuse', filter: ['in', ['get', 'class'], ['literal', ['residential', 'suburb', 'neighbourhood']]], paint: { 'fill-color': c.res } },
      { id: 'park', type: 'fill', source: 'omt', 'source-layer': 'park', paint: { 'fill-color': c.park, 'fill-opacity': 0.75 } },
      { id: 'water', type: 'fill', source: 'omt', 'source-layer': 'water', paint: { 'fill-color': c.water } },
      { id: 'waterway', type: 'line', source: 'omt', 'source-layer': 'waterway', paint: { 'line-color': c.waterway, 'line-width': 1 } },
      { id: 'building', type: 'fill', source: 'omt', 'source-layer': 'building', minzoom: 14, paint: { 'fill-color': c.building, 'fill-outline-color': c.buildingLine } },
      { id: 'road-minor', type: 'line', source: 'omt', 'source-layer': 'transportation', filter: ['in', ['get', 'class'], ['literal', ['minor', 'service', 'track']]], minzoom: 12,
        paint: { 'line-color': c.roadMinor, 'line-width': ['interpolate', ['linear'], ['zoom'], 12, 0.3, 16, 2.6] } },
      { id: 'road-major', type: 'line', source: 'omt', 'source-layer': 'transportation', filter: ['in', ['get', 'class'], ['literal', ['primary', 'secondary', 'tertiary', 'trunk']]],
        paint: { 'line-color': c.roadMajor, 'line-width': ['interpolate', ['linear'], ['zoom'], 6, 0.35, 16, 4.8] } },
      { id: 'road-motorway', type: 'line', source: 'omt', 'source-layer': 'transportation', filter: ['==', ['get', 'class'], 'motorway'],
        paint: { 'line-color': c.motorway, 'line-width': ['interpolate', ['linear'], ['zoom'], 6, 0.5, 16, 6] } },
      { id: 'boundary', type: 'line', source: 'omt', 'source-layer': 'boundary', filter: ['==', ['get', 'admin_level'], 2], paint: { 'line-color': c.boundary, 'line-dasharray': [3, 2], 'line-width': 1 } },
      { id: 'place', type: 'symbol', source: 'omt', 'source-layer': 'place', filter: ['in', ['get', 'class'], ['literal', ['city', 'town', 'village', 'suburb']]],
        layout: { 'text-field': name as any, 'text-font': ['cs-semibold'], 'text-size': ['match', ['get', 'class'], 'city', 15, 'town', 13, 11] },
        paint: { 'text-color': c.placeText, 'text-halo-color': c.placeHalo, 'text-halo-width': 1.5 } },
      { id: 'water-name', type: 'symbol', source: 'omt', 'source-layer': 'water_name',
        layout: { 'text-field': name as any, 'text-font': ['cs-regular'], 'text-size': 12 },
        paint: { 'text-color': c.waterText, 'text-halo-color': c.waterHalo, 'text-halo-width': 1 } },
    ],
  };
}

/** Switch label language on a live map without rebuilding the style. */
export function relabel(map: { getLayer(id: string): unknown; setLayoutProperty(id: string, k: string, v: unknown): void }, lang: string): void {
  for (const id of LABEL_LAYERS) if (map.getLayer(id)) map.setLayoutProperty(id, 'text-field', labelName(lang));
}

/** Fit padding inside the map's own box: the sky fades over its reading-start edge on wide screens and its lower edge on phones. */
export function fitPadding(wide: boolean, rtl: boolean, height: number): { top: number; bottom: number; left: number; right: number } {
  if (!wide) return { top: 84, bottom: Math.min(150, Math.round(height * 0.42)), left: 40, right: 40 };
  return { top: 100, bottom: 120, left: rtl ? 70 : 180, right: rtl ? 180 : 70 };
}

/** Names of the top places under their discs (bundled glyphs, like the base map). */
/** The white ring around place discs (dark ink when selected), per theme. */
export const discRing = (theme: MapTheme): any => ['case', ['get', 'sel'], PAPER[theme].spotText, PAPER[theme].spotHalo];

export function spotLabelLayer(theme: MapTheme = 'light'): SymbolLayerSpecification {
  return { id: 'spot-label', type: 'symbol', source: 'spots', filter: ['any', ['<=', ['get', 'rank'], 3], ['get', 'sel']],
    layout: { 'text-field': ['get', 'name'], 'text-font': ['cs-semibold'], 'text-size': 12, 'text-variable-anchor': ['top', 'bottom', 'left', 'right'], 'text-radial-offset': 1.2, 'text-optional': true },
    paint: { 'text-color': PAPER[theme].spotText, 'text-halo-color': PAPER[theme].spotHalo, 'text-halo-width': 1.6 } };
}

/** Bounds that hold every pick with the user exactly in the middle (mirrored around the user's position). */
export function centredBounds(c: { lat: number; lon: number }, pts: { lat: number; lon: number }[]): [[number, number], [number, number]] {
  const dLon = Math.max(0.004, ...pts.map((p) => Math.abs(p.lon - c.lon)));
  const dLat = Math.max(0.003, ...pts.map((p) => Math.abs(p.lat - c.lat)));
  return [[c.lon - dLon, c.lat - dLat], [c.lon + dLon, c.lat + dLat]];
}
