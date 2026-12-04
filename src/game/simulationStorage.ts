import type { ConquestEngineSnapshot } from './engine';

const SIM_SAVE_KEY = 'conquest-cat:simulation:v1';
const SIM_GAMES_KEY = 'conquest-cat:simulation-games:v1';

export type SimulationSave = {
  v: 1;
  engine: ConquestEngineSnapshot;
  battles: number;
  log: Array<{ id: number; text: string; color: string }>;
  conquestCounts: Array<[string, number]>;
  conqueredNames: Array<[string, string[]]>;
};

export type SavedSimulation = {
  id: string;
  name: string;
  updatedAt: number;
  save: SimulationSave;
};

function isSimulationSave(value: unknown): value is SimulationSave {
  const parsed = value as SimulationSave | null;
  return Boolean(parsed && parsed.v === 1 && parsed.engine && Array.isArray(parsed.engine.factions));
}

export function parseSimulationBackup(value: unknown): SavedSimulation | null {
  const parsed = value as { format?: unknown; version?: unknown; game?: unknown } | null;
  const game = parsed?.format === 'conquestcat-simulation' && parsed.version === 1
    ? parsed.game as SavedSimulation | undefined
    : value as SavedSimulation | undefined;
  if (!game || typeof game.id !== 'string' || typeof game.name !== 'string' || !isSimulationSave(game.save)) return null;
  return { ...game, updatedAt: Number.isFinite(game.updatedAt) ? game.updatedAt : Date.now() };
}

export function readSimulationGames(): SavedSimulation[] {
  try {
    const raw = localStorage.getItem(SIM_GAMES_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as SavedSimulation[];
      if (Array.isArray(parsed)) return parsed.filter((game) => game && typeof game.id === 'string' && isSimulationSave(game.save));
    }
    const legacy = JSON.parse(localStorage.getItem(SIM_SAVE_KEY) ?? 'null') as SimulationSave | null;
    return isSimulationSave(legacy)
      ? [{ id: 'legacy-simulation', name: 'Partida 1', updatedAt: Date.now(), save: legacy }]
      : [];
  } catch {
    return [];
  }
}

export function writeSimulationGame(game: SavedSimulation): SavedSimulation[] {
  const games = readSimulationGames();
  const next = [game, ...games.filter((entry) => entry.id !== game.id)];
  try {
    localStorage.setItem(SIM_GAMES_KEY, JSON.stringify(next));
    // Keep the legacy slot in sync for backwards compatibility with older builds.
    localStorage.setItem(SIM_SAVE_KEY, JSON.stringify(game.save));
  } catch {
    // Storage can be disabled or full; the in-memory simulation keeps working.
  }
  return next;
}

export function readSimulationGame(id: string): SavedSimulation | null {
  return readSimulationGames().find((game) => game.id === id) ?? null;
}

export function deleteSimulationGame(id: string): SavedSimulation[] {
  const next = readSimulationGames().filter((game) => game.id !== id);
  try {
    localStorage.setItem(SIM_GAMES_KEY, JSON.stringify(next));
    if (next.length > 0) localStorage.setItem(SIM_SAVE_KEY, JSON.stringify(next[0].save));
    else localStorage.removeItem(SIM_SAVE_KEY);
  } catch {
    // Keep the in-memory archive usable if storage is unavailable.
  }
  return next;
}

export function readSimulationSave(): SimulationSave | null {
  try {
    const parsed = JSON.parse(localStorage.getItem(SIM_SAVE_KEY) ?? 'null') as SimulationSave | null;
    return isSimulationSave(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export function writeSimulationSave(save: SimulationSave): void {
  try {
    localStorage.setItem(SIM_SAVE_KEY, JSON.stringify(save));
  } catch {
    // Storage can be disabled or full; the in-memory simulation keeps working.
  }
}

export function clearSimulationSave(): void {
  try {
    localStorage.removeItem(SIM_SAVE_KEY);
  } catch {
    // Ignore unavailable storage.
  }
}
