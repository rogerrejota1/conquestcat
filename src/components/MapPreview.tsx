import { useMemo } from 'react';
import type { FeatureCollection } from 'geojson';
import type { Municipi } from '../types';
import { comarcaColor, PLAYER_COLOR } from '../game/engine';
import { buildMapGeometry } from './mapGeometry';

const EMPIRES: Record<string, string> = {
  '13': PLAYER_COLOR,
  '20': '#5aa9ff',
  '33': '#3ddc97',
  '36': '#ffd166',
};

export function MapPreview({
  munis,
  features,
  className = '',
}: {
  munis: Municipi[];
  features: FeatureCollection;
  className?: string;
}) {
  const geometry = useMemo(() => buildMapGeometry(features, 700, 10), [features]);
  const barcelona = munis.find((m) => m.id === '080193');
  const barcelonaCenter = barcelona
    ? geometry.centroidById.get(barcelona.id)
    : undefined;

  return (
    <div className={`map-preview ${className}`}>
      <svg viewBox="0 0 700 700" role="img" aria-label="Mapa de Catalunya">
        <defs>
          <radialGradient id="previewGlow" cx="50%" cy="40%" r="70%">
            <stop offset="0%" stopColor="#182444" />
            <stop offset="100%" stopColor="#0a1020" />
          </radialGradient>
          <linearGradient id="previewShine" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#ffffff" stopOpacity="0.12" />
            <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
          </linearGradient>
          <filter id="previewShadow" x="-20%" y="-20%" width="140%" height="140%">
            <feDropShadow dx="0" dy="14" stdDeviation="16" floodColor="#000" floodOpacity="0.55" />
          </filter>
        </defs>
        <rect width="700" height="700" fill="url(#previewGlow)" />
        <g filter="url(#previewShadow)">
          {munis.map((muni) => {
            const d = geometry.pathById.get(muni.id);
            if (!d) return null;
            const empire = EMPIRES[muni.comarcaCode];
            return (
              <path
                key={muni.id}
                d={d}
                fill={empire ?? comarcaColor(muni.comarcaCode, muni.id)}
                stroke="rgba(6,10,22,0.8)"
                strokeWidth={0.6}
              />
            );
          })}
        </g>
        <rect width="700" height="700" fill="url(#previewShine)" />
        {barcelonaCenter && (
          <g className="preview-pulse" transform={`translate(${barcelonaCenter.x} ${barcelonaCenter.y})`}>
            <circle r="5" fill="#ffd166" />
            <circle className="ping" r="5" fill="none" stroke="#ffd166" strokeWidth="1.4" />
          </g>
        )}
      </svg>
      <div className="preview-vignette" aria-hidden="true" />
    </div>
  );
}
