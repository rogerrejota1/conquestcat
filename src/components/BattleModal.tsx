import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import { useI18n } from '../i18n';
import type { BattleReport } from '../game/freeGame';
import { PLAYER_COLOR } from '../game/engine';
import { playSound } from '../sound';
import {
  IconCrown,
  IconDice,
  IconHeart,
  IconShield,
  IconSwords,
} from './Icons';
import { Modal } from './Modal';

const PIP_POSITIONS: Record<number, number[]> = {
  1: [4],
  2: [0, 8],
  3: [0, 4, 8],
  4: [0, 2, 6, 8],
  5: [0, 2, 4, 6, 8],
  6: [0, 2, 3, 5, 6, 8],
};

export function Die({
  value,
  extra = false,
  dropped = false,
  rolling = false,
  settling = false,
  tieBreak = false,
  outcome,
}: {
  value: number;
  extra?: boolean;
  dropped?: boolean;
  rolling?: boolean;
  settling?: boolean;
  tieBreak?: boolean;
  outcome?: 'high' | 'tie' | 'low';
}) {
  const on = PIP_POSITIONS[value] ?? [];
  return (
    <span
      className={`die${extra ? ' extra' : ''}${tieBreak ? ' tie-break' : ''}${dropped ? ' dropped' : ''}${
        outcome ? ` die-${outcome}` : ''
      }${
        rolling ? ` rolling${settling ? ' settling' : ''}` : ''
      }`}
      aria-label={`${value}`}
    >
      {Array.from({ length: 9 }, (_, slot) => (
        <span key={slot} className={`pip${on.includes(slot) ? ' on' : ''}`} />
      ))}
      {extra && <span className="die-extra">+1</span>}
      {tieBreak && <span className="die-tie-break">↔</span>}
    </span>
  );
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

export function BattleModal({
  open,
  report,
  onClose,
}: {
  open: boolean;
  report: BattleReport | null;
  onClose: () => void;
}) {
  const { t, fmtNum, fmtMult } = useI18n();
  const [rolling, setRolling] = useState(false);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    if (!open || !report) return;
    setRolling(true);
    setTick(0);
    playSound('dice');
    const interval = window.setInterval(() => setTick((value) => value + 1), 75);
    const timeout = window.setTimeout(() => {
      setRolling(false);
      window.clearInterval(interval);
      playSound(report.won ? 'conquer' : 'lose');
    }, 1150);
    return () => {
      window.clearInterval(interval);
      window.clearTimeout(timeout);
    };
  }, [open, report]);

  const rollingDice = (count: number) =>
    Array.from({ length: count }, (_, i) => ((tick * 7 + i * 13 + 3) % 6) + 1);

  const scoreRows = useMemo(() => {
    if (!report || !report.won) return [];
    return [
      { key: 'battleBase', value: report.scoreParts.base },
      { key: 'battleDice', value: report.scoreParts.battle },
      { key: 'battleStreak', value: report.scoreParts.streak },
      { key: 'battleUpset', value: report.scoreParts.upset },
      { key: 'battleComeback', value: report.scoreParts.comeback },
    ].filter((row) => row.value > 0);
  }, [report]);

  if (!report) return null;
  const attackerDice = rolling ? rollingDice(report.result.aDice.length) : report.result.aDice;
  const defenderDice = rolling ? rollingDice(report.result.dDice.length) : report.result.dDice;
  const attackBaseDice = 3 + Number(report.result.aExtra);
  const defendBaseDice = 3 + Number(report.result.dExtra);
  const attackDrop = droppedIndex(report.result.aDice.slice(0, attackBaseDice));
  const defendDrop = droppedIndex(report.result.dDice.slice(0, defendBaseDice));

  return (
    <Modal
      open={open}
      onClose={onClose}
      className={`battle-modal ${report.won ? 'won' : 'lost'}`}
      dismissible={!rolling}
      labelledBy="battle-title"
    >
      <div className="battle-head">
        <span className="eyebrow">{t('battleTarget', { name: report.targetName })}</span>
        <h2 id="battle-title">
          {rolling
            ? t('battleRolling')
            : report.won
              ? t('battleWin')
              : t('battleLose')}
        </h2>
        <span className="battle-comarca">{report.comarca}</span>
      </div>

      <div className="battle-board">
        <div className="battle-side" style={{ '--side-color': PLAYER_COLOR } as CSSProperties}>
          <div className="side-head">
            <span className="side-dot" />
            <div>
              <span className="side-role">{t('attacker')}</span>
              <strong>{report.attacker.name}</strong>
              <span>{fmtNum(report.attacker.population)} hab.</span>
            </div>
          </div>
          <div className="dice-row">
            {attackerDice.map((value, index) => (
              <Die
                key={index}
                value={value}
                extra={report.result.aExtra && index === 3}
                tieBreak={index >= attackBaseDice}
                dropped={!rolling && index < attackBaseDice && attackDrop === index}
                rolling={rolling}
              />
            ))}
          </div>
          <div className="side-score">
            <span>{t('battleTotal')}</span>
            <strong>{rolling ? '–' : report.result.aSum}</strong>
            <span>{fmtMult(report.attacker.multiplier)}</span>
            <b>{rolling ? '–' : report.result.aFinal.toLocaleString('ca-ES', { maximumFractionDigits: 1 })}</b>
          </div>
          {report.result.aExtra && <div className="extra-tag">{t('battleExtra')}</div>}
        </div>

        <div className="battle-vs">
          <span>
            <IconSwords size={18} />
            VS
          </span>
        </div>

        <div
          className="battle-side defender"
          style={{ '--side-color': report.defender.color ?? '#8a97ad' } as CSSProperties}
        >
          <div className="side-head">
            <span className="side-dot" />
            <div>
              <strong>{report.defender.name}</strong>
              <span>{fmtNum(report.defender.population)} hab.</span>
            </div>
          </div>
          <div className="dice-row">
            {defenderDice.map((value, index) => (
              <Die
                key={index}
                value={value}
                extra={report.result.dExtra && index === 3}
                tieBreak={index >= defendBaseDice}
                dropped={!rolling && index < defendBaseDice && defendDrop === index}
                rolling={rolling}
              />
            ))}
          </div>
          <div className="side-score">
            <span>{t('battleTotal')}</span>
            <strong>{rolling ? '–' : report.result.dSum}</strong>
            <span>{fmtMult(report.defender.multiplier)}</span>
            <b>{rolling ? '–' : report.result.dFinal.toLocaleString('ca-ES', { maximumFractionDigits: 1 })}</b>
          </div>
          {report.result.dExtra && <div className="extra-tag">{t('battleExtra')}</div>}
        </div>
      </div>

      {!rolling && (
        <div className="battle-outcome">
          <div className={`verdict ${report.won ? 'win' : 'lose'}`}>
            <span className="verdict-icon">
              {report.won ? <IconCrown size={26} /> : <IconShield size={26} />}
            </span>
            <div>
              <h3>
                {report.won ? t('battleWin') : t('battleLose')}
              </h3>
              <p>
                {report.won
                  ? t('battleConqueredTarget', {
                      name: report.defender.name,
                    })
                  : t('battleLostLife')}
              </p>
              {report.won && report.tookEmpire && (
                <p className="verdict-empire">
                  {t('battleTookEmpire', { name: report.defender.name })}
                </p>
              )}
            </div>
            {report.won ? (
              <div className="verdict-points">
                +{fmtNum(report.scoreGain)}
                <span>{t('score')}</span>
              </div>
            ) : (
              <div className="verdict-lives">
                <IconHeart size={15} />
                <span>{report.livesAfter}</span>
              </div>
            )}
          </div>

          {report.won && scoreRows.length > 0 && (
            <div className="score-breakdown">
              {scoreRows.map((row) => (
                <div key={row.key}>
                  <span>{t(row.key)}</span>
                  <b>+{fmtNum(row.value)}</b>
                </div>
              ))}
            </div>
          )}

          <button type="button" className="btn btn-primary btn-large battle-continue" onClick={onClose}>
            <IconDice size={18} />
            {t('battleContinue')}
          </button>
        </div>
      )}

      {rolling && (
        <div className="battle-rolling-bar">
          <span className="rolling-dot" />
          {t('battleRolling')}
        </div>
      )}
    </Modal>
  );
}

