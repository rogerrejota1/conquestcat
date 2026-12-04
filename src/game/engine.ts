import type { Municipi } from '../types';
import { RNG } from './rng';

export const PLAYER_ID = 'player';
export const PLAYER_COLOR = '#ff4d6d';
export const MULTIPLIER_CAP = 2.5;

export type Faction = {
  id: string;
  name: string;
  capitalId: string;
  capitalName: string;
  color: string | null;
  isPlayer: boolean;
  /** Un municipi independent: no té bonus d'imperi ni color propi. */
  independent: boolean;
  territories: Set<string>;
  population: number;
};

export type BattleResult = {
  attackerId: string;
  defenderId: string;
  aDice: number[];
  dDice: number[];
  aExtra: boolean;
  dExtra: boolean;
  aSum: number;
  dSum: number;
  aMultiplier: number;
  dMultiplier: number;
  aFinal: number;
  dFinal: number;
  winner: 'attacker' | 'defender';
  comeback: boolean;
};

export type FrontierPair = { from: string; to: string };

export type SimEvent = {
  attackerId: string;
  defenderId: string;
  winnerId: string;
  loserId: string;
  from: string;
  to: string;
  gained: number;
  winnerName: string;
  loserName: string;
  result: BattleResult;
};

export type SimulationPick = {
  attackerId: string;
  defenderId: string;
  from: string;
  to: string;
};

export type ConquestEngineSnapshot = {
  factions: Array<Omit<Faction, 'territories'> & { territories: string[] }>;
  rngState: number;
  colorSeq: number;
};

const round1 = (n: number) => Math.round(n * 10) / 10;

export function populationTier(population: number): number {
  if (population >= 150_000) return 1.4;
  if (population >= 50_000) return 1.3;
  if (population >= 20_000) return 1.2;
  if (population >= 5_000) return 1.1;
  return 1;
}

/** Bonus per nombre de municipis: +0,1 a 3, 7, 12, 18, 25, 33... */
export function conquestBonus(count: number): number {
  let threshold = 3;
  let step = 4;
  let bonus = 0;
  while (count >= threshold) {
    bonus += 0.1;
    threshold += step;
    step += 1;
  }
  return Math.round(bonus * 10) / 10;
}

export function multiplierCap(m: number): number {
  return Math.min(MULTIPLIER_CAP, Math.round(m * 10) / 10);
}

export function empireColor(index: number): string {
  const hue = (index * 137.508 + 18) % 360;
  return `hsl(${hue.toFixed(1)} 72% 58%)`;
}

