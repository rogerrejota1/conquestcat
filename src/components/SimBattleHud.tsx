import { useEffect, useState, type CSSProperties } from 'react';
import { useI18n } from '../i18n';
import { Die } from './BattleModal';
import { IconCrown, IconDice, IconSwords } from './Icons';

export type SimPhase =
  | 'idle'
  | 'select'
  | 'target'
  | 'roll'
  | 'merge'
  | 'paused'
  | 'done';

export type SimSide = {
  name: string;
  color: string;
  munis: number;
  population: number;
  coatUrl?: string;
};

export type SimBattleView = {
  attacker: SimSide;
  defender: SimSide;
  aDice: number[];
  dDice: number[];
  aSum: number;
  dSum: number;
  aMultiplier: number;
  dMultiplier: number;
  aFinal: number;
  dFinal: number;
  winnerName: string;
  loserName: string;
  gained: number;
  won: boolean;
  toName: string;
  comarca: string;
  decisive?: boolean;
  comeback?: boolean;
  attackerDiceCount?: number;
  defenderDiceCount?: number;
  attackerExtra?: boolean;
  defenderExtra?: boolean;
};

function CoatBgImage({ src }: { src?: string }) {
  const [errored, setErrored] = useState(false);
  useEffect(() => {
    setErrored(false);
  }, [src]);
  if (!src || errored) {
    return (
      <svg className="sim-hud-side-bg-coat" viewBox="0 0 64 64" aria-hidden="true">
        <path d="M12 10h40v24c0 13-11 21-20 24C23 55 12 47 12 34V10z" fill="none" stroke="currentColor" strokeWidth="3" />
        <text x="32" y="38" textAnchor="middle" fontSize="22" fontWeight="700" fill="currentColor">?</text>
      </svg>
    );
  }
  return <img className="sim-hud-side-bg-coat" src={src} alt="" onError={() => setErrored(true)} />;
}

function droppedIndex(dice: number[]): number {
  if (dice.length <= 3) return -1;
  let min = dice[0];
  let index = 0;
  for (let i = 1; i < dice.length; i++) {
    if (dice[i] < min) {
      min = dice[i];
      index = i;
    }
  }
  return index;
}

function rollOrder(battle: SimBattleView, tieBreakVisible: boolean): Array<'a' | 'd'> {
  const order: Array<'a' | 'd'> = [];
  const aBase = battle.attackerDiceCount ?? 3 + Number(battle.attackerExtra);
  const dBase = battle.defenderDiceCount ?? 3 + Number(battle.defenderExtra);
  const aCount = tieBreakVisible ? battle.aDice.length : aBase;
  const dCount = tieBreakVisible ? battle.dDice.length : dBase;
  for (let i = 0; i < Math.max(aBase, dBase); i++) {
    if (i < aBase) order.push('a');
    if (i < dBase) order.push('d');
  }
  if (tieBreakVisible) {
    const aTieCount = aCount - aBase;
    const dTieCount = dCount - dBase;
    for (let i = 0; i < Math.max(aTieCount, dTieCount); i++) {
      if (i < aTieCount) order.push('a');
      if (i < dTieCount) order.push('d');
    }
  }
  return order;
}

