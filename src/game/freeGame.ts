import type { Difficulty, Municipi } from '../types';
import {
  ConquestEngine,
  PLAYER_COLOR,
  type BattleResult,
  type Faction,
} from './engine';

export type GamePhase = 'playing' | 'won' | 'lost';

export type LogKind =
  | 'playerWin'
  | 'playerLoss'
  | 'life'
  | 'system';

export type LogEntry = {
  id: number;
  kind: LogKind;
  actor?: string;
  target?: string;
  gained?: number;
  color?: string | null;
  text?: string;
};

export type ScoreParts = {
  base: number;
  battle: number;
  streak: number;
  upset: number;
  comeback: number;
};

export type SideSnapshot = {
  name: string;
  color: string | null;
  population: number;
  multiplier: number;
  territories: number;
  independent: boolean;
};

export type BattleReport = {
  targetId: string;
  targetName: string;
  comarca: string;
  won: boolean;
  absorbed: number;
  tookEmpire: boolean;
  result: BattleResult;
  attacker: SideSnapshot;
  defender: SideSnapshot;
  scoreParts: ScoreParts;
  scoreGain: number;
  livesAfter: number;
  streakAfter: number;
};

export type FreeGame = {
  engine: ConquestEngine;
  phase: GamePhase;
  difficulty: Difficulty;
  /** Municipi que ataca en aquesta tirada. */
  attackerId: string | null;
  /** Número de sorteig (1, 2, 3...). */
  round: number;
  lives: number;
  maxLives: number;
  goal: number;
  score: number;
  streak: number;
  bestStreak: number;
  battles: number;
  wins: number;
  losses: number;
  /** Municipis conquerits en tirades anteriors. */
  conqueredIds: string[];
  conqueredPopulation: number;
  startedAt: number;
  log: LogEntry[];
  logSeq: number;
  lastReport: BattleReport | null;
  seed: number;
};

export const DIFFICULTY: Record<
  Difficulty,
  { goal: number; lives: number }
> = {
  easy: { goal: 25, lives: 4 },
  normal: { goal: 50, lives: 3 },
  hard: { goal: 100, lives: 2 },
};

export const MAX_LIVES = 8;

const conqueredSet = (game: FreeGame) => new Set(game.conqueredIds);

export function targetIds(game: FreeGame): Set<string> {
  const attacker = game.attackerId
    ? game.engine.byId.get(game.attackerId)
    : undefined;
  const out = new Set<string>();
  if (!attacker) return out;
  const conquered = conqueredSet(game);
  for (const id of attacker.neighbors) {
    if (!conquered.has(id)) out.add(id);
  }
  return out;
}

function drawCandidates(game: FreeGame): Municipi[] {
  const conquered = conqueredSet(game);
  return game.engine.munis.filter((muni) => {
    if (muni.id === game.attackerId) return false;
    return muni.neighbors.some((id) => !conquered.has(id));
  });
}

/** Tria un municipi atacant a l'atzar per a la propera tirada. */
export function beginNextRound(game: FreeGame): FreeGame {
  if (game.phase !== 'playing') return game;
  const candidates = drawCandidates(game);
  if (candidates.length === 0) {
    return { ...game, phase: 'won', attackerId: null };
  }
  const attacker = game.engine.rng.pick(candidates);
  return {
    ...game,
    attackerId: attacker.id,
    round: game.round + 1,
    lastReport: null,
  };
}

export function createFreeGame(
  munis: Municipi[],
  difficulty: Difficulty,
  seed: number
): FreeGame {
  const config = DIFFICULTY[difficulty];
  const base: FreeGame = {
    engine: new ConquestEngine(munis, seed),
    phase: 'playing',
    difficulty,
    attackerId: null,
    round: 0,
    lives: config.lives,
    maxLives: MAX_LIVES,
    goal: config.goal,
    score: 0,
    streak: 0,
    bestStreak: 0,
    battles: 0,
    wins: 0,
    losses: 0,
    conqueredIds: [],
    conqueredPopulation: 0,
    startedAt: Date.now(),
    log: [],
    logSeq: 0,
    lastReport: null,
    seed,
  };
  return beginNextRound(base);
}

function snapshot(
  engine: ConquestEngine,
  muni: Municipi,
  faction: Faction,
  color: string | null
): SideSnapshot {
  return {
    name: muni.name,
    color,
    population: muni.population,
    multiplier: engine.multiplierOf(faction.id),
    territories: 1,
    independent: true,
  };
}

