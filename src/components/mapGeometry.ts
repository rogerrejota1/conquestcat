import { geoMercator, geoPath } from 'd3-geo';
import type { FeatureCollection } from 'geojson';

export type MapGeometry = {
  pathById: Map<string, string>;
  centroidById: Map<string, { x: number; y: number }>;
  boundaries: Array<{ owners: string[]; d: string }>;
};

export function buildMapGeometry(
  features: FeatureCollection,
  size = 1000,
  padding = 16
): MapGeometry {
  const projection = geoMercator().fitExtent(
    [
      [padding, padding],
      [size - padding, size - padding],
    ],
    features
  );
  const path = geoPath(projection);
  const pathById = new Map<string, string>();
  const centroidById = new Map<string, { x: number; y: number }>();
  const segments = new Map<string, { a: [number, number]; b: [number, number]; owners: Set<string> }>();

  for (const f of features.features) {
    const id = String(f.id ?? '');
    if (!id) continue;
    pathById.set(id, path(f) ?? '');
    const center = path.centroid(f);
    if (Number.isFinite(center[0]) && Number.isFinite(center[1])) {
      centroidById.set(id, { x: center[0], y: center[1] });
    }

    const geometry = f.geometry as { type: string; coordinates: unknown } | null;
    if (!geometry) continue;
    const polygons = geometry.type === 'Polygon'
      ? [geometry.coordinates as number[][][]]
      : geometry.type === 'MultiPolygon'
        ? geometry.coordinates as number[][][][]
        : [];
    for (const polygon of polygons) {
      for (const ring of polygon) {
        for (let i = 0; i + 1 < ring.length; i++) {
          const a: [number, number] = [ring[i][0], ring[i][1]];
          const b: [number, number] = [ring[i + 1][0], ring[i + 1][1]];
          const keyOf = ([x, y]: [number, number]) => `${x.toFixed(7)},${y.toFixed(7)}`;
          const ka = keyOf(a);
          const kb = keyOf(b);
          const key = ka < kb ? `${ka}|${kb}` : `${kb}|${ka}`;
          const entry = segments.get(key) ?? { a, b, owners: new Set<string>() };
          entry.owners.add(id);
          segments.set(key, entry);
        }
      }
    }
  }

  const boundaries = [...segments.values()].map(({ a, b, owners }) => ({
    owners: [...owners],
    d: path({ type: 'LineString', coordinates: [a, b] }) ?? '',
  })).filter((segment) => segment.d);
  return { pathById, centroidById, boundaries };
}
