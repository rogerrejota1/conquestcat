import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from 'react';
import type { FeatureCollection } from 'geojson';
import type { Municipi } from '../types';
import { buildMapGeometry } from './mapGeometry';
import { IconCompass, IconMinus, IconPlus, IconReset } from './Icons';

const SIZE = 1000;
const MIN_K = 1;
const MAX_K = 28;
const clamp = (n: number, min: number, max: number) =>
  Math.min(max, Math.max(min, n));

type View = { k: number; x: number; y: number };
type Point = { x: number; y: number };

type MapViewProps = {
  munis: Municipi[];
  features: FeatureCollection;
  colorOf: (id: string) => string;
  sameFaction?: (firstId: string, secondId: string) => boolean;
  isConquestWave?: (id: string) => boolean;
  attackable?: Set<string>;
  dimUnavailable?: boolean;
  selectedId?: string | null;
  attackerId?: string | null;
  flash?: Set<string>;
  onSelect?: (id: string) => void;
  onHover?: (id: string | null, position?: Point) => void;
  focus?: { id: string; otherId?: string; nonce: number } | null;
  empirePatterns?: Array<{ id: string; color: string; secondaryColor?: string }>;
  empireCoats?: Array<{ id: string; coatUrl: string; territoryIds: string[] }>;
  attackerBorderIds?: string[];
  defenderBorderIds?: string[];
  battleHighlightIds?: string[];
  focusPosition?: number;
  fitRequest?: number;
  backgroundFill?: string;
  merge?: {
    centerId: string;
    fromId: string;
    loserIds: Set<string>;
    mergeIds?: Set<string>;
    color: string;
    loserColor?: string;
    nonce: number;
    glowing?: boolean;
  } | null;
  interactive?: boolean;
  locked?: boolean;
  className?: string;
  ariaLabel?: string;
};

