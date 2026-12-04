import type { Lang } from '../types';
import {
  serializeGame,
  type FreeGame,
  type SavedGame,
} from './freeGame';

const SAVE_KEY = 'conquest-cat:save:v1';
const SETTINGS_KEY = 'conquest-cat:settings:v1';

export type Settings = {
  lang: Lang | null;
  sound: boolean;
};

export function readSave(): SavedGame | null {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SavedGame;
    if (!parsed || parsed.v !== 2 || parsed.phase !== 'playing') return null;
    return parsed;
  } catch {
    return null;
  }
}

export function writeSave(game: FreeGame): void {
  try {
    const saved = serializeGame(game);
    if (!saved) clearSave();
    else localStorage.setItem(SAVE_KEY, JSON.stringify(saved));
  } catch {
    /* emmagatzematge ple o bloquejat: no passa res */
  }
}

export function clearSave(): void {
  try {
    localStorage.removeItem(SAVE_KEY);
  } catch {
    /* ignore */
  }
}

export function readSettings(): Settings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return { lang: null, sound: true };
    const parsed = JSON.parse(raw) as Partial<Settings>;
    return {
      lang: parsed.lang === 'ca' || parsed.lang === 'es' ? parsed.lang : null,
      sound: parsed.sound !== false,
    };
  } catch {
    return { lang: null, sound: true };
  }
}

export function writeSettings(settings: Settings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    /* ignore */
  }
}
