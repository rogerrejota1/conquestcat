export type Lang = 'ca' | 'es';
export type Difficulty = 'easy' | 'normal' | 'hard';

export type Municipi = {
  id: string;
  name: string;
  comarca: string;
  comarcaCode: string;
  province: string;
  population: number;
  areaKm2: number;
  capital: boolean;
  centroid: [number, number];
  neighbors: string[];
};

export type TopoTopology = {
  type: 'Topology';
  objects: {
    municipis: {
      type: 'GeometryCollection';
      geometries: Array<{
        type: string;
        id?: string;
        properties: Municipi;
        arcs: unknown;
      }>;
    };
  };
  arcs: unknown[];
  transform?: { scale: [number, number]; translate: [number, number] };
  bbox?: [number, number, number, number];
};