/** "Imperi de el Catllar" → "Imperi del Catllar", "Imperi de la Seu…", etc. */
export function empireName(municipiName: string): string {
  const name = municipiName.trim();
  if (/^el /i.test(name)) return `Imperi del ${name.slice(3)}`;
  if (/^els /i.test(name)) return `Imperi dels ${name.slice(4)}`;
  if (/^la /i.test(name)) return `Imperi de la ${name.slice(3)}`;
  if (/^les /i.test(name)) return `Imperi de les ${name.slice(4)}`;
  if (/^l['’]/i.test(name)) return `Imperi de l'${name.slice(2)}`;
  if (/^lo /i.test(name)) return `Imperi del ${name.slice(3)}`;
  if (/^los /i.test(name)) return `Imperi dels ${name.slice(4)}`;
  return `Imperi de ${name}`;
}

const hashString = (s: string): number => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
};

/** Color muted per comarca, amb una mica de variació per municipi. */
export function comarcaColor(comarcaCode: string, id = ''): string {
  const n = Number.parseInt(comarcaCode, 10);
  const base = Number.isFinite(n) ? n : hashString(comarcaCode) % 43;
  const hue = (base * 47 + 13) % 360;
  const light = 25 + (hashString(id || comarcaCode) % 10);
  return `hsl(${hue} 27% ${light}%)`;
}

export class ConquestEngine {
  readonly munis: Municipi[];
  readonly byId: Map<string, Municipi>;
  readonly ownerOf = new Map<string, string>();
  readonly factions = new Map<string, Faction>();
  rng: RNG;
  private colorSeq = 0;

  serializeState(): ConquestEngineSnapshot {
    return {
      factions: [...this.factions.values()].map((faction) => ({
        ...faction,
        territories: [...faction.territories],
      })),
      rngState: this.rng.state,
      colorSeq: this.colorSeq,
    };
  }

  reseed(seed = Date.now() ^ Math.floor(Math.random() * 0xffffffff)): void {
    this.rng = new RNG(seed);
  }

  restoreState(snapshot: ConquestEngineSnapshot): void {
    const validIds = new Set(this.munis.map((muni) => muni.id));
    this.factions.clear();
    this.ownerOf.clear();
    for (const saved of snapshot.factions) {
      const territories = new Set(saved.territories.filter((id) => validIds.has(id)));
      if (!territories.size || !territories.has(saved.capitalId)) continue;
      const faction: Faction = { ...saved, territories };
      this.factions.set(faction.id, faction);
      for (const territory of territories) this.ownerOf.set(territory, faction.id);
    }
    this.rng.state = snapshot.rngState >>> 0 || 1;
    this.colorSeq = Math.max(0, snapshot.colorSeq | 0);
  }

  constructor(munis: Municipi[], seed = 1) {
    this.munis = munis;
    this.byId = new Map(munis.map((m) => [m.id, m]));
    this.rng = new RNG(seed);
    for (const muni of munis) this.addIndependent(muni);
  }

  addIndependent(muni: Municipi): Faction {
    const id = `ind:${muni.id}`;
    const faction: Faction = {
      id,
      name: muni.name,
      capitalId: muni.id,
      capitalName: muni.name,
      color: null,
      isPlayer: false,
      independent: true,
      territories: new Set([muni.id]),
      population: muni.population,
    };
    this.factions.set(id, faction);
    this.ownerOf.set(muni.id, id);
    return faction;
  }

  createFaction(opts: {
    id: string;
    capitalId: string;
    color: string | null;
    isPlayer?: boolean;
    independent?: boolean;
    name?: string;
  }): Faction {
    const muni = this.byId.get(opts.capitalId);
    if (!muni) throw new Error(`Municipi desconegut: ${opts.capitalId}`);
    const current = this.ownerOf.get(opts.capitalId);
    if (current?.startsWith('ind:')) this.factions.delete(current);
    const faction: Faction = {
      id: opts.id,
      name: opts.name ?? (opts.independent ? muni.name : empireName(muni.name)),
      capitalId: muni.id,
      capitalName: muni.name,
      color: opts.color,
      isPlayer: opts.isPlayer ?? false,
      independent: opts.independent ?? false,
      territories: new Set([muni.id]),
      population: muni.population,
    };
    this.factions.set(faction.id, faction);
    this.ownerOf.set(muni.id, faction.id);
    return faction;
  }

  faction(id: string | undefined): Faction | undefined {
    return id ? this.factions.get(id) : undefined;
  }

  factionOf(muniId: string): Faction | undefined {
    return this.factions.get(this.ownerOf.get(muniId) ?? '');
  }

  populationOf(factionId: string): number {
    return this.factions.get(factionId)?.population ?? 0;
  }

  multiplierOf(factionId: string): number {
    const faction = this.factions.get(factionId);
    if (!faction) return 1;
    const base = populationTier(faction.population);
    const bonus = faction.independent ? 0 : conquestBonus(faction.territories.size);
    return multiplierCap(base + bonus);
  }

  /** Municipis enemics que fan frontera amb el territori de la facció. */
  targetIds(factionId: string): Set<string> {
    const faction = this.factions.get(factionId);
    const out = new Set<string>();
    if (!faction) return out;
    for (const territory of faction.territories) {
      const muni = this.byId.get(territory);
      if (!muni) continue;
      for (const neighbor of muni.neighbors) {
        if (this.ownerOf.get(neighbor) !== factionId) out.add(neighbor);
      }
    }
    return out;
  }

  frontier(factionId: string): FrontierPair[] {
    const faction = this.factions.get(factionId);
    const out: FrontierPair[] = [];
    if (!faction) return out;
    for (const territory of faction.territories) {
      const muni = this.byId.get(territory);
      if (!muni) continue;
      for (const neighbor of muni.neighbors) {
        if (this.ownerOf.get(neighbor) !== factionId) out.push({ from: territory, to: neighbor });
      }
    }
    return out;
  }

  nextColor(): string {
    return empireColor(this.colorSeq++);
  }

  /** El guanyador absorbeix TOT l'imperi del perdedor. */
  absorb(winnerId: string, loserId: string): boolean {
    const winner = this.factions.get(winnerId);
    const loser = this.factions.get(loserId);
    if (!winner || !loser || winner === loser) return false;

    for (const territory of loser.territories) {
      this.ownerOf.set(territory, winnerId);
      winner.territories.add(territory);
    }
    winner.population += loser.population;
    this.factions.delete(loserId);

    if (winner.independent && winner.territories.size > 1) {
      winner.independent = false;
      winner.name = empireName(winner.capitalName);
    }
    if (!winner.color) winner.color = this.nextColor();
    return true;
  }

  /** Transfiere un único municipio tras la batalla y mantiene vivo al resto del bando perdedor. */
  conquerTerritory(winnerId: string, loserId: string, territoryId: string): boolean {
    const winner = this.factions.get(winnerId);
    const loser = this.factions.get(loserId);
    const municipality = this.byId.get(territoryId);
    if (!winner || !loser || winner === loser || !municipality || !loser.territories.has(territoryId)) return false;

    loser.territories.delete(territoryId);
    loser.population = Math.max(0, loser.population - municipality.population);
    winner.territories.add(territoryId);
    winner.population += municipality.population;
    this.ownerOf.set(territoryId, winnerId);

    if (loser.territories.size === 0) {
      this.factions.delete(loserId);
    } else if (loser.capitalId === territoryId) {
      const newCapitalId = [...loser.territories].sort((a, b) =>
        (this.byId.get(b)?.population ?? 0) - (this.byId.get(a)?.population ?? 0)
      )[0];
      const newCapital = this.byId.get(newCapitalId);
      if (newCapital) {
        loser.capitalId = newCapitalId;
        loser.capitalName = newCapital.name;
        if (!loser.independent) loser.name = empireName(newCapital.name);
      }
    }

    if (winner.independent && winner.territories.size > 1) {
      winner.independent = false;
      winner.name = empireName(winner.capitalName);
    }
    if (!winner.color) winner.color = this.nextColor();
    return true;
  }

  battle(attackerId: string, defenderId: string): BattleResult {
    const attacker = this.factions.get(attackerId);
    const defender = this.factions.get(defenderId);
    if (!attacker || !defender) throw new Error('Batalla amb una facció inexistent');

    const aMultiplier = this.multiplierOf(attackerId);
    const dMultiplier = this.multiplierOf(defenderId);
    const aExtra = attacker.population * 30 <= defender.population;
    const dExtra = defender.population * 30 <= attacker.population;

    const roll = (extra: boolean) => {
      const dice: number[] = [];
      for (let i = 0; i < (extra ? 4 : 3); i++) dice.push(this.rng.int(6) + 1);
      return dice;
    };
    const top3 = (dice: number[]) =>
      [...dice]
        .sort((a, b) => b - a)
        .slice(0, 3)
        .reduce((sum, die) => sum + die, 0);

    const aDice = roll(aExtra);
    const dDice = roll(dExtra);
    let aSum = top3(aDice);
    let dSum = top3(dDice);
    let aFinal = round1(aSum * aMultiplier);
    let dFinal = round1(dSum * dMultiplier);

    while (aFinal === dFinal) {
      const aTie = this.rng.int(6) + 1;
      const dTie = this.rng.int(6) + 1;
      aDice.push(aTie);
      dDice.push(dTie);
      aSum += aTie;
      dSum += dTie;
      aFinal = round1(aSum * aMultiplier);
      dFinal = round1(dSum * dMultiplier);
    }

    const winner: 'attacker' | 'defender' = aFinal > dFinal ? 'attacker' : 'defender';

    const aFirst2 = aDice.slice(0, 2).reduce((a, b) => a + b, 0);
    const dFirst2 = dDice.slice(0, 2).reduce((a, b) => a + b, 0);
    const comeback =
      winner === 'attacker' ? dFirst2 > aFirst2 : aFirst2 > dFirst2;

    return {
      attackerId,
      defenderId,
      aDice,
      dDice,
      aExtra,
      dExtra,
      aSum,
      dSum,
      aMultiplier,
      dMultiplier,
      aFinal,
      dFinal,
      winner,
      comeback,
    };
  }

  /** Tria atacant i objectiu sense resoldre la batalla, per poder-la animar per fases. */
  pickSimulationBattle(): SimulationPick | null {
    if (this.factions.size <= 1) return null;
    const ids = [...this.factions.keys()];

    let chosen: { faction: Faction; pair: FrontierPair } | null = null;
    for (let attempt = 0; attempt < 14 && !chosen; attempt++) {
      // Torneig: afavoreix els imperis grans per accelerar la consolidació.
      let faction = this.factions.get(this.rng.pick(ids));
      for (let i = 0; i < 2; i++) {
        const candidate = this.factions.get(this.rng.pick(ids));
        if (candidate && faction && candidate.territories.size > faction.territories.size) {
          faction = candidate;
        }
      }
      if (!faction || faction.territories.size === 0) continue;
      const pairs = this.frontier(faction.id);
      if (pairs.length === 0) continue;
      chosen = { faction, pair: this.rng.pick(pairs) };
    }
    if (!chosen) return null;

    const attackerId = chosen.faction.id;
    const defenderId = this.ownerOf.get(chosen.pair.to);
    if (!defenderId || defenderId === attackerId) return null;
    if (!this.factions.get(defenderId)) return null;

    return {
      attackerId,
      defenderId,
      from: chosen.pair.from,
      to: chosen.pair.to,
    };
  }

  /** Un torn de simulació: tria un imperi, ataca un veí i el guanyador ho absorbeix tot. */
  simulationTick(): SimEvent | null {
    const pick = this.pickSimulationBattle();
    if (!pick) return null;
    return this.resolveSimulationBattle(pick);
  }

  /** Resol una jugada ja triada i absorbeix l'imperi perdedor. */
  resolveSimulationBattle(pick: SimulationPick): SimEvent | null {
    const { attackerId, defenderId, from, to } = pick;
    const defender = this.factions.get(defenderId);
    if (!defender) return null;

    const result = this.battle(attackerId, defenderId);
    const winnerId = result.winner === 'attacker' ? attackerId : defenderId;
    const loserId = result.winner === 'attacker' ? defenderId : attackerId;
    const winnerBefore = this.factions.get(winnerId);
    const loserBefore = this.factions.get(loserId);
    if (!winnerBefore || !loserBefore) return null;

    const gained = loserBefore.territories.size;
    const loserName = loserBefore.name;
    this.absorb(winnerId, loserId);
    const winner = this.factions.get(winnerId);

    return {
      attackerId,
      defenderId,
      winnerId,
      loserId,
      from,
      to,
      gained,
      winnerName: winner?.name ?? winnerBefore.name,
      loserName,
      result,
    };
  }
}
