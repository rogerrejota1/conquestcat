import { feature } from 'topojson-client';
import type { FeatureCollection } from 'geojson';
import type { Municipi, TopoTopology } from './types';

export type ComarcaInfo = { name: string; code: string; count: number };

export type CatalunyaData = {
  munis: Municipi[];
  features: FeatureCollection;
  byId: Map<string, Municipi>;
  totalPopulation: number;
  comarques: ComarcaInfo[];
};

export async function loadCatalunya(): Promise<CatalunyaData> {
  const url = `${import.meta.env.BASE_URL}data/catalunya.topo.json`;
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`No s'ha pogut carregar el mapa (${response.status})`);
  }
  const topo = (await response.json()) as TopoTopology;
  const fc = feature(
    topo as never,
    topo.objects.municipis as never
  ) as unknown as FeatureCollection;

  // GeoJSON i d3-geo fan servir orientacions oposades per als anells.
  // Sense aquest gir, cada municipi es dibuixa com tot el globus menys el poble.
  for (const item of fc.features) {
    const geometry = item.geometry;
    if (!geometry) continue;
    if (geometry.type === 'Polygon') {
      geometry.coordinates = geometry.coordinates.map((ring) =>
        [...ring].reverse()
      );
    } else if (geometry.type === 'MultiPolygon') {
      geometry.coordinates = geometry.coordinates.map((polygon) =>
        polygon.map((ring) => [...ring].reverse())
      );
    }
  }

  const munis = topo.objects.municipis.geometries.map((g) => ({
    ...g.properties,
    name: g.properties.name.charAt(0).toLocaleUpperCase('ca') + g.properties.name.slice(1),
  }));
  const byId = new Map(munis.map((m) => [m.id, m]));

  const comarcaMap = new Map<string, ComarcaInfo>();
  let totalPopulation = 0;
  for (const muni of munis) {
    totalPopulation += muni.population;
    const existing = comarcaMap.get(muni.comarca);
    if (existing) existing.count += 1;
    else
      comarcaMap.set(muni.comarca, {
        name: muni.comarca,
        code: muni.comarcaCode,
        count: 1,
      });
  }

  return {
    munis,
    features: fc,
    byId,
    totalPopulation,
    comarques: [...comarcaMap.values()].sort((a, b) => a.name.localeCompare(b.name, 'ca')),
  };
}
