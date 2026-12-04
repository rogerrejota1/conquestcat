import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useI18n } from '../i18n';
import type { CatalunyaData } from '../data';
import type { Lang, Municipi } from '../types';
import { comarcaColor, PLAYER_COLOR } from '../game/engine';
import {
  beginNextRound,
  conqueredStats,
  playerAttack,
  targetIds,
  type BattleReport,
  type FreeGame,
  type LogEntry,
} from '../game/freeGame';
import { clearSave, writeSave } from '../game/storage';
import { playSound } from '../sound';
import {
  IconArrowLeft,
  IconClose,
  IconDice,
  IconHeart,
  IconReset,
  IconSwords,
  IconTarget,
} from './Icons';
import { GameActions } from './Header';
import { MapView } from './MapView';
import { BattleModal } from './BattleModal';
import { ResultModal } from './ResultModal';
import { Modal } from './Modal';

type FreeModeScreenProps = {
  data: CatalunyaData;
  game: FreeGame;
  setGame: (game: FreeGame) => void;
  onHome: () => void;
  onNewGame: (difficulty: FreeGame['difficulty']) => void;
  onHelp: () => void;
  lang: Lang;
  onLang: (lang: Lang) => void;
  sound: boolean;
  onSound: () => void;
};

type Hover = { id: string; x: number; y: number };

const DRAW_TICKS = 16;
const DRAW_TICK_MS = 75;