export function MapView({
  munis,
  features,
  colorOf,
  sameFaction,
  isConquestWave,
  attackable,
  dimUnavailable = false,
  selectedId,
  attackerId,
  flash,
  onSelect,
  onHover,
  focus,
  empirePatterns,
  empireCoats,
  attackerBorderIds,
  defenderBorderIds,
  battleHighlightIds,
  focusPosition = 0.5,
  fitRequest,
  backgroundFill = 'var(--sim-bg, #101a30)',
  merge,
  interactive = true,
  locked = false,
  className = '',
  ariaLabel = 'Mapa dels municipis de Catalunya',
}: MapViewProps) {
  const geometry = useMemo(() => buildMapGeometry(features, SIZE), [features]);
  const borderPaths = useMemo(() => geometry.boundaries
    .filter(({ owners }) => owners.length < 2 || !sameFaction || owners.slice(1).some((owner) => !sameFaction(owners[0], owner)))
    .map(({ d }) => d)
    .join(' '), [geometry, sameFaction]);
  const glowPaths = useMemo(() => {
    const glowIds = merge?.mergeIds;
    if (!merge?.glowing || !glowIds?.size) return '';
    return geometry.boundaries
      .filter(({ owners }) => owners.some((owner) => glowIds.has(owner)) &&
        (owners.length < 2 || owners.some((owner) => !glowIds.has(owner))))
      .map(({ d }) => d)
      .join(' ');
  }, [geometry, merge?.glowing, merge?.mergeIds]);

  const outerBorderOf = (ids?: string[]) => {
    if (!ids?.length) return '';
    const set = new Set(ids);
    return geometry.boundaries
      .filter(({ owners }) => owners.some((o) => set.has(o)) &&
        (owners.length < 2 || owners.some((o) => !set.has(o))))
      .map(({ d }) => d)
      .join(' ');
  };
  const attackerOuterPath = useMemo(() => outerBorderOf(attackerBorderIds), [geometry, attackerBorderIds]);
  const defenderOuterPath = useMemo(() => outerBorderOf(defenderBorderIds), [geometry, defenderBorderIds]);
  const [view, setView] = useState<View>({ k: 1, x: 0, y: 0 });
  const viewRef = useRef(view);
  viewRef.current = view;

  const svgRef = useRef<SVGSVGElement | null>(null);
  const pointersRef = useRef(new Map<number, Point>());
  const dragRef = useRef<{
    start: Point;
    viewX: number;
    viewY: number;
    moved: boolean;
  } | null>(null);
  const pinchRef = useRef<{
    startDistance: number;
    startK: number;
    startView: { x: number; y: number };
  } | null>(null);
  /** Evita que un gest de dos dits acabi disparant un atac en aixecar el dit. */
  const suppressTapRef = useRef(false);

  const clientToView = useCallback((clientX: number, clientY: number): Point => {
    const rect = svgRef.current?.getBoundingClientRect();
    if (!rect) return { x: SIZE / 2, y: SIZE / 2 };
    const scale = Math.min(rect.width, rect.height) / SIZE;
    const offsetX = (rect.width - SIZE * scale) / 2;
    const offsetY = (rect.height - SIZE * scale) / 2;
    return {
      x: (clientX - rect.left - offsetX) / scale,
      y: (clientY - rect.top - offsetY) / scale,
    };
  }, []);

  const zoomAt = useCallback((point: Point, factor: number) => {
    setView((current) => {
      const k = clamp(current.k * factor, MIN_K, MAX_K);
      const ratio = k / current.k;
      return {
        k,
        x: point.x - (point.x - current.x) * ratio,
        y: point.y - (point.y - current.y) * ratio,
      };
    });
  }, []);

  const resetView = useCallback(() => setView({ k: 1, x: 0, y: 0 }), []);

  useEffect(() => {
    const element = svgRef.current;
    if (!element || !interactive || locked) return;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      const point = clientToView(event.clientX, event.clientY);
      zoomAt(point, Math.exp(-event.deltaY * 0.0015));
    };
    element.addEventListener('wheel', onWheel, { passive: false });
    return () => element.removeEventListener('wheel', onWheel);
  }, [clientToView, interactive, locked, zoomAt]);

  useEffect(() => {
    if (!focus) return;
    const center = geometry.centroidById.get(focus.id);
    if (!center) return;

    const focusIds = new Set<string>([focus.id]);
    if (focus.otherId) focusIds.add(focus.otherId);
    if (attackerBorderIds?.includes(focus.id) || attackerBorderIds?.includes(focus.otherId ?? '')) {
      for (const tid of attackerBorderIds) focusIds.add(tid);
    }
    if (defenderBorderIds?.includes(focus.id) || defenderBorderIds?.includes(focus.otherId ?? '')) {
      for (const tid of defenderBorderIds) focusIds.add(tid);
    }

    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const tid of focusIds) {
      const el = svgRef.current?.querySelector(`path[data-id="${tid}"]`) as SVGGraphicsElement | null;
      const b = el?.getBBox();
      if (b && b.width > 0 && b.height > 0) {
        minX = Math.min(minX, b.x);
        minY = Math.min(minY, b.y);
        maxX = Math.max(maxX, b.x + b.width);
        maxY = Math.max(maxY, b.y + b.height);
      }
    }

    const cx = Number.isFinite(minX) ? (minX + maxX) / 2 : center.x;
    const cy = Number.isFinite(minY) ? (minY + maxY) / 2 : center.y;
    const targetSpan = Number.isFinite(minX) ? Math.max(maxX - minX, maxY - minY) : 0;

    const k = targetSpan > 0
      ? Math.max(2.2, Math.min(13, (SIZE * 0.35) / targetSpan))
      : Math.max(6, Math.min(9, viewRef.current.k * 1.3));
    setView({ k, x: SIZE / 2 - cx * k, y: SIZE * focusPosition - cy * k });
  }, [focus?.nonce, focusPosition, geometry]);

  useEffect(() => {
    if (fitRequest == null) return;
    setView((current) => {
      const duration = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? '0ms' : '650ms';
      svgRef.current?.style.setProperty('--map-view-duration', duration);
      window.setTimeout(() => svgRef.current?.style.removeProperty('--map-view-duration'), 700);
      return { k: 0.92, x: SIZE * 0.04, y: -SIZE * 0.08 };
    });
  }, [fitRequest]);

  const pointerDown = (event: React.PointerEvent<SVGSVGElement>) => {
    if (!interactive || locked) return;
    const element = svgRef.current;
    if (!element) return;
    element.setPointerCapture(event.pointerId);
    pointersRef.current.set(event.pointerId, {
      x: event.clientX,
      y: event.clientY,
    });
    if (pointersRef.current.size === 1) {
      suppressTapRef.current = false;
      const current = viewRef.current;
      dragRef.current = {
        start: clientToView(event.clientX, event.clientY),
        viewX: current.x,
        viewY: current.y,
        moved: false,
      };
    } else if (pointersRef.current.size === 2) {
      suppressTapRef.current = true;
      const points = [...pointersRef.current.values()];
      const distance = Math.hypot(
        points[0].x - points[1].x,
        points[0].y - points[1].y
      );
      const current = viewRef.current;
      pinchRef.current = {
        startDistance: distance || 1,
        startK: current.k,
        startView: { x: current.x, y: current.y },
      };
      dragRef.current = null;
    }
  };

  const pointerMove = (event: React.PointerEvent<SVGSVGElement>) => {
    if (!interactive || locked) return;
    if (pointersRef.current.has(event.pointerId)) {
      pointersRef.current.set(event.pointerId, {
        x: event.clientX,
        y: event.clientY,
      });
    }

    if (pointersRef.current.size === 2 && pinchRef.current) {
      const points = [...pointersRef.current.values()];
      const distance = Math.hypot(
        points[0].x - points[1].x,
        points[0].y - points[1].y
      );
      const center = clientToView(
        (points[0].x + points[1].x) / 2,
        (points[0].y + points[1].y) / 2
      );
      const pinch = pinchRef.current;
      const k = clamp(
        pinch.startK * (distance / pinch.startDistance),
        MIN_K,
        MAX_K
      );
      const ratio = k / pinch.startK;
      setView({
        k,
        x: center.x - (center.x - pinch.startView.x) * ratio,
        y: center.y - (center.y - pinch.startView.y) * ratio,
      });
      return;
    }

    const drag = dragRef.current;
    if (drag && pointersRef.current.size === 1) {
      const point = clientToView(event.clientX, event.clientY);
      const dx = point.x - drag.start.x;
      const dy = point.y - drag.start.y;
      if (Math.abs(dx) + Math.abs(dy) > 4) drag.moved = true;
      if (drag.moved) {
        setView((current) => ({
          ...current,
          x: drag.viewX + dx,
          y: drag.viewY + dy,
        }));
      }
    }
  };

  const pointerUp = (event: React.PointerEvent<SVGSVGElement>) => {
    if (!interactive || locked) return;
    const hadMoved = dragRef.current?.moved ?? false;
    pointersRef.current.delete(event.pointerId);
    if (pointersRef.current.size < 2) pinchRef.current = null;
    if (pointersRef.current.size === 0) {
      dragRef.current = null;
      if (!hadMoved && !suppressTapRef.current) {
        // El punter captura els esdeveniments, així que busquem la ruta real
        // sota el cursor en lloc de confiar en el target del click.
        const element = document.elementFromPoint(
          event.clientX,
          event.clientY
        );
        const path = element?.closest<SVGPathElement>('path.muni');
        const id = path?.dataset.id;
        if (id) onSelect?.(id);
      }
      suppressTapRef.current = false;
    }
  };

  const pointerCancel = (event: React.PointerEvent<SVGSVGElement>) => {
    pointersRef.current.delete(event.pointerId);
    if (pointersRef.current.size < 2) pinchRef.current = null;
    if (pointersRef.current.size === 0) {
      dragRef.current = null;
      suppressTapRef.current = false;
    }
  };

  return (
    <div className={`map-view ${className}`}>
      <svg
        ref={svgRef}
        className="map-svg"
        viewBox={`0 0 ${SIZE} ${SIZE}`}
        preserveAspectRatio="xMidYMid meet"
        role="img"
        aria-label={ariaLabel}
        onPointerDown={pointerDown}
        onPointerMove={pointerMove}
        onPointerUp={pointerUp}
        onPointerCancel={pointerCancel}
      >
        <defs>
          <radialGradient id="oceanGlow" cx="50%" cy="42%" r="68%">
            <stop offset="0%" stopColor="#16213d" />
            <stop offset="58%" stopColor="#0d1529" />
            <stop offset="100%" stopColor="#080d1a" />
          </radialGradient>
          <filter id="softGlow" x="-30%" y="-30%" width="160%" height="160%">
            <feGaussianBlur stdDeviation="5" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
          {merge && (
            <linearGradient id="mergeConcert" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#6ff6ff" />
              <stop offset="35%" stopColor="#ffffff" />
              <stop offset="70%" stopColor="#ffd166" />
              <stop offset="100%" stopColor="#ff5edb" />
            </linearGradient>
          )}
          {merge && (() => {
            const origin = geometry.centroidById.get(merge.centerId);
            if (!origin) return null;
            return (
              <clipPath id={`invasion-clip-${merge.nonce}`}>
                <circle
                  className="invasion-sweep-circle"
                  cx={origin.x}
                  cy={origin.y}
                  r={0}
                />
              </clipPath>
            );
          })()}
          {empirePatterns?.map((emp) => (
            <pattern
              key={`pat-${emp.id}`}
              id={`empire-pat-${emp.id}`}
              width="14"
              height="14"
              patternUnits="userSpaceOnUse"
              patternTransform="rotate(35)"
            >
              <rect width="14" height="14" fill={emp.color} />
              <rect width="7" height="14" fill={emp.secondaryColor ?? '#ffffff'} fillOpacity={emp.secondaryColor ? 0.85 : 0.14} />
            </pattern>
          ))}
          {empireCoats?.map((emp) => (
            <clipPath key={`emp-coat-clip-${emp.id}`} id={`emp-coat-clip-${emp.id}`}>
              {emp.territoryIds.map((tid) => {
                const d = geometry.pathById.get(tid);
                return d ? <path key={tid} d={d} /> : null;
              })}
            </clipPath>
          ))}
          {attackerBorderIds && attackerBorderIds.length > 0 && (
            <clipPath id="attacker-inner-clip">
              {attackerBorderIds.map((tid) => {
                const d = geometry.pathById.get(tid);
                return d ? <path key={tid} d={d} /> : null;
              })}
            </clipPath>
          )}
          {defenderBorderIds && defenderBorderIds.length > 0 && (
            <clipPath id="defender-inner-clip">
              {defenderBorderIds.map((tid) => {
                const d = geometry.pathById.get(tid);
                return d ? <path key={tid} d={d} /> : null;
              })}
            </clipPath>
          )}
        </defs>

        <rect width={SIZE} height={SIZE} fill={backgroundFill} />
        <g className="map-grid" aria-hidden="true">
          {Array.from({ length: 9 }, (_, i) => (
            <line
              key={`v${i}`}
              x1={100 + i * 100}
              y1={0}
              x2={100 + i * 100}
              y2={SIZE}
            />
          ))}
          {Array.from({ length: 9 }, (_, i) => (
            <line
              key={`h${i}`}
              x1={0}
              y1={100 + i * 100}
              x2={SIZE}
              y2={100 + i * 100}
            />
          ))}
        </g>

        <g
          className="map-territory-layer"
          transform={`translate(${view.x} ${view.y}) scale(${view.k})`}
          shapeRendering="geometricPrecision"
        >
          {munis.map((muni) => {
            const d = geometry.pathById.get(muni.id);
            if (!d) return null;
            const classes = ['muni'];
            const absorbedDuringMerge = merge?.loserIds.has(muni.id) ?? false;
            const losingDuringMerge = merge?.loserIds.has(muni.id) ?? false;
            const isTargetCandidate = attackable?.has(muni.id) ?? false;
            const inCombat =
              muni.id === attackerId ||
              muni.id === selectedId ||
              Boolean(attackerBorderIds?.includes(muni.id)) ||
              Boolean(defenderBorderIds?.includes(muni.id)) ||
              Boolean(battleHighlightIds?.includes(muni.id)) ||
              Boolean(merge?.mergeIds?.has(muni.id));
            if (isTargetCandidate) classes.push('attackable', 'target-candidate');
            else if (dimUnavailable && !inCombat) {
              classes.push('locked-out');
            }
            if (selectedId === muni.id) classes.push('selected');
            if (flash?.has(muni.id)) classes.push('flash');
            if (absorbedDuringMerge) classes.push('merging');
            if (absorbedDuringMerge && losingDuringMerge) classes.push('loser');
            return (
              <g key={muni.id}>
                <path
                  d={d}
                  data-id={muni.id}
                  className={classes.join(' ')}
                  fill={colorOf(muni.id)}
                  stroke="none"
                  vectorEffect="non-scaling-stroke"
                  onPointerEnter={(event) =>
                    onHover?.(muni.id, {
                      x: event.clientX,
                      y: event.clientY,
                    })
                  }
                  onPointerLeave={() => onHover?.(null)}
                  style={
                    absorbedDuringMerge
                      ? ({
                          cursor: interactive ? 'pointer' : 'default',
                          '--merge-color': merge?.color ?? '#ffd166',
                          '--loser-color': merge?.loserColor ?? '#ff4d6d',
                          '--fill-duration': '3000ms',
                          '--wave-delay': '0ms',
                          paintOrder: 'stroke',
                        } as CSSProperties)
                      : { cursor: interactive ? 'pointer' : 'default' }
                  }
                />
              </g>
            );
          })}

          {borderPaths && (
            <path
              className="map-borders"
              d={borderPaths}
              fill="none"
              stroke="rgba(7, 12, 24, 0.96)"
              strokeWidth={0.75}
              vectorEffect="non-scaling-stroke"
              pointerEvents="none"
            />
          )}
          {!merge && attackerOuterPath && (
            <g pointerEvents="none" clipPath="url(#attacker-inner-clip)" style={{ filter: 'drop-shadow(0 0 14px rgba(255, 107, 107, 1))' }}>
              <path
                d={attackerOuterPath}
                fill="none"
                stroke="#ffffff"
                strokeOpacity={0.95}
                strokeWidth={12}
                strokeLinejoin="round"
                strokeLinecap="round"
                vectorEffect="non-scaling-stroke"
              />
              <path
                d={attackerOuterPath}
                fill="none"
                stroke="#ffd166"
                strokeWidth={5}
                strokeLinejoin="round"
                strokeLinecap="round"
                vectorEffect="non-scaling-stroke"
              />
            </g>
          )}
          {!merge && defenderOuterPath && (
            <g pointerEvents="none" clipPath="url(#defender-inner-clip)" style={{ filter: 'drop-shadow(0 0 14px rgba(96, 165, 250, 1))' }}>
              <path
                d={defenderOuterPath}
                fill="none"
                stroke="#ffffff"
                strokeOpacity={0.95}
                strokeWidth={12}
                strokeLinejoin="round"
                strokeLinecap="round"
                vectorEffect="non-scaling-stroke"
              />
              <path
                d={defenderOuterPath}
                fill="none"
                stroke="#bfdbfe"
                strokeWidth={5}
                strokeLinejoin="round"
                strokeLinecap="round"
                vectorEffect="non-scaling-stroke"
              />
            </g>
          )}

          {glowPaths && (
            <g className="merge-frontier-lights" aria-hidden="true" pointerEvents="none">
              <path
                className="merge-frontier-halo"
                d={glowPaths}
                fill="none"
                stroke="url(#mergeConcert)"
                strokeWidth={16}
                vectorEffect="non-scaling-stroke"
              />
              <path
                className="merge-frontier-glow"
                d={glowPaths}
                fill="none"
                stroke="#ffffff"
                strokeWidth={3.4}
                vectorEffect="non-scaling-stroke"
              />
              <path
                className="merge-frontier-chase"
                d={glowPaths}
                fill="none"
                stroke="url(#mergeConcert)"
                strokeWidth={3.2}
                strokeDasharray="4 11"
                vectorEffect="non-scaling-stroke"
              />
              <path
                className="merge-frontier-chase spark"
                d={glowPaths}
                fill="none"
                stroke="#ffffff"
                strokeWidth={2}
                strokeDasharray="1.2 15"
                vectorEffect="non-scaling-stroke"
              />
            </g>
          )}

          {merge && (() => {
            const center = geometry.centroidById.get(merge.centerId);
            const from = geometry.centroidById.get(merge.fromId);
            if (!center || !from) return null;
            const dx = from.x - center.x;
            const dy = from.y - center.y;
            const distance = Math.hypot(dx, dy) || 1;
            const bend = Math.min(18, distance * 0.08);
            const controlX = center.x + dx / 2 - (dy / distance) * bend;
            const controlY = center.y + dy / 2 + (dx / distance) * bend;
            // La linea acaba donde empieza la punta: el marker arranca en el
            // extremo del trazo y se orienta hacia el municipio conquistado.
            const headLength = Math.min(18, distance * 0.35);
            const endDx = from.x - controlX;
            const endDy = from.y - controlY;
            const endDistance = Math.hypot(endDx, endDy) || 1;
            const endX = from.x - (endDx / endDistance) * headLength;
            const endY = from.y - (endDy / endDistance) * headLength;
            const route = `M ${center.x} ${center.y} Q ${controlX} ${controlY} ${endX} ${endY}`;
            return null;
          })()}
          {empireCoats?.map((emp) => {
            let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
            for (const tid of emp.territoryIds) {
              const el = svgRef.current?.querySelector(`path[data-id="${tid}"]`) as SVGGraphicsElement | null;
              const b = el?.getBBox();
              if (b && b.width > 0 && b.height > 0) {
                minX = Math.min(minX, b.x);
                minY = Math.min(minY, b.y);
                maxX = Math.max(maxX, b.x + b.width);
                maxY = Math.max(maxY, b.y + b.height);
              }
            }
            if (!Number.isFinite(minX)) return null;
            const isCombatEmpire =
              emp.territoryIds.some((tid) =>
                attackerBorderIds?.includes(tid) ||
                defenderBorderIds?.includes(tid) ||
                attackable?.has(tid)
              ) ||
              Boolean(merge && emp.territoryIds.some((tid) => merge.mergeIds?.has(tid)));
            return (
              <image
                key={`emp-coat-img-${emp.id}`}
                href={emp.coatUrl}
                x={minX}
                y={minY}
                width={maxX - minX}
                height={maxY - minY}
                preserveAspectRatio="xMidYMid meet"
                clipPath={`url(#emp-coat-clip-${emp.id})`}
                opacity={dimUnavailable && !isCombatEmpire ? 0.22 : 0.92}
                pointerEvents="none"
              />
            );
          })}
          {merge && merge.loserIds.size > 0 && (() => {
            const origin = geometry.centroidById.get(merge.centerId);
            return (
              <g pointerEvents="none">
                <g clipPath={`url(#invasion-clip-${merge.nonce})`}>
                  {[...merge.loserIds].map((id) => {
                    const d = geometry.pathById.get(id);
                    if (!d) return null;
                    return (
                      <path
                        key={`inv-${id}`}
                        d={d}
                        fill={merge.color}
                        fillOpacity={0.96}
                      />
                    );
                  })}
                  {[...merge.loserIds].map((id) => {
                    const d = geometry.pathById.get(id);
                    if (!d) return null;
                    return (
                      <path
                        key={`inv-tint-${id}`}
                        d={d}
                        fill="url(#mergeConcert)"
                        fillOpacity={0.28}
                      />
                    );
                  })}
                </g>
                {origin && (
                  <>
                    <circle
                      key={`shock-glow-${merge.nonce}`}
                      className="invasion-shockwave-glow"
                      cx={origin.x}
                      cy={origin.y}
                      r={0}
                    />
                    <circle
                      key={`shock-${merge.nonce}`}
                      className="invasion-shockwave-ring"
                      cx={origin.x}
                      cy={origin.y}
                      r={0}
                    />
                  </>
                )}
              </g>
            );
          })()}
        </g>

      </svg>

      {interactive && !locked && (
        <div className="zoom-controls" aria-label="Controls del mapa">
          <button
            type="button"
            className="icon-btn"
            onClick={() => zoomAt({ x: SIZE / 2, y: SIZE / 2 }, 1.45)}
            aria-label="Apropa"
          >
            <IconPlus size={18} />
          </button>
          <button
            type="button"
            className="icon-btn"
            onClick={() => zoomAt({ x: SIZE / 2, y: SIZE / 2 }, 1 / 1.45)}
            aria-label="Allunya"
          >
            <IconMinus size={18} />
          </button>
          <button
            type="button"
            className="icon-btn"
            onClick={resetView}
            aria-label="Centra el mapa"
          >
            <IconReset size={17} />
          </button>
        </div>
      )}

      <div className="map-compass" aria-hidden="true">
        <IconCompass size={18} />
        <span>N</span>
      </div>
    </div>
  );
}
