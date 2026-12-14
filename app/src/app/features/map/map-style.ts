import type { StyleSpecification } from 'maplibre-gl';

/** Cream limestone base map from OpenMapTiles-schema PMTiles. Glyphs: MapLibre demo server until self-hosted. */
export function mapStyle(tilesUrl: string, lang: string): StyleSpecification {
  const name = ['coalesce', ['get', `name:${lang === 'zh-Hans' ? 'zh' : lang}`], ['get', 'name:latin'], ['get', 'name']];
  return {
    version: 8,
    glyphs: 'https://demotiles.maplibre.org/font/{fontstack}/{range}.pbf',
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
        layout: { 'text-field': name as any, 'text-font': ['Open Sans Semibold'], 'text-size': ['match', ['get', 'class'], 'city', 15, 'town', 13, 11] },
        paint: { 'text-color': '#5c5344', 'text-halo-color': '#f6f0e3', 'text-halo-width': 1.5 } },
      { id: 'water-name', type: 'symbol', source: 'omt', 'source-layer': 'water_name',
        layout: { 'text-field': name as any, 'text-font': ['Open Sans Regular'], 'text-size': 12 },
        paint: { 'text-color': '#0b6764', 'text-halo-color': '#bfe3df', 'text-halo-width': 1 } },
    ],
  };
}