export function FreeModeScreen({
  data,
  game,
  setGame,
  onHome,
  onNewGame,
  onHelp,
  lang,
  onLang,
  sound,
  onSound,
}: FreeModeScreenProps) {
  const { t, fmtNum, fmtPop, fmtMult, fmtPct } = useI18n();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [hover, setHover] = useState<Hover | null>(null);
  const [battle, setBattle] = useState<BattleReport | null>(null);
  const [battleOpen, setBattleOpen] = useState(false);
  const [resultOpen, setResultOpen] = useState(false);
  const [confirmRestart, setConfirmRestart] = useState(false);
  const [focus, setFocus] = useState<{ id: string; nonce: number } | null>(null);
  const [flash, setFlash] = useState<Set<string>>(new Set());
  const [drawing, setDrawing] = useState(game.phase === 'playing');
  const [rollingId, setRollingId] = useState<string | null>(null);
  const flashTimeout = useRef<number | null>(null);
  const battleGuard = useRef(false);

  const attacker = game.attackerId
    ? data.byId.get(game.attackerId)
    : undefined;
  const displayId = drawing ? rollingId : game.attackerId;
  const displayMuni = displayId ? data.byId.get(displayId) : undefined;
  const attackable = useMemo(
    () => (drawing ? new Set<string>() : targetIds(game)),
    [drawing, game]
  );
  const selectedMuni = selectedId ? data.byId.get(selectedId) : null;
  const selectedIsAttacker = selectedId === game.attackerId;
  const selectedAttackable = selectedId ? attackable.has(selectedId) : false;
  const multiplier = attacker
    ? game.engine.multiplierOf(`ind:${attacker.id}`)
    : 1;
  const comarques = conqueredStats(game);
  const progress = Math.min(100, (game.wins / game.goal) * 100);

  useEffect(() => {
    if (game.phase === 'playing') writeSave(game);
    else clearSave();
  }, [game]);

  useEffect(() => {
    if (game.phase !== 'playing' || !game.attackerId) return;
    setSelectedId(null);
    setHover(null);
    setDrawing(true);
    setRollingId(null);
    playSound('dice');
    let ticks = 0;
    const interval = window.setInterval(() => {
      ticks += 1;
      const random = data.munis[Math.floor(Math.random() * data.munis.length)];
      if (random) setRollingId(random.id);
      if (ticks >= DRAW_TICKS) {
        window.clearInterval(interval);
        setRollingId(game.attackerId);
        setDrawing(false);
        setFocus({ id: game.attackerId!, nonce: Date.now() });
        playSound('select');
      }
    }, DRAW_TICK_MS);
    return () => window.clearInterval(interval);
  }, [game.attackerId, game.phase, game.round, data.munis]);

  useEffect(() => {
    return () => {
      if (flashTimeout.current) window.clearTimeout(flashTimeout.current);
    };
  }, []);

  const colorOf = useCallback(
    (id: string) => {
      if (id === displayId) return PLAYER_COLOR;
      const muni = data.byId.get(id);
      return muni ? comarcaColor(muni.comarcaCode, muni.id) : '#253049';
    },
    [data.byId, displayId]
  );

  const handleHover = useCallback(
    (id: string | null, position?: { x: number; y: number }) => {
      if (!id || !position) {
        setHover(null);
        return;
      }
      setHover({ id, x: position.x, y: position.y });
    },
    []
  );

  const attack = (targetId: string) => {
    if (battleGuard.current) return;
    const outcome = playerAttack(game, targetId);
    if (!outcome) return;
    battleGuard.current = true;
    setGame(outcome.game);
    setBattle(outcome.report);
    setBattleOpen(true);
    setSelectedId(null);
    setFlash(new Set([targetId]));
    if (flashTimeout.current) window.clearTimeout(flashTimeout.current);
    flashTimeout.current = window.setTimeout(() => setFlash(new Set()), 1100);
  };

  const selectMunicipi = (id: string) => {
    if (drawing || game.phase !== 'playing') return;
    if (id === game.attackerId) {
      playSound('select');
      setSelectedId(null);
      return;
    }
    if (attackable.has(id)) {
      playSound('select');
      attack(id);
      return;
    }
    playSound('select');
    setSelectedId(id);
  };

  const closeBattle = () => {
    battleGuard.current = false;
    setBattleOpen(false);
    if (game.phase !== 'playing') {
      setResultOpen(true);
      return;
    }
    setDrawing(true);
    setRollingId(null);
    setGame(beginNextRound(game));
  };

  const restart = () => {
    clearSave();
    battleGuard.current = false;
    setConfirmRestart(false);
    setResultOpen(false);
    setBattle(null);
    setSelectedId(null);
    setRollingId(null);
    setDrawing(true);
    onNewGame(game.difficulty);
  };

  const resultStats = {
    territories: game.wins,
    population: game.conqueredPopulation,
    score: game.score,
    battles: game.battles,
    bestStreak: game.bestStreak,
    comarques: comarques.comarques,
    elapsedMs: game.startedAt ? Date.now() - game.startedAt : 0,
  };

  const hoverMuni = hover ? data.byId.get(hover.id) : null;
  const hoverHint = hover
    ? game.phase !== 'playing' || drawing
      ? t('drawing')
      : hover.id === game.attackerId
        ? t('tooltipCurrentRoll')
        : attackable.has(hover.id)
          ? t('tooltipClickAttack')
          : t('adjacentOnly')
    : '';

  const logText = (entry: LogEntry): string => {
    switch (entry.kind) {
      case 'playerWin':
        return t('logPlayerWin', { name: entry.target ?? '' });
      case 'playerLoss':
        return t('logPlayerLoss', { name: entry.target ?? '' });
      case 'life':
        return t('logLife');
      case 'system':
        return t(entry.text ?? 'logSystem', { n: game.round });
      default:
        return '';
    }
  };

  return (
    <div className="game-shell">
      <div className="game-topbar">
        <button
          type="button"
          className="icon-btn back-btn"
          onClick={onHome}
          aria-label={t('backHome')}
        >
          <IconArrowLeft size={20} />
        </button>
        <div className="game-title">
          <span className="eyebrow">{t('freeBadge')}</span>
          <h1>{t('gameTitle')}</h1>
        </div>
        <div className="topbar-pills">
          <span className="pill">
            <IconTarget size={15} />
            <b>{game.wins}</b>/{game.goal}
          </span>
          <span className="pill hide-small">
            <IconDice size={15} />
            {t('rollLabel')} {game.round}
          </span>
        </div>
        <GameActions
          lang={lang}
          onLang={onLang}
          sound={sound}
          onSound={onSound}
          onHelp={onHelp}
          onClose={onHome}
        />
      </div>

      <div className="game-body">
        <aside className="side-panel">
          <section className="panel-card player-card">
            <div className="player-head">
              <span className="player-crown">
                <IconDice size={22} />
              </span>
              <div className="player-name">
                <span className="kicker">{t('currentRoll')}</span>
                <h2>{drawing ? t('drawing') : displayMuni?.name ?? '—'}</h2>
                {displayMuni && !drawing && (
                  <span className="player-comarca">
                    {displayMuni.comarca}
                    {displayMuni.capital ? ` · ${t('tooltipCapital')}` : ''}
                  </span>
                )}
              </div>
              <div className="score-badge">
                <strong>{fmtNum(game.score)}</strong>
                <span>{t('score')}</span>
              </div>
            </div>

            <div className="stat-grid">
              <div className="stat">
                <span>{t('conquered')}</span>
                <strong>
                  {game.wins}
                  <small>/{game.goal}</small>
                </strong>
              </div>
              <div className="stat">
                <span>{t('conqueredPopulation')}</span>
                <strong>{fmtPop(game.conqueredPopulation)}</strong>
              </div>
              <div className="stat">
                <span>{t('multiplier')}</span>
                <strong className="accent">{fmtMult(multiplier)}</strong>
              </div>
              <div className="stat">
                <span>{t('streak')}</span>
                <strong>{game.streak > 0 ? `🔥 ${game.streak}` : '—'}</strong>
              </div>
              <div className="stat">
                <span>{t('battles')}</span>
                <strong>{game.battles}</strong>
              </div>
              <div className="stat">
                <span>{t('comarques')}</span>
                <strong>
                  {comarques.comarques}
                  <small>/{comarques.totalComarques}</small>
                </strong>
              </div>
            </div>

            <div className="lives-row">
              <span>{t('lives')}</span>
              <div className="hearts" aria-label={`${game.lives} ${t('lives')}`}>
                {Array.from({ length: game.maxLives }, (_, index) => (
                  <IconHeart
                    key={index}
                    size={16}
                    className={index < game.lives ? 'alive' : 'lost'}
                  />
                ))}
              </div>
              <b>
                {game.lives}/{game.maxLives}
              </b>
            </div>

            <div className="goal-bar">
              <div className="goal-bar-head">
                <span>{t('goalProgress')}</span>
                <strong>
                  {game.wins} / {game.goal}
                </strong>
              </div>
              <div className="bar">
                <span style={{ width: `${progress}%` }} />
              </div>
              <small>
                {fmtPct(progress)} · {game.wins} {t('wins').toLowerCase()} ·{' '}
                {game.losses} {t('losses').toLowerCase()}
              </small>
            </div>
          </section>

          {drawing ? (
            <section className="panel-card draw-card">
              <span className="draw-icon">
                <IconDice size={25} />
              </span>
              <div>
                <h3>{t('drawing')}</h3>
                <p>{displayMuni?.name ?? t('drawHint')}</p>
              </div>
            </section>
          ) : selectedMuni ? (
            <section className="panel-card target-card">
              <div className="target-head">
                <span
                  className="target-swatch"
                  style={{ background: colorOf(selectedMuni.id) }}
                />
                <div>
                  <span className="kicker">{t('target')}</span>
                  <h3>{selectedMuni.name}</h3>
                  <p>
                    {selectedMuni.comarca} · {fmtNum(selectedMuni.population)} hab.
                  </p>
                </div>
              </div>
              {selectedAttackable ? (
                <button
                  type="button"
                  className="btn btn-primary full"
                  onClick={() => attack(selectedMuni.id)}
                >
                  <IconSwords size={18} />
                  {t('attack')}
                </button>
              ) : (
                <p className="target-note">
                  {selectedIsAttacker ? t('tooltipCurrentRoll') : t('adjacentOnly')}
                </p>
              )}
            </section>
          ) : (
            <section className="panel-card hint-card">
              <IconTarget size={20} />
              <p>{t('drawHint')}</p>
              <span>
                {attackable.size} {t('statMunis')}
              </span>
            </section>
          )}

          <section className="panel-card log-card">
            <div className="card-head">
              <h3>{t('logTitle')}</h3>
              <span className="log-count">{game.wins}</span>
            </div>
            {game.log.length === 0 ? (
              <p className="muted small">{t('noLog')}</p>
            ) : (
              <ul className="log-list">
                {[...game.log]
                  .slice(-6)
                  .reverse()
                  .map((entry) => (
                    <li key={entry.id}>
                      <span className={`log-dot ${entry.kind}`} />
                      <span>{logText(entry)}</span>
                    </li>
                  ))}
              </ul>
            )}
          </section>

          <div className="panel-actions">
            <button
              type="button"
              className="btn btn-quiet btn-small"
              onClick={() => setConfirmRestart(true)}
            >
              <IconReset size={16} />
              {t('restart')}
            </button>
            <span className="save-note">{t('saveNote')}</span>
          </div>
        </aside>

        <div className="map-stage">
          <MapView
            munis={data.munis}
            features={data.features}
            colorOf={colorOf}
            attackable={game.phase === 'playing' && !drawing ? attackable : undefined}
            selectedId={drawing ? rollingId : selectedId ?? game.attackerId}
            flash={flash}
            onSelect={selectMunicipi}
            onHover={handleHover}
            focus={focus}
            ariaLabel={t('gameTitle')}
          />

          {drawing && game.phase === 'playing' && (
            <div className="map-banner draw-banner">
              <span className="draw-banner-icon">
                <IconDice size={22} />
              </span>
              <div>
                <span className="eyebrow">{t('freeBadge')}</span>
                <h2>{t('drawing')}</h2>
                <p>{displayMuni?.name ?? '· · ·'}</p>
              </div>
            </div>
          )}

          {!drawing && game.phase === 'playing' && (
            <div className="map-banner attack-banner">
              <span className="pulse-dot" />
              <span>
                {t('attackFrom', {
                  name: attacker?.name ?? t('currentRoll'),
                })}
              </span>
              <b>{attackable.size}</b>
            </div>
          )}

          {!drawing && game.phase === 'playing' && (
            <div className="mobile-hud">
              <span className="hud-item">
                <IconTarget size={14} />
                <b>{game.wins}</b>/{game.goal}
              </span>
              <span
                className="hud-item hud-lives"
                aria-label={`${game.lives} ${t('lives')}`}
              >
                {Array.from({ length: game.maxLives }, (_, index) => (
                  <IconHeart
                    key={index}
                    size={14}
                    className={index < game.lives ? 'alive' : 'lost'}
                  />
                ))}
              </span>
              <span className="hud-item accent">{fmtMult(multiplier)}</span>
              {game.streak > 0 && <span className="hud-item">🔥 {game.streak}</span>}
            </div>
          )}

          {!drawing && game.phase === 'playing' && selectedMuni && !selectedAttackable && (
            <section className="mobile-target-sheet">
              <div className="sheet-head">
                <span
                  className="mini-dot"
                  style={{ background: colorOf(selectedMuni.id) }}
                />
                <div className="sheet-info">
                  <strong>{selectedMuni.name}</strong>
                  <span>
                    {selectedMuni.comarca} · {fmtNum(selectedMuni.population)} hab.
                  </span>
                  <small>
                    {selectedIsAttacker ? t('tooltipCurrentRoll') : t('adjacentOnly')}
                  </small>
                </div>
                <button
                  type="button"
                  className="icon-btn sheet-close"
                  onClick={() => setSelectedId(null)}
                  aria-label={t('close')}
                >
                  <IconClose size={16} />
                </button>
              </div>
            </section>
          )}

          <div className="map-legend">
            <span>
              <i style={{ background: PLAYER_COLOR }} />
              {t('legendRoll')}
            </span>
            <span>
              <i className="legend-attack" />
              {t('legendAttack')}
            </span>
          </div>
        </div>
      </div>

      {hoverMuni && (
        <div
          className="map-tooltip"
          style={{
            left: Math.min(hover!.x + 16, window.innerWidth - 250),
            top: Math.min(hover!.y + 16, window.innerHeight - 168),
          }}
        >
          <div className="tooltip-title">
            <span
              className="mini-dot"
              style={{ background: colorOf(hoverMuni.id) }}
            />
            <strong>{hoverMuni.name}</strong>
          </div>
          <span className="tooltip-comarca">
            {hoverMuni.comarca}
            {hoverMuni.capital ? ` · ${t('tooltipCapital')}` : ''}
          </span>
          <div className="tooltip-row">
            <span>{t('tooltipPopulation')}</span>
            <b>{fmtNum(hoverMuni.population)}</b>
          </div>
          <em
            className={
              attackable.has(hoverMuni.id)
                ? 'hint attackable'
                : hoverMuni.id === game.attackerId
                  ? 'hint current'
                  : 'hint'
            }
          >
            {hoverHint}
          </em>
        </div>
      )}

      <BattleModal open={battleOpen} report={battle} onClose={closeBattle} />
      <ResultModal
        open={resultOpen && (game.phase === 'won' || game.phase === 'lost')}
        won={game.phase === 'won'}
        stats={resultStats}
        onNewGame={restart}
        onHome={() => {
          setResultOpen(false);
          onHome();
        }}
      />

      <Modal
        open={confirmRestart}
        onClose={() => setConfirmRestart(false)}
        className="confirm-modal"
      >
        <h3>{t('restart')}</h3>
        <p>{t('restartConfirm')}</p>
        <div className="confirm-actions">
          <button type="button" className="btn btn-ghost" onClick={() => setConfirmRestart(false)}>
            {t('cancel')}
          </button>
          <button type="button" className="btn btn-primary" onClick={restart}>
            <IconReset size={17} />
            {t('reset')}
          </button>
        </div>
      </Modal>
    </div>
  );
}
