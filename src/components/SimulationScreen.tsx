import {
  useCallback,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
} from 'react';
import { useI18n } from '../i18n';
import type { CatalunyaData } from '../data';
import type { Lang } from '../types';
import {
  comarcaColor,
  ConquestEngine,
  PLAYER_COLOR,
  type Faction,
  type SimulationPick,
} from '../game/engine';
import { randomSeed } from '../game/rng';
import { deleteSimulationGame, parseSimulationBackup, readSimulationGames, readSimulationGame, writeSimulationGame, type SavedSimulation, type SimulationSave } from '../game/simulationStorage';
import { playSound } from '../sound';
import {
  IconArrowLeft,
  IconClose,
  IconCrown,
  IconDice,
  IconDownload,
  IconPlay,
  IconReset,
  IconSparkles,
  IconTarget,
  IconTrash,
  IconTrophy,
} from './Icons';
import { LanguageToggle } from './LanguageToggle';
import { MapView } from './MapView';
import {
  SimBattleHud,
  type SimBattleView,
  type SimPhase,
} from './SimBattleHud';
import { Modal } from './Modal';

const GOLD = '#ffd166';

type SimLog = {
  id: number;
  text: string;
  color: string;
};

type MergeFx = {
  centerId: string;
  fromId: string;
  loserIds: Set<string>;
  mergeIds: Set<string>;
  loserColor: string;
  color: string;
  nonce: number;
  glowing?: boolean;
};

type SimulationScreenProps = {
  data: CatalunyaData;
  onHome: () => void;
  onHelp: () => void;
  lang: Lang;
  onLang: (lang: Lang) => void;
  sound: boolean;
  onSound: () => void;
};