export function playerAttack(
  game: FreeGame,
  targetId: string
): { game: FreeGame; report: BattleReport } | null {
  if (game.phase !== 'playing' || !game.attackerId) return null;
  if (game.attackerId === targetId) return null;
  if (game.conqueredIds.includes(targetId)) return null;
  if (!targetIds(game).has(targetId)) return null;

  const attackerMuni = game.engine.byId.get(game.attackerId);
  const target = game.engine.byId.get(targetId);
  const attackerFaction = game.engine.factions.get(`ind:${game.attackerId}`);
  const defenderFaction = game.engine.factions.get(`ind:${targetId}`);
  if (!attackerMuni || !target || !attackerFaction || !defenderFaction) return null;

  const attacker = snapshot(
    game.engine,
    attackerMuni,
    attackerFaction,
    PLAYER_COLOR
  );
  const defender = snapshot(game.engine, target, defenderFaction, null);
  const result = game.engine.battle(attackerFaction.id, defenderFaction.id);
  const won = result.winner === 'attacker';

  let next: FreeGame = { ...game };
  let scoreParts: ScoreParts = {
    base: 0,
    battle: 0,
    streak: 0,
    upset: 0,
    comeback: 0,
  };
  let scoreGain = 0;
  let absorbed = 0;
  let lives = game.lives;
  let streak = game.streak;
  const log = [...game.log];
  let logSeq = game.logSeq;

  if (won) {
    absorbed = 1;
    streak = game.streak + 1;
    const wins = game.wins + 1;
    const conqueredIds = game.conqueredIds.includes(targetId)
      ? game.conqueredIds
      : [...game.conqueredIds, targetId];
    const conqueredPopulation = game.conqueredIds.includes(targetId)
      ? game.conqueredPopulation
      : game.conqueredPopulation + target.population;

    scoreParts = {
      base: 100,
      battle: Math.round(result.aFinal * 10),
      streak: streak >= 2 ? 25 * (streak - 1) : 0,
      upset: attacker.multiplier < defender.multiplier ? 100 : 0,
      comeback: result.comeback ? 50 : 0,
    };
    scoreGain =
      scoreParts.base +
      scoreParts.battle +
      scoreParts.streak +
      scoreParts.upset +
      scoreParts.comeback;

    log.push({
      id: ++logSeq,
      kind: 'playerWin',
      target: target.name,
      gained: 1,
    });

    if (streak % 10 === 0 && lives < game.maxLives) {
      lives += 1;
      log.push({ id: ++logSeq, kind: 'life' });
    }

    next = {
      ...game,
      phase: wins >= game.goal ? 'won' : 'playing',
      score: game.score + scoreGain,
      streak,
      bestStreak: Math.max(game.bestStreak, streak),
      battles: game.battles + 1,
      wins,
      lives,
      conqueredIds,
      conqueredPopulation,
    };
  } else {
    lives = game.lives - 1;
    streak = 0;
    log.push({
      id: ++logSeq,
      kind: 'playerLoss',
      target: defender.name,
    });
    next = {
      ...game,
      phase: lives <= 0 ? 'lost' : 'playing',
      lives,
      streak,
      battles: game.battles + 1,
      losses: game.losses + 1,
    };
  }

  next.log = log.slice(-30);
  next.logSeq = logSeq;

  const report: BattleReport = {
    targetId,
    targetName: target.name,
    comarca: target.comarca,
    won,
    absorbed,
    tookEmpire: false,
    result,
    attacker,
    defender,
    scoreParts,
    scoreGain,
    livesAfter: lives,
    streakAfter: streak,
  };
  next.lastReport = report;

  return { game: next, report };
}

export function conqueredStats(game: FreeGame): {
  comarques: number;
  totalComarques: number;
} {
  const total = new Set(game.engine.munis.map((muni) => muni.comarca));
  const done = new Set<string>();
  for (const id of game.conqueredIds) {
    const muni = game.engine.byId.get(id);
    if (muni) done.add(muni.comarca);
  }
  return { comarques: done.size, totalComarques: total.size };
}

export type SavedGame = {
  v: 2;
  seed: number;
  rngState: number;
  difficulty: Difficulty;
  phase: 'playing';
  attackerId: string;
  round: number;
  lives: number;
  maxLives: number;
  goal: number;
  score: number;
  streak: number;
  bestStreak: number;
  battles: number;
  wins: number;
  losses: number;
  conqueredIds: string[];
  conqueredPopulation: number;
  startedAt: number;
  log: LogEntry[];
  logSeq: number;
};

export function serializeGame(game: FreeGame): SavedGame | null {
  if (game.phase !== 'playing' || !game.attackerId) return null;
  return {
    v: 2,
    seed: game.seed,
    rngState: game.engine.rng.state,
    difficulty: game.difficulty,
    phase: 'playing',
    attackerId: game.attackerId,
    round: game.round,
    lives: game.lives,
    maxLives: game.maxLives,
    goal: game.goal,
    score: game.score,
    streak: game.streak,
    bestStreak: game.bestStreak,
    battles: game.battles,
    wins: game.wins,
    losses: game.losses,
    conqueredIds: game.conqueredIds,
    conqueredPopulation: game.conqueredPopulation,
    startedAt: game.startedAt,
    log: game.log,
    logSeq: game.logSeq,
  };
}

export function deserializeGame(
  munis: Municipi[],
  saved: SavedGame
): FreeGame | null {
  if (saved.v !== 2) return null;
  if (!saved.attackerId || !munis.some((m) => m.id === saved.attackerId)) {
    return null;
  }
  const engine = new ConquestEngine(munis, saved.seed);
  engine.rng.state = saved.rngState >>> 0;

  return {
    engine,
    phase: saved.phase,
    difficulty: saved.difficulty,
    attackerId: saved.attackerId,
    round: saved.round,
    lives: saved.lives,
    maxLives: saved.maxLives,
    goal: saved.goal,
    score: saved.score,
    streak: saved.streak,
    bestStreak: saved.bestStreak,
    battles: saved.battles,
    wins: saved.wins,
    losses: saved.losses,
    conqueredIds: saved.conqueredIds,
    conqueredPopulation: saved.conqueredPopulation,
    startedAt: saved.startedAt,
    log: saved.log,
    logSeq: saved.logSeq,
    lastReport: null,
    seed: saved.seed,
  };
}
