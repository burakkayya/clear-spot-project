import type { StyleSpecification, SymbolLayerSpecification } from 'maplibre-gl';

/** Label expression: the UI language's OSM name, then Latin, then the local name. */
export const labelName = (lang: string) => ['coalesce', ['get', `name:${lang === 'zh-Hans' ? 'zh' : lang}`], ['get', 'name:latin'], ['get', 'name']];
const LABEL_LAYERS = ['place', 'water-name'];

/**
 * Cream limestone base map from OpenMapTiles-schema PMTiles. Glyphs are bundled with the app (`fonts/cs-*`: Open Sans for
 * Latin/Greek/Cyrillic plus Noto Sans Arabic); CJK ideographs are drawn by the device font (MapLibre's local ideographs).
 */
export function mapStyle(tilesUrl: string, lang: string, glyphBase: string): StyleSpecification {
  const name = labelName(lang);
  return {
    version: 8,
    glyphs: `${glyphBase}/{fontstack}/{range}.pbf`,
    sources: { omt: { type: 'vector', url: `pmtiles://${tilesUrl}`, attribution: '© OpenStreetMap contributors' } },
    layers: [
      { id: 'bg', type: 'background', paint: { 'background-color': '#f3ecdc' } },
      { id: 'landcover-wood', type: 'fill', source: 'omt', 'source-layer': 'landcover', filter: ['in', ['get', 'class'], ['literal', ['wood', 'forest']]], paint: { 'fill-color': '#d9dcbd', 'fill-opacity': 0.8 } },
      { id: 'landcover-grass', type: 'fill', source: 'omt', 'source-layer': 'landcover', filter: ['in', ['get', 'class'], ['literal', ['grass', 'farmland', 'wetland']]], paint: { 'fill-color': '#e6e3c8', 'fill-opacity': 0.7 } },
      { id: 'landcover-sand', type: 'fill', source: 'omt', 'source-layer': 'landcover', filter: ['==', ['get', 'class'], 'sand'], paint: { 'fill-color': '#ecdcb2' } },
      { id: 'landuse-res', type: 'fill', source: 'omt', 'source-layer': 'landuse', filter: ['in', ['get', 'class'], ['literal', ['residential', 'suburb', 'neighbourhood']]], paint: { 'fill-color': '#ede3cf' } },
      { id: 'park', type: 'fill', source: 'omt', 'source-layer': 'park', paint: { 'fill-color': '#d5dcb4', 'fill-opacity': 0.75 } },
      { id: 'water', type: 'fill', source: 'omt', 'source-layer': 'water', paint: { 'fill-color': '#bfe3df' } },
      { id: 'waterway', type: 'line', source: 'omt', 'source-layer': 'waterway', paint: { 'line-color': '#a9d8d3', 'line-width': 1 } },
      { id: 'building', type: 'fill', source: 'omt', 'source-layer': 'building', minzoom: 14, paint: { 'fill-color': '#e2d6bf', 'fill-outline-color': '#d3c4a6' } },
      { id: 'road-minor', type: 'line', source: 'omt', 'source-layer': 'transportation', filter: ['in', ['get', 'class'], ['literal', ['minor', 'service', 'track']]], minzoom: 12,
        paint: { 'line-color': '#fffaf0', 'line-width': ['interpolate', ['linear'], ['zoom'], 12, 0.5, 16, 5] } },
      { id: 'road-major', type: 'line', source: 'omt', 'source-layer': 'transportation', filter: ['in', ['get', 'class'], ['literal', ['primary', 'secondary', 'tertiary', 'trunk']]],
        paint: { 'line-color': '#fffdf7', 'line-width': ['interpolate', ['linear'], ['zoom'], 6, 0.6, 16, 9] } },
      { id: 'road-motorway', type: 'line', source: 'omt', 'source-layer': 'transportation', filter: ['==', ['get', 'class'], 'motorway'],
        paint: { 'line-color': '#f7dd94', 'line-width': ['interpolate', ['linear'], ['zoom'], 6, 0.8, 16, 11] } },
      { id: 'boundary', type: 'line', source: 'omt', 'source-layer': 'boundary', filter: ['==', ['get', 'admin_level'], 2], paint: { 'line-color': '#b8ab92', 'line-dasharray': [3, 2], 'line-width': 1 } },
      { id: 'place', type: 'symbol', source: 'omt', 'source-layer': 'place', filter: ['in', ['get', 'class'], ['literal', ['city', 'town', 'village', 'suburb']]],
        layout: { 'text-field': name as any, 'text-font': ['cs-semibold'], 'text-size': ['match', ['get', 'class'], 'city', 15, 'town', 13, 11] },
        paint: { 'text-color': '#5c5344', 'text-halo-color': '#f6f0e3', 'text-halo-width': 1.5 } },
      { id: 'water-name', type: 'symbol', source: 'omt', 'source-layer': 'water_name',
        layout: { 'text-field': name as any, 'text-font': ['cs-regular'], 'text-size': 12 },
        paint: { 'text-color': '#0b6764', 'text-halo-color': '#bfe3df', 'text-halo-width': 1 } },
    ],
  };
}

/** Switch label language on a live map without rebuilding the style. */
export function relabel(map: { getLayer(id: string): unknown; setLayoutProperty(id: string, k: string, v: unknown): void }, lang: string): void {
  for (const id of LABEL_LAYERS) if (map.getLayer(id)) map.setLayoutProperty(id, 'text-field', labelName(lang));
}

/** Fit padding: on wide screens the sheet sits at the reading start (left, or right in RTL); on phones it covers the lower half. */
export function fitPadding(wide: boolean, rtl: boolean, height: number): { top: number; bottom: number; left: number; right: number } {
  if (!wide) return { top: 130, bottom: Math.round(height * 0.52) + 32, left: 40, right: 40 }; // sheet is up to 52dvh
  return { top: 90, bottom: 60, left: rtl ? 60 : 460, right: rtl ? 460 : 60 };
}

/** Names of the top places under their discs (bundled glyphs, like the base map). */
export function spotLabelLayer(): SymbolLayerSpecification {
  return { id: 'spot-label', type: 'symbol', source: 'spots', filter: ['any', ['<=', ['get', 'rank'], 3], ['get', 'sel']],
    layout: { 'text-field': ['get', 'name'], 'text-font': ['cs-semibold'], 'text-size': 12, 'text-offset': [0, 1.4], 'text-anchor': 'top', 'text-optional': true },
    paint: { 'text-color': '#2a241c', 'text-halo-color': '#fffbf2', 'text-halo-width': 1.6 } };
}