export function SimulationScreen({
  data,
  onHome,
  onHelp,
  lang,
  onLang,
}: SimulationScreenProps) {
  const { t, fmtNum, fmtPop } = useI18n();
  const [savedGames, setSavedGames] = useState<SavedSimulation[]>(() => readSimulationGames());

  const [archiveMessage, setArchiveMessage] = useState('');
  const importInputRef = useRef<HTMLInputElement | null>(null);
  const [selectedSaveId, setSelectedSaveId] = useState<string | null>(null);
  const [sessionStarted, setSessionStarted] = useState(false);
  const [introAction, setIntroAction] = useState<'new' | 'continue' | null>(null);
  const [battleHookVisible, setBattleHookVisible] = useState(false);
  const [engine, setEngine] = useState(
    () => new ConquestEngine(data.munis, randomSeed())
  );
  const [running, setRunning] = useState(false);
  const [battles, setBattles] = useState(0);
  const [displayTurnNumber, setDisplayTurnNumber] = useState(1);
  const [displayTurnBattle, setDisplayTurnBattle] = useState(1);
  const [turnIntroVisible, setTurnIntroVisible] = useState(false);
  const [log, setLog] = useState<SimLog[]>([]);
  const [winner, setWinner] = useState<Faction | null>(null);
  const [hover, setHover] = useState<{ id: string; x: number; y: number } | null>(null);
  const [recordingMode, setRecordingMode] = useState(false);
  const [doubleConquest, setDoubleConquest] = useState<{
    status: 'flipping' | 'win' | 'lose';
    winnerName: string;
    extraName?: string;
  } | null>(null);
  const doubleConquestTurnRef = useRef<{ turn: number; battleIdx: number }>({ turn: -1, battleIdx: 0 });
  const [coats, setCoats] = useState<Record<string, string>>({});
  const coatsRef = useRef<Record<string, string>>({});
  const [coatColors, setCoatColors] = useState<Record<string, [string, string]>>({});

  useEffect(() => {
    fetch('/data/coats.json')
      .then((res) => (res.ok ? res.json() : {}))
      .then((map: Record<string, string>) => {
        coatsRef.current = map;
        setCoats(map);
      })
      .catch(() => {});
    fetch('/data/coatColors.json')
      .then((res) => (res.ok ? res.json() : {}))
      .then((map: Record<string, [string, string]>) => setCoatColors(map))
      .catch(() => {});
  }, []);
  const [focus, setFocus] = useState<{ id: string; otherId?: string; nonce: number } | null>(null);
  const [flash, setFlash] = useState<Set<string>>(new Set());
  const [version, force] = useReducer((value: number) => value + 1, 0);
  const [phase, setPhase] = useState<SimPhase>('idle');
  const [cycle, setCycle] = useState<{ id: string; name: string } | null>(null);
  const [battle, setBattle] = useState<SimBattleView | null>(null);
  const [revealed, setRevealed] = useState(0);
  const [rollingTick, setRollingTick] = useState(0);
  const [rollingComplete, setRollingComplete] = useState(false);
  const [settlingLastDie, setSettlingLastDie] = useState(false);
  const [resultReady, setResultReady] = useState(false);
  const [tieBreakVisible, setTieBreakVisible] = useState(false);
  const [merge, setMerge] = useState<MergeFx | null>(null);
  const [mergeHudHidden, setMergeHudHidden] = useState(false);
  const [attackerId, setAttackerId] = useState<string | null>(null);
  const [targetId, setTargetId] = useState<string | null>(null);
  const [targetIds, setTargetIds] = useState<Set<string>>(new Set());
  const [fitRequest, setFitRequest] = useState(0);
  const [turnSummaryOpen, setTurnSummaryOpen] = useState(false);
  const [episodeOutroOpen, setEpisodeOutroOpen] = useState(false);
  const conquestCountsRef = useRef(new Map<string, number>());
  const conqueredByRef = useRef(new Map<string, Set<string>>());
  const conqueredNamesRef = useRef(new Map<string, Set<string>>());
  const battlesRef = useRef(0);
  const logRef = useRef<SimLog[]>([]);
  const activeSaveIdRef = useRef<string | null>(null);
  const [conquestVersion, setConquestVersion] = useState(0);

  const logSeq = useRef(0);
  const flashTimeout = useRef<number | null>(null);
  const nonceRef = useRef(0);
  const runTokenRef = useRef(0);
  const timersRef = useRef(new Map<number, () => void>());

  const engineRef = useRef(engine);
  const runningRef = useRef(running);
  const phaseRef = useRef(phase);
  const speedRef = useRef(1);
  const tRef = useRef(t);
  const dataRef = useRef(data);

  engineRef.current = engine;
  runningRef.current = running;
  phaseRef.current = phase;
  tRef.current = t;
  dataRef.current = data;


  const downloadSimulationGame = useCallback((game: SavedSimulation) => {
    const backup = { format: 'conquestcat-simulation', version: 1, exportedAt: new Date().toISOString(), game };
    const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const safeName = game.name.normalize('NFKD').replace(/[^a-zA-Z0-9_-]+/g, '-').replace(/^-|-$/g, '') || 'partida';
    link.href = url;
    link.download = `conquesta-catalunya-${safeName}.json`;
    document.body.append(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }, []);

  const saveSnapshot = useCallback((activeEngine: ConquestEngine) => {
    const snapshot: SimulationSave = {
      v: 1,
      engine: activeEngine.serializeState(),
      battles: battlesRef.current,
      log: logRef.current,
      conquestCounts: [...conquestCountsRef.current.entries()],
      conqueredNames: [...conqueredNamesRef.current.entries()].map(([id, names]) => [id, [...names]]),
    };
    let id = activeSaveIdRef.current;
    if (!id) {
      id = `simulation-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      activeSaveIdRef.current = id;
    }
    const previous = readSimulationGame(id);
    const savedGame: SavedSimulation = {
      id,
      name: previous?.name ?? `Partida ${readSimulationGames().length + 1}`,
      updatedAt: Date.now(),
      save: snapshot,
    };
    const nextGames = writeSimulationGame(savedGame);
    setSavedGames(nextGames);
    return savedGame;
  }, []);

  const importSimulationFile = async (file: File) => {
    try {
      const imported = parseSimulationBackup(JSON.parse(await file.text()));
      if (!imported) throw new Error('Invalid simulation backup');
      const games = readSimulationGames();
      if (games.some((game) => game.id === imported.id)) {
        imported.id = `simulation-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      }
      // Nombre incremental si ya existe una partida con mismo nombre
      if (games.some((game) => game.name === imported.name)) {
        let nextName = imported.name;
        let counter = 1;
        while (games.some((game) => game.name === nextName)) {
          nextName = `${imported.name}.${counter}`;
          counter += 1;
        }
        imported.name = nextName;
      }
const next = writeSimulationGame({ ...imported, updatedAt: Date.now() });
      setSavedGames(next);
      setArchiveMessage(t('simImportSuccess'));
    } catch {
      setArchiveMessage(t('simImportError'));
    }
  };

  const sleep = useCallback(
    (ms: number) =>
      new Promise<void>((resolve) => {
        const id = window.setTimeout(() => {
          timersRef.current.delete(id);
          resolve();
        }, ms);
        timersRef.current.set(id, resolve);
      }),
    []
  );

  const cancelLoop = useCallback(() => {
    runTokenRef.current += 1;
    const pending = timersRef.current;
    timersRef.current = new Map();
    for (const [id, resolve] of pending) {
      window.clearTimeout(id);
      resolve();
    }
  }, []);

  const startLoop = useCallback(() => {
    if (runningRef.current) return;
    setTurnIntroVisible(false);
    runningRef.current = true;
    setRunning(true);
    setFitRequest((current) => current + 1);
    setFocus(null);
    setTurnSummaryOpen(false);
    setEpisodeOutroOpen(false);
    cancelLoop();
    const token = runTokenRef.current;

    const run = async () => {
      while (token === runTokenRef.current) {
        const eng = engineRef.current;
        if (eng.factions.size <= 1) {
          const last = [...eng.factions.values()][0] ?? null;
          setWinner(last);
          setRunning(false);
          runningRef.current = false;
          setPhase('done');
          phaseRef.current = 'done';
          setMerge(null);
          setCycle(null);
          return;
        }
        if (!runningRef.current) {
          setPhase('paused');
          setCycle(null);
          return;
        }

        const pick = eng.pickSimulationBattle();
        if (!pick) {
          const last = [...eng.factions.values()][0] ?? null;
          setWinner(last);
          setRunning(false);
          runningRef.current = false;
          setPhase('done');
          phaseRef.current = 'done';
          return;
        }

        const nextBattleNumber = battlesRef.current + 1;
        const nextTurnBattle = ((nextBattleNumber - 1) % 3) + 1;
        const nextTurnNumber = Math.floor((nextBattleNumber - 1) / 3) + 1;
        setDisplayTurnBattle(nextTurnBattle);
        setDisplayTurnNumber(nextTurnNumber);
        setTurnIntroVisible(true);
        for (const f of eng.factions.values()) {
          if (!f.independent && f.territories.size > 1 && coatsRef.current[f.capitalId]) {
            new Image().src = coatsRef.current[f.capitalId];
          }
        }
        if (nextTurnBattle === 1) {
          await sleep(1250 / speedRef.current);
          if (token !== runTokenRef.current) return;
          setTurnIntroVisible(false);
        } else {
          window.setTimeout(() => {
            if (token === runTokenRef.current) setTurnIntroVisible(false);
          }, 1250 / speedRef.current);
        }

        setBattle(null);
        setMergeHudHidden(false);
        setRevealed(0);
        setTieBreakVisible(false);
        setMerge(null);
        setFlash(new Set());
        setTargetIds(new Set());
        setTargetId(null);
        setAttackerId(null);
        setPhase('select');
        phaseRef.current = 'select';
        setFitRequest((current) => current + 1);
        setFocus(null);

        const munis = dataRef.current.munis;
        const selectableAttackers = [...eng.factions.values()].flatMap((faction) =>
          [...faction.territories].map((id) => dataRef.current.byId.get(id)).filter((muni): muni is NonNullable<typeof muni> => Boolean(muni))
        );
        const attackerCandidates = selectableAttackers.length ? selectableAttackers : munis;
        const drawSteps = Math.min(24, Math.max(12, munis.length));
        const attackerDrawList = Array.from({ length: drawSteps }, () =>
          attackerCandidates[Math.floor(Math.random() * attackerCandidates.length)]
        );
        for (const m of attackerDrawList) {
          const f = eng.factionOf(m.id);
          const url = coatsRef.current[f && !f.independent ? f.capitalId : m.id];
          if (url) new Image().src = url;
        }
        if (coatsRef.current[pick.attackerId]) new Image().src = coatsRef.current[pick.attackerId];
        setRollingComplete(false);
        setResultReady(false);
        for (let i = 0; i < attackerDrawList.length; i++) {
          if (token !== runTokenRef.current) return;
          const random = attackerDrawList[i];
          const randomFaction = eng.factionOf(random.id);
          setCycle({ id: random.id, name: randomFaction && !randomFaction.independent ? randomFaction.name : random.name });
          setAttackerId(random.id);
          playSound('drawTick');
          const progress = drawSteps > 1 ? i / (drawSteps - 1) : 1;
          await sleep((58 + progress ** 2 * 160) / speedRef.current);
        }
        if (token !== runTokenRef.current) return;

        const attackerMuni = dataRef.current.byId.get(pick.from);
        setCycle({ id: pick.from, name: attackerMuni?.name ?? '' });
        setAttackerId(pick.from);
        setFocus({ id: pick.from, nonce: ++nonceRef.current });
        playSound('select');
        await sleep(200 / speedRef.current);
        if (token !== runTokenRef.current) return;

        const frontier = eng.frontier(pick.attackerId).map((pair) => pair.to);
        const candidates = [...new Set(frontier)];
        const allTargetTerritories = new Set<string>();
        for (const cid of candidates) {
          const cf = eng.factionOf(cid);
          if (cf) {
            for (const tid of cf.territories) allTargetTerritories.add(tid);
          } else {
            allTargetTerritories.add(cid);
          }
        }
        setPhase('target');
        phaseRef.current = 'target';
        setTargetIds(allTargetTerritories);
        if (candidates.length > 1) {
          const defenderDrawList = Array.from({ length: 12 }, () =>
            candidates[Math.floor(Math.random() * candidates.length)] ?? pick.to
          );
          for (const rid of defenderDrawList) {
            const rf = eng.factionOf(rid);
            const url = coatsRef.current[rf && !rf.independent ? rf.capitalId : rid];
            if (url) new Image().src = url;
          }
          if (coatsRef.current[pick.to]) new Image().src = coatsRef.current[pick.to];
          for (let i = 0; i < defenderDrawList.length; i++) {
            if (token !== runTokenRef.current) return;
            const randomId = defenderDrawList[i];
            const randomMuni = dataRef.current.byId.get(randomId);
            const randomFaction = eng.factionOf(randomId);
            setCycle({ id: randomId, name: (randomFaction && !randomFaction.independent ? randomFaction.name : randomMuni?.name) ?? '' });
            setTargetId(randomId);
            playSound('drawTick');
            const progress = i / 11;
            await sleep((80 + progress ** 2 * 210) / speedRef.current);
          }
        }
        if (token !== runTokenRef.current) return;

        const targetMuni = dataRef.current.byId.get(pick.to);
        setCycle({ id: pick.to, name: targetMuni?.name ?? '' });
        setTargetId(pick.to);
        setFocus({ id: pick.to, otherId: pick.from, nonce: ++nonceRef.current });
        playSound('select');
          await sleep(450 / speedRef.current);
        if (token !== runTokenRef.current) return;

        const attackerFaction = eng.factions.get(pick.attackerId);
        const defenderFaction = eng.factions.get(pick.defenderId);
        if (!attackerFaction || !defenderFaction) return;

        const preBattleRanking = [...eng.factions.values()].sort(
          (a, b) => b.territories.size - a.territories.size || b.population - a.population
        );
        const topThreeIds = new Set(preBattleRanking.slice(0, 3).map((faction) => faction.id));
        const largestEmpireSize = preBattleRanking[0]?.territories.size ?? 0;
        const decisive =
          topThreeIds.has(attackerFaction.id) &&
          topThreeIds.has(defenderFaction.id) &&
          attackerFaction.territories.size >= Math.max(5, Math.ceil(largestEmpireSize * 0.45)) &&
          defenderFaction.territories.size >= Math.max(5, Math.ceil(largestEmpireSize * 0.45));

        const result = eng.battle(pick.attackerId, pick.defenderId);
        const attackerCapital = dataRef.current.byId.get(
          attackerFaction.capitalId
        );
        const defenderCapital = dataRef.current.byId.get(
          defenderFaction.capitalId
        );
        const attackerColor =
          attackerFaction.color ??
          comarcaColor(
            attackerCapital?.comarcaCode ?? '0',
            attackerFaction.capitalId
          );
        const defenderColor =
          defenderFaction.color ??
          comarcaColor(
            defenderCapital?.comarcaCode ?? '0',
            defenderFaction.capitalId
          );
        const winnerFaction =
          result.winner === 'attacker' ? attackerFaction : defenderFaction;
        const loserFaction =
          result.winner === 'attacker' ? defenderFaction : attackerFaction;

        const view: SimBattleView = {
          attacker: {
            name: attackerFaction.name,
            color: attackerColor,
            munis: attackerFaction.territories.size,
            population: attackerFaction.population,
            coatUrl: coatsRef.current[attackerFaction.capitalId],
          },
          defender: {
            name: defenderFaction.name,
            color: defenderColor,
            munis: defenderFaction.territories.size,
            population: defenderFaction.population,
            coatUrl: coatsRef.current[defenderFaction.capitalId],
          },
          aDice: result.aDice,
          dDice: result.dDice,
          aSum: result.aSum,
          dSum: result.dSum,
          aMultiplier: result.aMultiplier,
          dMultiplier: result.dMultiplier,
          attackerDiceCount: 3 + Number(result.aExtra),
          defenderDiceCount: 3 + Number(result.dExtra),
          attackerExtra: result.aExtra,
          defenderExtra: result.dExtra,
          aFinal: result.aFinal,
          dFinal: result.dFinal,
          winnerName: winnerFaction.name,
          loserName: loserFaction.name,
          gained: loserFaction.territories.size,
          won: result.winner === 'attacker',
          toName: targetMuni?.name ?? '',
          comarca: targetMuni?.comarca ?? '',
          decisive,
        };
        setBattle(view);
        setPhase('roll');
        phaseRef.current = 'roll';

        const baseDiceA = 3 + Number(result.aExtra);
        const baseDiceD = 3 + Number(result.dExtra);
        const initialOrder: Array<'a' | 'd'> = Array.from(
          { length: Math.max(baseDiceA, baseDiceD) },
          () => 'a' as const
        );
        const tieBreakOrder: Array<'a' | 'd'>[] = [];
        const tieRounds = Math.max(result.aDice.length - baseDiceA, result.dDice.length - baseDiceD);
        for (let i = 0; i < tieRounds; i++) {
          tieBreakOrder.push(['a']);
        }

        const isBigBattle =
          attackerFaction.territories.size >= 5 ||
          defenderFaction.territories.size >= 5 ||
          result.aDice.length > baseDiceA;
        const diceRollStart = rollingTick;
        let rollIndex = 0;
        const animateDice = async (diceOrder: Array<'a' | 'd'>) => {
          for (let i = 0; i < diceOrder.length; i++) {
            if (token !== runTokenRef.current) return false;
            setRevealed(rollIndex + 1);
            const isPhaseFinalDie = i === diceOrder.length - 1;
            const tickCount = isPhaseFinalDie ? (isBigBattle ? 14 : 11) : (isBigBattle ? 9 : 7);
            for (let tick = 0; tick < tickCount; tick++) {
              if (token !== runTokenRef.current) return false;
              if (tick % 2 === 0 || tick === tickCount - 1) playSound('dice');
              setRollingTick(diceRollStart + tick + rollIndex * tickCount);
              const progress = (tick + 1) / tickCount;
              const tickDuration = isPhaseFinalDie
                ? ((isBigBattle ? 44 : 30) + progress ** 2 * (isBigBattle ? 190 : 135)) / speedRef.current
                : (isBigBattle ? 120 : 100) / speedRef.current;
              await sleep(tickDuration);
            }
            if (isPhaseFinalDie) {
              setSettlingLastDie(true);
              playSound('select');
              await sleep(380);
              setSettlingLastDie(false);
            }
            playSound('diceStop');
            if (isPhaseFinalDie) playSound('drawTick');
            rollIndex++;
            if (!isPhaseFinalDie) await sleep(180 / speedRef.current);
          }
          return true;
        };

        if (!(await animateDice(initialOrder))) return;
        setRollingComplete(true);
        if (result.aFinal === result.dFinal) {
          await sleep(900 / speedRef.current);
          if (token !== runTokenRef.current) return;
          setRollingComplete(false);
          setTieBreakVisible(true);
          for (let round = 0; round < tieBreakOrder.length; round++) {
            if (!(await animateDice(tieBreakOrder[round]))) return;
            if (round < tieBreakOrder.length - 1 && result.aDice[baseDiceA + round] === result.dDice[baseDiceD + round]) {
              setRollingComplete(true);
              await sleep(620 / speedRef.current);
              if (token !== runTokenRef.current) return;
              setRollingComplete(false);
            }
          }
        }
        setRollingComplete(true);
        setResultReady(true);

        const winnerId =
          result.winner === 'attacker'
            ? pick.attackerId
            : pick.defenderId;
        const loserId =
          result.winner === 'attacker'
            ? pick.defenderId
            : pick.attackerId;
        const winnerBefore = eng.factions.get(winnerId);
        const loserBefore = eng.factions.get(loserId);
        if (!winnerBefore || !loserBefore) return;

        const absorbedId = result.winner === 'attacker' ? pick.to : pick.from;
        const loserIds = new Set([absorbedId]);
        const mergeIds = new Set([...winnerBefore.territories, absorbedId]);
        const mergeStartedAt = performance.now();
        const winnerCapital = dataRef.current.byId.get(winnerBefore.capitalId);
        const winnerColorBefore = winnerBefore.color ?? comarcaColor(winnerCapital?.comarcaCode ?? '0', winnerBefore.capitalId);
        const loserCapital = dataRef.current.byId.get(loserBefore.capitalId);
        const loserColor = loserBefore.color ?? comarcaColor(loserCapital?.comarcaCode ?? '0', loserBefore.capitalId);
        const resultWinnerName = winnerBefore.name;
        const resultLoserName = loserBefore.name;
        const gained = 1;
        setBattle((current) => current ? { ...current, winnerName: resultWinnerName, loserName: resultLoserName, gained } : current);
        const mergeCenterId = result.winner === 'attacker' ? pick.from : pick.to;
        setMerge({
          centerId: mergeCenterId,
          fromId: absorbedId,
          loserIds,
          mergeIds,
          loserColor,
          color: winnerColorBefore,
          nonce: ++nonceRef.current,
          glowing: true,
        });
        setPhase('merge');
        phaseRef.current = 'merge';
        const winnerName = resultWinnerName;
        const loserName = resultLoserName;
        if (!winnerBefore.color) winnerBefore.color = winnerColorBefore;
        if (winnerBefore.independent) winnerBefore.independent = false;
        if (!loserBefore.color) loserBefore.color = loserColor;
        const winnerConquests = conqueredNamesRef.current.get(winnerId) ?? new Set<string>();
        const conqueredName = dataRef.current.byId.get(absorbedId)?.name;
        if (conqueredName) winnerConquests.add(conqueredName);
        conqueredNamesRef.current.set(winnerId, winnerConquests);
        const winnerCapitalId = winnerBefore.capitalId;
        const capitalConquests = conqueredNamesRef.current.get(`ind:${winnerCapitalId}`) ?? new Set<string>();
        if (conqueredName) capitalConquests.add(conqueredName);
        conqueredNamesRef.current.set(`ind:${winnerCapitalId}`, capitalConquests);
        const invasionOrder = [...loserIds].sort((a, b) => {
          const aMuni = dataRef.current.byId.get(a);
          const bMuni = dataRef.current.byId.get(b);
          const aNeighbors = aMuni?.neighbors.filter((id) => !loserIds.has(id)).length ?? 0;
          const bNeighbors = bMuni?.neighbors.filter((id) => !loserIds.has(id)).length ?? 0;
          return bNeighbors - aNeighbors;
        });
        const invasionStepMs = Math.max(12, 42 / speedRef.current);
        for (const muniId of invasionOrder) {
          if (token !== runTokenRef.current) return;
          eng.ownerOf.set(muniId, winnerId);
          force();
          await sleep(invasionStepMs);
        }
        if (token !== runTokenRef.current) return;
        eng.absorb(winnerId, loserId);
        const winnerAfter = eng.factions.get(winnerId);
        const winnerColor =
          winnerAfter?.color ??
          comarcaColor(
            dataRef.current.byId.get(winnerAfter?.capitalId ?? '')?.comarcaCode ??
              '0',
            winnerAfter?.capitalId ?? ''
          );
        const absorbedWinnerName = winnerAfter?.name ?? winnerBefore.name;
        const mergedIds = new Set(winnerAfter?.territories ?? []);
        conquestCountsRef.current.set(winnerCapitalId, (conquestCountsRef.current.get(winnerCapitalId) ?? 0) + loserIds.size);
        setConquestVersion((value) => value + 1);
        setMerge((current) => current ? { ...current, mergeIds: mergedIds } : current);
        playSound('merge');

        logSeq.current += 1;
        const text =
          result.winner === 'attacker'
            ? tRef.current('simEventWin', {
                winner: absorbedWinnerName,
                loser: loserName,
                n: gained,
              }).replace(/\s*\(\+\d+\)$/, '')
            : tRef.current('simEventDefend', {
                winner: absorbedWinnerName,
                loser: loserName,
              });
        const nextLog = [{ id: logSeq.current, text, color: winnerColor }, ...logRef.current].slice(0, 6);
        logRef.current = nextLog;
        setLog(nextLog);
        battlesRef.current += 1;
        setBattles(battlesRef.current);
        force();
        const savedAfterBattle = saveSnapshot(eng);

        await sleep(Math.max(0, 2000 - (performance.now() - mergeStartedAt)));
        setMergeHudHidden(true);
        if (token !== runTokenRef.current) return;
        setMerge(null);
        setAttackerId(null);
        setTargetId(null);
        setFlash(new Set());
        if (flashTimeout.current) window.clearTimeout(flashTimeout.current);
        setCycle(null);

        const currentTurn = Math.floor((battlesRef.current - 1) / 3);
        const turnBattleIdx = (battlesRef.current - 1) % 3;
        if (doubleConquestTurnRef.current.turn !== currentTurn) {
          doubleConquestTurnRef.current = {
            turn: currentTurn,
            battleIdx: Math.floor(Math.random() * 3),
          };
        }
        const shouldTriggerDouble =
          (turnBattleIdx === doubleConquestTurnRef.current.battleIdx ||
            (turnBattleIdx === 2 && doubleConquestTurnRef.current.battleIdx >= 0)) &&
          eng.frontier(winnerId).length > 0;
        if (shouldTriggerDouble) {
          doubleConquestTurnRef.current.battleIdx = -1;
          setDoubleConquest({ status: 'flipping', winnerName: absorbedWinnerName });
          playSound('dice');
          await sleep(360 / speedRef.current);
          if (token !== runTokenRef.current) return;
          playSound('drawTick');
          await sleep(360 / speedRef.current);
          if (token !== runTokenRef.current) return;
          playSound('dice');
          await sleep(360 / speedRef.current);
          if (token !== runTokenRef.current) return;
          playSound('drawTick');
          await sleep(360 / speedRef.current);
          if (token !== runTokenRef.current) return;
          playSound('dice');
          await sleep(360 / speedRef.current);
          if (token !== runTokenRef.current) return;

          const coinWin = Math.random() < 0.5;
          const extraFrontier = eng.frontier(winnerId);
          if (coinWin && extraFrontier.length > 0) {
            const extraPick = extraFrontier[Math.floor(Math.random() * extraFrontier.length)];
            const extraFaction = eng.factionOf(extraPick.to);
            const extraName = extraFaction?.name ?? dataRef.current.byId.get(extraPick.to)?.name ?? '';
            playSound('select');
            setDoubleConquest({ status: 'win', winnerName: absorbedWinnerName, extraName });
            await sleep(1600 / speedRef.current);
            if (token !== runTokenRef.current) return;
            setDoubleConquest(null);

            const extraCandidates = [...new Set(extraFrontier.map((p) => p.to))];
            setAttackerId(extraPick.from);
            setPhase('target');
            phaseRef.current = 'target';
            setTargetIds(new Set(extraCandidates));
            setFocus({ id: extraPick.from, nonce: ++nonceRef.current });
            if (extraCandidates.length > 1) {
              for (let i = 0; i < 6; i++) {
                if (token !== runTokenRef.current) return;
                const rid = extraCandidates[Math.floor(Math.random() * extraCandidates.length)] ?? extraPick.to;
                const rf = eng.factionOf(rid);
                setCycle({ id: rid, name: rf?.name ?? dataRef.current.byId.get(rid)?.name ?? '' });
                setTargetId(rid);
                playSound('drawTick');
                await sleep((40 + (i / 5) * 90) / speedRef.current);
              }
            }
            if (token !== runTokenRef.current) return;
            setCycle({ id: extraPick.to, name: extraName });
            setTargetId(extraPick.to);
            setFocus({ id: extraPick.to, otherId: extraPick.from, nonce: ++nonceRef.current });
            setDoubleConquest({ status: 'win', winnerName: absorbedWinnerName, extraName });
            playSound('select');
            await sleep(220 / speedRef.current);
            if (token !== runTokenRef.current) return;

            if (extraFaction) {
              const extraLoserIds = new Set(extraFaction.territories);
              const extraColor = extraFaction.color ?? '#3b82f6';
              const extraMergedIds = new Set([...(eng.factions.get(winnerId)?.territories ?? []), ...extraLoserIds]);
              setPhase('merge');
              phaseRef.current = 'merge';
              setMerge({
                centerId: extraPick.from,
                fromId: extraPick.to,
                loserIds: extraLoserIds,
                mergeIds: extraMergedIds,
                loserColor: extraColor,
                color: winnerColor,
                nonce: ++nonceRef.current,
                glowing: true,
              });
              eng.absorb(winnerId, extraFaction.id);
              playSound('merge');
              conquestCountsRef.current.set(
                winnerCapitalId,
                (conquestCountsRef.current.get(winnerCapitalId) ?? 0) + extraLoserIds.size
              );
              setConquestVersion((v) => v + 1);
              logSeq.current += 1;
              const extraText = lang === 'es'
                ? `🪙 ¡Conquista doble! ${absorbedWinnerName} conquista ${extraName}`
                : `🪙 Conquesta doble! ${absorbedWinnerName} conquereix ${extraName}`;
              const nextExtraLog = [{ id: logSeq.current, text: extraText, color: winnerColor }, ...logRef.current].slice(0, 6);
              logRef.current = nextExtraLog;
              setLog(nextExtraLog);
              force();
              saveSnapshot(eng);
              setDoubleConquest({ status: 'win', winnerName: absorbedWinnerName, extraName });
              await sleep(2800 / speedRef.current);
              if (token !== runTokenRef.current) return;
              setDoubleConquest(null);
              setMerge(null);
              setAttackerId(null);
              setTargetId(null);
              setTargetIds(new Set());
              setCycle(null);
            }
          } else {
            playSound('diceStop');
            setDoubleConquest({ status: 'lose', winnerName: absorbedWinnerName });
            await sleep(1600 / speedRef.current);
            if (token !== runTokenRef.current) return;
            setDoubleConquest(null);
          }
        }
        setFitRequest((current) => current + 1);
        if (battlesRef.current % 3 === 0) {
          setTurnSummaryOpen(true);
          setEpisodeOutroOpen(true);
          runningRef.current = false;
          setRunning(false);
          setPhase('paused');
          phaseRef.current = 'paused';
          return;
        }
      }
    };

    void run();
  }, [cancelLoop]);

  useEffect(() => {
    return () => cancelLoop();
  }, [cancelLoop]);

  useEffect(() => {
    if (!introAction) return;
    if (introAction === 'continue' && selectedSaveId) {
      const saved = readSimulationGame(selectedSaveId);
      if (saved) {
        const tempEngine = new ConquestEngine(dataRef.current.munis, 1);
        tempEngine.restoreState(saved.save.engine);
        for (const f of tempEngine.factions.values()) {
          if (!f.independent && f.territories.size > 1 && coatsRef.current[f.capitalId]) {
            new Image().src = coatsRef.current[f.capitalId];
          }
        }
      }
    }
    const timer = window.setTimeout(() => {
      if (introAction === 'continue' && selectedSaveId) {
        const saved = readSimulationGame(selectedSaveId);
        if (saved) {
          activeSaveIdRef.current = saved.id;
          engineRef.current.restoreState(saved.save.engine);
          engineRef.current.reseed();
          battlesRef.current = saved.save.battles;
          setBattles(saved.save.battles);
          logRef.current = saved.save.log;
          setLog(saved.save.log);
          conquestCountsRef.current = new Map(saved.save.conquestCounts);
          conqueredNamesRef.current = new Map(
            saved.save.conqueredNames.map(([id, names]) => [id, new Set(names)])
          );
          setConquestVersion((v) => v + 1);
          force();
        }
      } else if (introAction === 'new') {
        activeSaveIdRef.current = null;
        const fresh = new ConquestEngine(dataRef.current.munis, Date.now());
        engineRef.current = fresh;
        battlesRef.current = 0;
        setBattles(0);
        logRef.current = [];
        setLog([]);
        conquestCountsRef.current = new Map();
        conqueredNamesRef.current = new Map();
        setConquestVersion((v) => v + 1);
        force();
      }
      setIntroAction(null);
      setSessionStarted(true);
      setBattleHookVisible(true);
      window.setTimeout(() => {
        setBattleHookVisible(false);
        startLoop();
      }, 2000);
    }, 100);
    return () => window.clearTimeout(timer);
  }, [force, introAction, selectedSaveId, startLoop]);

  const toggleRunning = () => {
    if (!runningRef.current) {
      setTurnSummaryOpen(false);
      startLoop();
    }
  };

  const hoverMuni = hover ? data.byId.get(hover.id) : null;
  const hoverFaction = hover ? engine.factionOf(hover.id) : undefined;
  const hoverOwner = hoverFaction?.independent
    ? t('independent')
    : hoverFaction?.name ?? t('independent');
  const ranking = [...engine.factions.values()]
    .filter((f) => !f.independent)
    .sort((a, b) => b.territories.size - a.territories.size);
  const activeEmpires = ranking.length;
  const independentCount = [...engine.factions.values()].filter((f) => f.independent).length;

  const colorOf = useCallback(
    (id: string) => {
      const faction = engine.factionOf(id);
      const targetIdForCoat = faction && !faction.independent ? faction.capitalId : id;
      if (coatColors[targetIdForCoat]) {
        return `url(#empire-pat-${targetIdForCoat})`;
      }
      if (faction && !faction.independent && faction.color) {
        return faction.color;
      }
      const muni = data.byId.get(id);
      return muni ? comarcaColor(muni.comarcaCode, muni.id) : '#253049';
    },
    [battles, coatColors, data.byId, engine]
  );

  const isConquestWave = useCallback(
    (id: string) => Boolean(merge && merge.mergeIds.has(id)),
    [merge]
  );

  const sameFaction = useCallback(
    (a: string, b: string) => engine.factionOf(a)?.id === engine.factionOf(b)?.id,
    [engine, battles]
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

  const topMunicipalities = ranking
    .filter((faction) => faction.territories.size > 1)
    .slice(0, 5)
    .map((faction) => ({
      id: faction.id,
      factionName: faction.name,
      conquests: faction.territories.size - 1,
      population: faction.population,
      color: faction.color ?? colorOf(faction.capitalId),
      coatUrl: coats[faction.capitalId],
    }));

  const maxTerritories = ranking[0]?.territories.size ?? 1;
  const leader = ranking[0];
  const selectedId =
    phase === 'select' || phase === 'target'
      ? cycle?.id ?? null
      : targetId;
  const introSavedBattles = introAction === 'continue' && selectedSaveId
    ? savedGames.find((game) => game.id === selectedSaveId)?.save.battles ?? 0
    : 0;
  const introTurnNumber = Math.floor(introSavedBattles / 3) + 1;

  if (!sessionStarted) {
    if (introAction) {
      return (
        <div className="game-shell sim-shell sim-start-shell sim-intro-shell">
          <div className="game-topbar">
            <button type="button" className="icon-btn back-btn" onClick={onHome} aria-label={t('backHome')}>
              <IconArrowLeft size={20} />
            </button>
            <div className="game-title"><span className="eyebrow">{t('simBadge')}</span><h1>{t('simTitle')}</h1></div>
          </div>
          <main className="sim-start-screen sim-intro-screen">
            <section className="sim-intro-card">
              <div className="sim-intro-scene" aria-hidden="true">
                <div className="sim-intro-map-mark"><span /><span /><span /><span /><span /></div>
                <span className="sim-intro-number" aria-label="Conquesta Catalunya">
                  <span className="sim-intro-conquesta">CONQUESTA</span>
                  <span className="sim-intro-catalunya">
                    <span><span className="senyera-yellow">C</span><span className="senyera-red">A</span></span>
                    <span><span className="senyera-yellow">T</span><span className="senyera-red">A</span></span>
                    <span><span className="senyera-yellow">L</span><span className="senyera-red">U</span></span>
                    <span><span className="senyera-yellow">N</span><span className="senyera-red">Y</span><span className="senyera-yellow">A</span></span>
                  </span>
                </span>
                <span className="sim-intro-scanline" />
              </div>
              <span className="sim-intro-title-turn">EPISODI {fmtNum(introTurnNumber)}</span>
              <h2>{t('simIntroHook')}</h2>
              <p className="sim-tiktok-cta">{lang === 'es' ? '¡Comenta tu pueblo! 👇' : 'Comenta el teu poble! 👇'}</p>
              <div className="sim-intro-progress" aria-hidden="true">
                <i><b /></i>
              </div>
            </section>
          </main>
        </div>
      );
    }
    return (
      <div className="game-shell sim-shell sim-start-shell">
        <div className="game-topbar">
          <button type="button" className="icon-btn back-btn" onClick={onHome} aria-label={t('backHome')}>
            <IconArrowLeft size={20} />
          </button>
          <div className="game-title"><span className="eyebrow">{t('simBadge')}</span><h1>{t('simTitle')}</h1></div>
        </div>
        <main className="sim-start-screen">
          <div className="sim-start-ambient" aria-hidden="true"><i /><i /><i /></div>
          <section className="sim-start-card">
            <span className="sim-start-mark"><IconDice size={28} /></span>
            <span className="sim-start-overline">{t('simArchiveLabel')}</span>
            <span className="eyebrow">{t('simBadge')}</span>
            <h2>{savedGames.length ? t('simContinueTitle') : t('simNewTitle')}</h2>
            <p>{savedGames.length ? t('simChooseSaved') : t('simNewPrompt')}</p>
            {savedGames.length > 0 && (
              <div className="sim-save-list">
                {savedGames.map((game, index) => (
                  <div className="sim-save-row" key={game.id}>
                    <span className="sim-save-index">{String(index + 1).padStart(2, '0')}</span>
                    <div className="sim-save-info">
                      <strong>{game.name}</strong>
                      <span>{t('simSavedProgress', { n: fmtNum(game.save.battles) })}</span>
                    </div>
                    <div className="sim-save-actions">
                      <button type="button" className="sim-save-export" aria-label={`${t('simExportSave')}: ${game.name}`} title={t('simExportSave')} onClick={() => downloadSimulationGame(game)}>
                        <IconDownload size={17} />
                      </button>
                      <button type="button" className="btn btn-primary sim-save-continue" aria-label={`${t('simContinue')}: ${game.name}`} onClick={() => { setSelectedSaveId(game.id); setIntroAction('continue'); }}>
                        <IconPlay size={16} /><span>{t('simContinue')}</span>
                      </button>
                      <button type="button" className="sim-save-delete" aria-label={t('simDeleteSave')} title={t('simDeleteSave')} onClick={() => {
                        setSavedGames(deleteSimulationGame(game.id));
                        setSelectedSaveId((current) => current === game.id ? null : current);
                      }}>
                        <IconTrash size={17} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
            <div className="sim-start-actions">
              <button type="button" className="btn btn-primary sim-new-game-cta" onClick={() => setIntroAction('new')}><IconReset size={17} />{t('simNewGame')}</button>
              <button type="button" className="btn sim-import-cta" onClick={() => importInputRef.current?.click()}><IconDownload size={17} />{t('simImportSave')}</button>
              <input ref={importInputRef} className="sim-import-input" type="file" accept=".json,application/json" onChange={(event) => {
                const file = event.currentTarget.files?.[0];
                if (file) void importSimulationFile(file);
                event.currentTarget.value = '';
              }} />
            </div>
            {archiveMessage && <p className="sim-archive-message" role="status">{archiveMessage}</p>}
            <p className="sim-archive-note">{t('simAutoExportNote')}</p>
          </section>
        </main>
      </div>
    );
  }

  return (
      <div className={`game-shell sim-shell${turnSummaryOpen ? ' turn-summary-open' : ''}${winner ? ' campaign-complete' : ''}`}>
      <div className="game-topbar">
        <button
          type="button"
          className="icon-btn back-btn"
          onClick={onHome}
          aria-label={t('backHome')}
        >
          <IconArrowLeft size={20} />
        </button>
        <div className="mobile-sim-stats">
          <div>
            <b>{fmtNum(activeEmpires)}</b>
            <span>{t('simActiveEmpires')}</span>
          </div>
          <div>
            <b>{fmtNum(independentCount)}</b>
            <span>{t('simIndependents')}</span>
          </div>
          <div>
            <b>{fmtNum(battles)}</b>
            <span>{t('simBattles')}</span>
          </div>
        </div>
        <div className="game-actions">
          <LanguageToggle lang={lang} onChange={onLang} compact />
          <button
            type="button"
            className="icon-btn"
            onClick={onHelp}
            aria-label={t('help')}
            title={t('help')}
          >
            <IconSparkles size={18} />
          </button>
        </div>
      </div>

      <div className="game-body">
        <aside className="side-panel sim-panel">
          <section className="panel-card sim-hero-card">
            <span className="kicker">{t('simBadge')}</span>
            <p>{t('simSubtitle')}</p>
            <div className="sim-live-row">
              <span className={`live-dot${running && !winner ? ' on' : ''}`} />
              {winner ? t('simWinnerTitle') : running ? t('simRunning') : t('simPaused')}
            </div>
          </section>

          <section className="panel-card ranking-card">
            <div className="card-head">
              <h3>{t('simRanking')}</h3>
              <span className="log-count">{fmtNum(activeEmpires)}</span>
            </div>
            {ranking.length === 0 ? (
              <p className="muted small">{t('simEmpty')}</p>
            ) : (
              <ol className="ranking-list">
                {ranking.map((faction, index) => {
                  const color =
                    faction.color ??
                    colorOf(faction.capitalId);
                  return (
                    <li key={faction.id}>
                      <span className={`rank-index${index === 0 ? ' first' : ''}`}>
                        {index + 1}
                      </span>
                      <span className="rank-dot" style={{ background: color }} />
                      <div className="rank-info">
                        <strong>{faction.name}</strong>
                        <span>
                          {fmtNum(faction.territories.size)} {t('simMunis')} ·{' '}
                          {fmtPop(faction.population)}
                        </span>
                        <div className="rank-bar">
                          <span
                            style={{
                              width: `${Math.max(
                                3,
                                (faction.territories.size / maxTerritories) * 100
                              )}%`,
                              background: color,
                            }}
                          />
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ol>
            )}
          </section>

          <section className="panel-card sim-stats-card">
            <div className="sim-stat">
              <span>{t('simBattles')}</span>
              <strong>{fmtNum(battles)}</strong>
            </div>
            <div className="sim-stat">
              <span>{t('simActiveEmpires')}</span>
              <strong>{fmtNum(activeEmpires)}</strong>
            </div>
            <div className="sim-stat">
              <span>{t('simIndependents')}</span>
              <strong>{fmtNum(independentCount)}</strong>
            </div>
            <div className="sim-stat">
              <span>{leader ? t('simLeader') : t('simStart')}</span>
              <strong className="leader-name">
                {leader ? leader.name : '—'}
              </strong>
            </div>
          </section>

          {(phase === 'select' || phase === 'target') && displayTurnBattle === 1 && log.length > 0 && (
            <section className="panel-card sim-recap-card">
              <div className="card-head">
                <h3>{t('simLastThreeBattles')}</h3>
              </div>
              <ul className="sim-recap-list">
                {log.slice(0, 3).map((entry) => (
                  <li key={entry.id}>
                    <span className="log-dot" style={{ background: entry.color }} />
                    <span>{entry.text.replace(/\s*\(\+\d+\)$/, '')}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {log.length > 0 && (
            <section className="panel-card log-card sim-log-card">
              <div className="card-head">
                <h3>{t('simLastEvents')}</h3>
              </div>
              <ul className="log-list">
                {log.map((entry) => (
                  <li key={entry.id}>
                    <span className="log-dot" style={{ background: entry.color }} />
                    <span>{entry.text.replace(/\s*\(\+\d+\)$/, '')}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <div className="panel-actions">
            <span className="save-note">{t('simHint')}</span>
          </div>
        </aside>

        <div className="map-stage">
          <MapView
            munis={data.munis}
            features={data.features}
            backgroundFill="transparent"
            colorOf={colorOf}
            isConquestWave={isConquestWave}
            sameFaction={sameFaction}
            attackable={phase === 'target' ? targetIds : undefined}
            dimUnavailable={phase === 'target' || phase === 'roll' || phase === 'merge'}
            selectedId={selectedId}
            attackerId={attackerId}
            flash={flash}
            merge={merge}
            onSelect={(id) => setFocus({ id, nonce: Date.now() })}
            onHover={handleHover}
            focus={focus}
            empirePatterns={Object.entries(coatColors).map(([id, pair]) => ({
              id,
              color: pair[0],
              secondaryColor: pair[1],
            }))}
            empireCoats={ranking
              .filter((f) => f.territories.size > 1 && Boolean(coats[f.capitalId]))
              .map((f) => ({
                id: f.id,
                coatUrl: coats[f.capitalId],
                territoryIds: [...f.territories],
              }))}
            attackerBorderIds={
              (phase === 'select' || phase === 'target' || phase === 'roll') && attackerId
                ? [...(engine.factionOf(attackerId)?.territories ?? [attackerId])]
                : undefined
            }
            defenderBorderIds={
              (phase === 'select' || phase === 'target' || phase === 'roll') && targetId
                ? [...(engine.factionOf(targetId)?.territories ?? [targetId])]
                : undefined
            }
            focusPosition={0.24}
            fitRequest={fitRequest}
            locked
            ariaLabel={t('simTitle')}
          />

          {battleHookVisible && (
            <div className="sim-battle-hook" aria-hidden="true">
              <div className="sim-battle-hook-bar sim-battle-hook-bar-top" />
              <div className="sim-battle-hook-bar sim-battle-hook-bar-bottom" />
              <div className="sim-battle-hook-lines sim-battle-hook-lines-top-right" />
              <div className="sim-battle-hook-lines sim-battle-hook-lines-bottom-left" />
              <div className="sim-battle-hook-content">
                <span className="sim-battle-hook-main">
                  QUIN MUNICIPI GUANYARA AVUI?
                </span>
                <span className="sim-battle-hook-sub">
                  EPISODI {fmtNum(displayTurnNumber)} · BATALLA {fmtNum(displayTurnBattle)}/3
                </span>
              </div>
            </div>
          )}

          {battleHookVisible && (
            <div className="sim-battle-hook" aria-hidden="true">
              <div className="sim-battle-hook-bar sim-battle-hook-bar-left" />
              <div className="sim-battle-hook-bar sim-battle-hook-bar-right" />
              <div className="sim-battle-hook-content">
                <span className="sim-battle-hook-main">
                  {lang === 'es' ? '¿Qué municipio ganará hoy?' : 'Quin municipi guanya avui?'}
                </span>
                <span className="sim-battle-hook-sub">
                  EPISODI {fmtNum(displayTurnNumber)} · BATALLA {fmtNum(displayTurnBattle)}/3
                </span>
              </div>
            </div>
          )}

          {turnIntroVisible && (
            <div className="sim-turn-intro" aria-live="assertive">
              <span>{t('simTurnLabel', { n: fmtNum(displayTurnNumber) }).replace(/\btorn\b/gi, 'Episodi')}</span>
              <strong>{t('simBattleProgress', { n: fmtNum(displayTurnBattle) })}</strong>
              <i><b /></i>
            </div>
          )}

          {!mergeHudHidden && <SimBattleHud
            phase={phase}
            cycleName={cycle?.name ?? null}
            battle={battle}
            revealed={revealed}
            rollingTick={rollingTick}
            rollingComplete={rollingComplete}
            settlingLastDie={settlingLastDie}
            resultReady={resultReady}
            turnNumber={displayTurnNumber}
            turnBattle={displayTurnBattle}
            candidateCount={targetIds.size}
            tieBreakVisible={tieBreakVisible}
            attackerPreview={attackerId ? (() => {
              const m = data.byId.get(attackerId);
              const f = engine.factionOf(attackerId);
              const capId = f?.capitalId ?? attackerId;
              return m ? { name: f && !f.independent ? f.name : m.name, population: f ? f.population : m.population, coatUrl: coats[capId] } : null;
            })() : null}
            defenderPreview={targetId ? (() => {
              const m = data.byId.get(targetId);
              const f = engine.factionOf(targetId);
              const capId = f?.capitalId ?? targetId;
              return m ? { name: f && !f.independent ? f.name : m.name, population: f ? f.population : m.population, coatUrl: coats[capId] } : null;
            })() : null}
          />}

          <div className="map-legend">
            <span>
              <i className="legend-independent" />
              {t('legendIndependent')}
            </span>
            <span>
              <i className="legend-attack" />
              {t('legendRival')}
            </span>
          </div>

          {doubleConquest && !merge && phase !== 'target' && (
            <div className="sim-double-overlay" aria-live="polite">
              <div className={`sim-double-card ${doubleConquest.status}`}>
                <span className="sim-double-eyebrow">
                  {lang === 'es' ? 'EVENTO DE EPISODIO' : "ESDEVENIMENT D'EPISODI"}
                </span>
                <h3>{lang === 'es' ? '¿Conquista doble?' : 'Conquesta doble?'}</h3>
                <div className={`sim-coin-stage ${doubleConquest.status}`}>
                  <div className="sim-coin-3d">
                    <div className="sim-coin-face front">✓</div>
                    <div className="sim-coin-face back">✕</div>
                  </div>
                </div>
                <strong className="sim-double-result">
                  {doubleConquest.status === 'flipping'
                    ? (lang === 'es'
                        ? `¿Conquistará ${doubleConquest.winnerName} otro territorio?`
                        : `Conquerirà ${doubleConquest.winnerName} un altre territori?`)
                    : doubleConquest.status === 'win'
                      ? (lang === 'es' ? '¡CARA! · ¡Conquista doble!' : 'CARA! · Conquesta doble!')
                      : (lang === 'es' ? 'Cruz · Sin conquista extra' : 'Creu · Sense conquesta extra')}
                </strong>
              </div>
            </div>
          )}
          {doubleConquest?.status === 'win' && merge && doubleConquest.extraName && (
            <div className="sim-double-merge-banner" aria-live="polite">
              🪙 {lang === 'es'
                ? `${doubleConquest.extraName} ha sido conquistado por ${doubleConquest.winnerName} por conquista doble`
                : `${doubleConquest.extraName} ha estat conquerit per ${doubleConquest.winnerName} per conquesta doble`}
            </div>
          )}

          {turnSummaryOpen && (
            <>
            {episodeOutroOpen && <div className="sim-episode-backdrop" aria-hidden="true" />}
            <section className={`turn-summary-card${episodeOutroOpen ? ' episode-outro' : ''}`} aria-live="polite">
              <div className="turn-summary-head">
                <div>
                  <span className="eyebrow">{episodeOutroOpen
                    ? t('simEpisodeEnded', { n: fmtNum(Math.floor(battles / 3)) })
                    : t('simBattleProgressHud', { turn: fmtNum(Math.floor((battles - 1) / 3) + 1), n: fmtNum(((battles - 1) % 3) + 1) }).replace(/\btorn\b/gi, 'EPISODI')}</span>
                  <h2>{episodeOutroOpen
                    ? t('simEpisodeContinueTitle')
                    : (lang === 'es' ? 'Municipios con más conquistas' : 'Municipis amb més conquestes')}</h2>
                </div>

              </div>
              {episodeOutroOpen && <p className="sim-episode-follow">{t('simEpisodeFollow')}</p>}
              {episodeOutroOpen && (
                <p className="sim-tiktok-cta">
                  {lang === 'es'
                    ? `¡Comenta tu pueblo para el Episodio ${fmtNum(Math.floor(battles / 3) + 1)}! 👇`
                    : `Comenta el teu poble per l'Episodi ${fmtNum(Math.floor(battles / 3) + 1)}! 👇`}
                </p>
              )}
              {topMunicipalities.length > 0 && <span className="sim-episode-ranking-label">{lang === 'es' ? 'MUNICIPIOS CON MÁS CONQUISTAS' : 'MUNICIPIS AMB MÉS CONQUESTES'}</span>}
              {topMunicipalities.length > 0 ? (
                <ol className="turn-summary-list">
                  {topMunicipalities.map((muni, index) => (
                    <li key={muni.id}>
                      <span className="turn-summary-rank">{index + 1}</span>
                      <span className="turn-summary-dot" style={{ background: muni.color }} />
                      <strong>{muni.factionName} <small className="muted" style={{ fontWeight: 400 }}>(hab. {fmtNum(muni.population)})</small></strong>
                      <span>{muni.conquests}</span>
                    </li>
                  ))}
                </ol>
              ) : (
                <p className="muted small">{lang === 'es' ? 'Aún no hay conquistas.' : 'Encara no hi ha conquestes.'}</p>
              )}
              {episodeOutroOpen && <button type="button" className="turn-summary-next sim-outro-next" onClick={() => { setEpisodeOutroOpen(false); toggleRunning(); }}>
                <IconPlay size={16} /> {t('simContinueCampaign')}
              </button>}
            </section>
            </>
          )}
        </div>
      </div>

      {hoverMuni && (
        <div
          className="map-tooltip"
          style={{
            left: Math.min(hover!.x + 16, window.innerWidth - 250),
            top: Math.min(hover!.y + 16, window.innerHeight - 160),
          }}
        >
          <div className="tooltip-title">
            <span className="mini-dot" style={{ background: colorOf(hoverMuni.id) }} />
            <strong>{hoverMuni.name}</strong>
          </div>
          <span className="tooltip-comarca">{hoverMuni.comarca}</span>
          <div className="tooltip-row">
            <span>{t('tooltipPopulation')}</span>
            <b>{fmtNum(hoverMuni.population)}</b>
          </div>
          <div className="tooltip-row">
            <span>{t('tooltipOwner')}</span>
            <b>{hoverOwner}</b>
          </div>
        </div>
      )}

      <Modal
        open={!!winner}
        onClose={() => setWinner(null)}
        className="result-modal won sim-winner-modal"
        dismissible={false}
        labelledBy="sim-winner-title"
      >
        <div className="result-hero sim-result-hero" style={{ '--winner-color': winner?.color ?? GOLD } as React.CSSProperties}>
          <span className="result-icon">
            <IconTrophy size={38} />
          </span>
          <span className="eyebrow">{t('simBadge')}</span>
          <h2 id="sim-winner-title">{t('simWinnerTitle')}</h2>
          <p>{t('simWinnerDesc', { name: winner?.name ?? '', n: fmtNum(battles) })}</p>
          <div className="sim-champion-banner"><span />{winner?.name ?? ''}<span /></div>
        </div>
        <div className="result-stats">
          <div>
            <IconCrown size={18} />
            <strong>{fmtNum(winner?.territories.size ?? 947)}</strong>
            <span>{t('territories')}</span>
          </div>
          <div>
            <IconTarget size={18} />
            <strong>{fmtNum(battles)}</strong>
            <span>{t('simBattles')}</span>
          </div>
          <div>
            <IconTarget size={18} />
            <strong>{fmtNum(winner?.population ?? 0)}</strong>
            <span>{t('population')}</span>
          </div>
        </div>
        <div className="result-actions">
          <button type="button" className="btn btn-ghost" onClick={onHome}>
            <IconClose size={17} />
            {t('resultHome')}
          </button>
        </div>
      </Modal>
    </div>
  );
}
