import { useEffect, useMemo, useState } from 'react';
import { useI18n } from '../i18n';
import {
  IconCheck,
  IconCrown,
  IconDice,
  IconHeart,
  IconShare,
  IconShield,
  IconTrophy,
} from './Icons';
import { Modal } from './Modal';

export type ResultStats = {
  territories: number;
  population: number;
  score: number;
  battles: number;
  bestStreak: number;
  comarques: number;
  elapsedMs: number;
};

export function ResultModal({
  open,
  won,
  stats,
  onNewGame,
  onHome,
}: {
  open: boolean;
  won: boolean;
  stats: ResultStats;
  onNewGame: () => void;
  onHome: () => void;
}) {
  const { t, lang, fmtNum, fmtPop } = useI18n();
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!open) setCopied(false);
  }, [open]);

  const confetti = useMemo(
    () =>
      Array.from({ length: 26 }, (_, i) => ({
        left: `${(i * 37) % 100}%`,
        delay: `${(i % 9) * 0.13}s`,
        color: ['#ff4d6d', '#ffd166', '#3ddc97', '#5aa9ff', '#b388ff'][i % 5],
        rotate: `${(i * 47) % 360}deg`,
      })),
    []
  );

  const minutes = Math.floor(stats.elapsedMs / 60000);
  const seconds = Math.floor((stats.elapsedMs % 60000) / 1000);
  const elapsed = minutes > 0 ? `${minutes} ${t('timeMin')} ${seconds} ${t('timeSec')}` : `${seconds} ${t('timeSec')}`;

  const share = async () => {
    const text =
      lang === 'ca'
        ? `Conquesta Catalunya · He conquerit ${stats.territories} municipis i ${fmtNum(stats.population)} habitants amb ${fmtNum(stats.score)} punts en ${stats.battles} batalles.`
        : `Conquista Cataluña · He conquistado ${stats.territories} municipios y ${fmtNum(stats.population)} habitantes con ${fmtNum(stats.score)} puntos en ${stats.battles} batallas.`;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      /* clipboard bloquejat */
    }
  };

  return (
    <Modal
      open={open}
      onClose={onHome}
      className={`result-modal ${won ? 'won' : 'lost'}`}
      dismissible={false}
      labelledBy="result-title"
    >
      {won && (
        <div className="confetti" aria-hidden="true">
          {confetti.map((piece, index) => (
            <span
              key={index}
              style={{
                left: piece.left,
                animationDelay: piece.delay,
                background: piece.color,
                transform: `rotate(${piece.rotate})`,
              }}
            />
          ))}
        </div>
      )}

      <div className="result-hero">
        <span className="result-icon">
          {won ? <IconTrophy size={38} /> : <IconShield size={38} />}
        </span>
        <span className="eyebrow">{won ? 'VICTÒRIA' : 'DERROTA'}</span>
        <h2 id="result-title">{won ? t('resultWinTitle') : t('resultLoseTitle')}</h2>
        <p>
          {won
            ? t('resultWinDesc', {
                n: stats.territories,
                pop: fmtPop(stats.population),
              })
            : t('resultLoseDesc', { n: stats.battles })}
        </p>
      </div>

      <div className="result-stats">
        <div>
          <IconCrown size={18} />
          <strong>{fmtNum(stats.territories)}</strong>
          <span>{t('territories')}</span>
        </div>
        <div>
          <IconHeart size={18} />
          <strong>{fmtNum(stats.population)}</strong>
          <span>{t('population')}</span>
        </div>
        <div>
          <IconDice size={18} />
          <strong>{fmtNum(stats.score)}</strong>
          <span>{t('score')}</span>
        </div>
        <div>
          <IconTrophy size={18} />
          <strong>{fmtNum(stats.bestStreak)}</strong>
          <span>{t('resultBestStreak')}</span>
        </div>
        <div>
          <IconCrown size={18} />
          <strong>{fmtNum(stats.comarques)}</strong>
          <span>{t('comarques')}</span>
        </div>
        <div>
          <IconCheck size={18} />
          <strong>{elapsed}</strong>
          <span>{t('resultTime')}</span>
        </div>
      </div>

      <div className="result-actions">
        <button type="button" className="btn btn-primary btn-large" onClick={onNewGame}>
          <IconDice size={19} />
          {t('resultNewGame')}
        </button>
        <button type="button" className="btn btn-ghost" onClick={share}>
          {copied ? <IconCheck size={17} /> : <IconShare size={17} />}
          {copied ? t('resultCopied') : t('resultShare')}
        </button>
        <button type="button" className="btn btn-quiet" onClick={onHome}>
          {t('resultHome')}
        </button>
      </div>
    </Modal>
  );
}