export function SimBattleHud({
  phase,
  cycleName,
  battle,
  revealed,
  rollingTick,
  rollingComplete,
  settlingLastDie,
  resultReady,
  turnNumber,
  turnBattle,
  candidateCount,
  tieBreakVisible,
  attackerPreview,
  defenderPreview,
}: {
  phase: SimPhase;
  cycleName: string | null;
  battle: SimBattleView | null;
  revealed: number;
  rollingTick: number;
  rollingComplete: boolean;
  settlingLastDie: boolean;
  resultReady: boolean;
  turnNumber: number;
  turnBattle: number;
  candidateCount: number;
  tieBreakVisible: boolean;
  attackerPreview?: { name: string; population?: number; coatUrl?: string } | null;
  defenderPreview?: { name: string; population?: number; coatUrl?: string } | null;
}) {
  const { t, lang, fmtNum, fmtMult } = useI18n();

  const visible =
    phase === 'select' ||
    phase === 'target' ||
    (battle && (phase === 'roll' || phase === 'merge'));
  if (!visible) return null;

  const label =
    phase === 'select'
      ? (lang === 'es' ? 'Sorteo atacante' : 'Sorteig atacant')
      : phase === 'target'
        ? (lang === 'es' ? 'Sorteo defensor' : 'Sorteig defensor')
        : phase === 'merge'
          ? t('simPhaseMerge')
          : t('simPhaseRoll');

  const baseCountA = battle?.attackerDiceCount ?? 3;
  const baseCountD = battle?.defenderDiceCount ?? 3;
  const shownA = Math.min(revealed, tieBreakVisible ? (battle?.aDice.length ?? 0) : baseCountA);
  const shownD = Math.min(revealed, tieBreakVisible ? (battle?.dDice.length ?? 0) : baseCountD);
  const activeDieIndex = rollingComplete ? -1 : revealed - 1;
  const shownBaseResults = Boolean(battle && shownA >= baseCountA && shownD >= baseCountD);
  const hasTieBreak = Boolean(battle && battle.aFinal === battle.dFinal);
  const shownAllDice = Boolean(battle && shownA >= (tieBreakVisible ? battle.aDice.length : baseCountA) && shownD >= (tieBreakVisible ? battle.dDice.length : baseCountD));
  const done = Boolean(battle && resultReady && shownBaseResults && shownAllDice && (!hasTieBreak || tieBreakVisible));
  const showDuelTotal = done || Boolean(hasTieBreak && resultReady && shownBaseResults && !tieBreakVisible);
  const totalA = battle?.aFinal ?? 0;
  const totalD = battle?.dFinal ?? 0;

  const dice = (side: 'a' | 'd', values: number[], otherValues: number[], shown: number, complete: boolean, hasExtra: boolean, baseCount: number) => {
    const initialDiceCount = 3 + Number(hasExtra);
    const initialRoll = values.slice(0, initialDiceCount);
    const visibleValues = tieBreakVisible ? values : values.slice(0, baseCount);
    return (
    <div className="sim-hud-dice">
      {visibleValues.map((value, index) => {
        const isSettling = settlingLastDie && activeDieIndex === index;
        const isRolling = phase === 'roll' && !rollingComplete && !isSettling && activeDieIndex === index;
        const otherValue = otherValues[index];
        const outcome: 'high' | 'tie' | 'low' | undefined =
          !isRolling && index < shownA && index < shownD && otherValue !== undefined
            ? value > otherValue
              ? 'high'
              : value < otherValue
                ? 'low'
                : 'tie'
            : undefined;
        return index < shown ? (
          <Die
            key={index}
            value={
              isRolling
                ? ((rollingTick + index * 3 + (side === 'd' ? 2 : 0)) % 6) + 1
              : value
            }
            extra={hasExtra && index === 3}
            tieBreak={index >= initialDiceCount}
            dropped={false}
            rolling={isRolling}
            settling={isSettling}
            outcome={outcome}
          />
        ) : (
          <span key={index} className="die pending" aria-hidden="true">
            ?
          </span>
        );
      })}
    </div>
    );
  };

  return (
    <section className={`sim-battle-hud phase-${phase}${battle?.decisive ? ' decisive' : ''}`}>
      <div className="sim-hud-head">
        <span className="sim-hud-phase">
          <IconDice size={17} />
          {label}
        </span>
        <span className="sim-hud-battle">
          {t('simBattleProgressHud', { turn: fmtNum(turnNumber), n: fmtNum(turnBattle) }).replace(/\btorn\b/gi, 'EPISODI')}
        </span>
      </div>
      {battle?.decisive && (
        <div className="sim-decisive-badge"><IconSwords size={18} />{t('simDecisive')}</div>
      )}
      {phase === 'merge' && battle && battle.gained >= 5 && (
        <div className="sim-viral-badge fallen">{lang === 'es' ? '¡IMPERIO CAÍDO!' : 'IMPERI CAIGUT!'}</div>
      )}
      {phase === 'merge' && battle && battle.gained < 5 && battle.comeback && (
        <div className="sim-viral-badge upset">{lang === 'es' ? '¡SORPRESA!' : 'SORPRESA!'}</div>
      )}

      {(phase === 'select' || phase === 'target') && !battle && (
        <>
          <div className="sim-hud-duel-total" aria-live="polite">
            <span>—</span>
            <em>VS</em>
            <span>—</span>
          </div>
          <div className="sim-hud-duel">
            <div
              className="sim-hud-side"
              style={{ '--side-color': '#ef4444' } as CSSProperties}
            >
              <CoatBgImage src={attackerPreview?.coatUrl} />
              <div className="sim-hud-side-head">
                <span className="sim-hud-dot" />
                <div>
                  <span className="sim-hud-role">{t('attacker')}</span>
                  <strong>{phase === 'select' ? (cycleName ?? '· · ·') : (attackerPreview?.name ?? '· · ·')}</strong>
                  <span>{attackerPreview?.population !== undefined ? `${fmtNum(attackerPreview.population)} hab.` : '\u00A0'}</span>
                </div>
              </div>
            </div>

            <div
              className="sim-hud-side defender"
              style={{ '--side-color': '#3b82f6' } as CSSProperties}
            >
              {phase === 'target' && <CoatBgImage src={defenderPreview?.coatUrl} />}
              <div className="sim-hud-side-head">
                <span className="sim-hud-dot" />
                <div>
                  <span className="sim-hud-role">{t('defender')}</span>
                  <strong>{phase === 'target' ? (cycleName ?? '· · ·') : '· · ·'}</strong>
                  <span>{phase === 'target' && defenderPreview?.population !== undefined ? `${fmtNum(defenderPreview.population)} hab.` : '\u00A0'}</span>
                </div>
              </div>
            </div>
          </div>
        </>
      )}

      {battle && (phase === 'roll' || phase === 'merge') && (
        <>
          <div className="sim-hud-duel-total" aria-live="polite">
            <span className={done ? (battle.won ? 'total-winner' : 'total-loser') : ''}>{showDuelTotal ? fmtNum(totalA) : '—'}</span>
            <em>VS</em>
            <span className={done ? (battle.won ? 'total-loser' : 'total-winner') : ''}>{showDuelTotal ? fmtNum(totalD) : '—'}</span>
          </div>
          <div className="sim-hud-duel">
            <div
              className={`sim-hud-side${done && battle.won ? ' battle-winner' : ''}${done && !battle.won ? ' battle-loser' : ''}`}
              style={{ '--side-color': '#ef4444' } as CSSProperties}
            >
              <CoatBgImage src={battle.attacker.coatUrl ?? attackerPreview?.coatUrl} />
              <div className="sim-hud-side-head">
                <span className="sim-hud-dot" />
                <div>
                  <span className="sim-hud-role">{t('attacker')}</span>
                  <strong>{battle.attacker.name}</strong>
                  <span>
                    {fmtNum(battle.attacker.population)} hab.
                  </span>
                </div>
              </div>
              {dice('a', battle.aDice, battle.dDice, shownA, done, battle.attackerExtra ?? false, baseCountA)}
              <div className="sim-hud-score">
                <em>{fmtMult(battle.aMultiplier)}</em>
              </div>
            </div>

            <div
              className={`sim-hud-side defender${done && !battle.won ? ' battle-winner' : ''}${done && battle.won ? ' battle-loser' : ''}`}
              style={{ '--side-color': '#3b82f6' } as CSSProperties}
            >
              <CoatBgImage src={battle.defender.coatUrl ?? defenderPreview?.coatUrl} />
              <div className="sim-hud-side-head">
                <span className="sim-hud-dot" />
                <div>
                  <span className="sim-hud-role">{t('defender')}</span>
                  <strong>{battle.defender.name}</strong>
                  <span>
                    {fmtNum(battle.defender.population)} hab.
                  </span>
                </div>
              </div>
              {dice('d', battle.dDice, battle.aDice, shownD, done, battle.defenderExtra ?? false, baseCountD)}
              <div className="sim-hud-score">
                <em>{fmtMult(battle.dMultiplier)}</em>
              </div>
            </div>
          </div>

          {shownBaseResults && rollingComplete && hasTieBreak && !tieBreakVisible && (
            <div className="sim-tie-break-pending">{t('simTieBreakPending')}</div>
          )}

          {phase === 'merge' && (
            <div className="sim-hud-impact">
              <div className="sim-hud-merge">
                <IconCrown size={18} />
                <span>
                  {battle.won
                    ? t('simAbsorbs', {
                        winner: battle.winnerName,
                        loser: battle.loserName,
                      })
                    : (lang === 'es'
                        ? `${battle.winnerName} resiste y absorbe a ${battle.loserName}`
                        : `${battle.winnerName} resisteix i absorbeix ${battle.loserName}`)}
                </span>
              </div>
            </div>
          )}
        </>
      )}
    </section>
  );
}
