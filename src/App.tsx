import { useCallback, useEffect, useRef, useState } from 'react';
import { I18nProvider, useI18n } from './i18n';
import { loadCatalunya, type CatalunyaData } from './data';
import type { Difficulty, Lang } from './types';
import {
  createFreeGame,
  deserializeGame,
  type FreeGame,
} from './game/freeGame';
import { randomSeed } from './game/rng';
import { clearSave, readSave, readSettings, writeSettings } from './game/storage';
import { playSound, setSoundEnabled } from './sound';
import { Brand } from './components/Brand';
import { Header, type Screen } from './components/Header';
import { HomeScreen } from './components/HomeScreen';
import { FreeModeScreen } from './components/FreeModeScreen';
import { SimulationScreen } from './components/SimulationScreen';
import { HowToPlay } from './components/HowToPlay';
import { IconMap, IconReset } from './components/Icons';

export default function App() {
  const [lang, setLang] = useState<Lang>(() => readSettings().lang ?? 'ca');
  const [sound, setSound] = useState<boolean>(() => readSettings().sound);

  useEffect(() => {
    setSoundEnabled(sound);
  }, [sound]);

  useEffect(() => {
    writeSettings({ lang, sound });
    document.documentElement.lang = lang;
  }, [lang, sound]);

  useEffect(() => {
    const playButtonClick = (event: MouseEvent) => {
      if (event.target instanceof Element && event.target.closest('button:not(:disabled)')) {
        playSound('click');
      }
    };
    document.addEventListener('click', playButtonClick);
    return () => document.removeEventListener('click', playButtonClick);
  }, []);

  return (
    <I18nProvider lang={lang}>
      <AppShell
        lang={lang}
        onLang={setLang}
        sound={sound}
        onSound={() => setSound((value) => !value)}
      />
    </I18nProvider>
  );
}

type AppShellProps = {
  lang: Lang;
  onLang: (lang: Lang) => void;
  sound: boolean;
  onSound: () => void;
};

function AppShell({ lang, onLang, sound, onSound }: AppShellProps) {
  const { t } = useI18n();
  const [data, setData] = useState<CatalunyaData | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [screen, setScreen] = useState<Screen>('home');
  const [difficulty, setDifficulty] = useState<Difficulty>('normal');
  const [game, setGame] = useState<FreeGame | null>(null);
  const [savedGame, setSavedGame] = useState<FreeGame | null>(null);
  const [showHow, setShowHow] = useState(false);
  const dataRef = useRef<CatalunyaData | null>(null);

  useEffect(() => {
    let alive = true;
    setData(null);
    setLoadError(false);

    loadCatalunya()
      .then((loaded) => {
        if (!alive) return;
        dataRef.current = loaded;
        setData(loaded);
        const save = readSave();
        const restored = save ? deserializeGame(loaded.munis, save) : null;
        if (save && !restored) clearSave();
        setSavedGame(restored);
      })
      .catch(() => {
        if (alive) setLoadError(true);
      });

    return () => {
      alive = false;
    };
  }, [reloadKey]);

  const startGame = useCallback(
    (nextDifficulty: Difficulty) => {
      const source = dataRef.current;
      if (!source) return;
      clearSave();
      setSavedGame(null);
      setGame(createFreeGame(source.munis, nextDifficulty, randomSeed()));
      setDifficulty(nextDifficulty);
      setScreen('free');
    },
    []
  );

  const resumeGame = useCallback(() => {
    if (game && game.phase === 'playing') {
      setScreen('free');
      return;
    }
    if (savedGame) {
      setGame(savedGame);
      setSavedGame(null);
      setScreen('free');
    }
  }, [game, savedGame]);

  const openFree = useCallback(() => {
    if (game && game.phase === 'playing') {
      setScreen('free');
      return;
    }
    if (savedGame) {
      setGame(savedGame);
      setSavedGame(null);
      setScreen('free');
      return;
    }
    startGame(difficulty);
  }, [difficulty, game, savedGame, startGame]);

  const navigate = useCallback(
    (next: Screen) => {
      if (next === 'home') setScreen('home');
      else if (next === 'sim') setScreen('sim');
      else openFree();
    },
    [openFree]
  );

  if (!data) {
    return (
      <main className="state-screen">
        <div className="state-card">
          <Brand />
          {loadError ? (
            <>
              <span className="state-icon error">
                <IconMap size={30} />
              </span>
              <h1>{t('errorTitle')}</h1>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => setReloadKey((value) => value + 1)}
              >
                <IconReset size={17} />
                {t('retry')}
              </button>
            </>
          ) : (
            <>
              <span className="state-icon">
                <IconMap size={30} />
              </span>
              <p className="state-loading">{t('loading')}</p>
              <div className="state-loader" aria-hidden="true">
                <span />
              </div>
            </>
          )}
        </div>
      </main>
    );
  }

  const hasSave = Boolean(savedGame) || game?.phase === 'playing';
  const saveGoal =
    game?.phase === 'playing' ? game.goal : savedGame?.goal ?? null;

  return (
    <div className="app">
      {screen === 'home' && (
        <>
          <Header
            lang={lang}
            onLang={onLang}
            sound={sound}
            onSound={onSound}
            screen={screen}
            onNavigate={navigate}
            onHow={() => setShowHow(true)}
          />
          <HomeScreen
            data={data}
            difficulty={difficulty}
            onDifficulty={setDifficulty}
            onPlay={() => startGame(difficulty)}
            onSim={() => setScreen('sim')}
            onContinue={resumeGame}
            onHow={() => setShowHow(true)}
            hasSave={hasSave}
            saveGoal={saveGoal}
          />
        </>
      )}

      {screen === 'free' && game && (
        <FreeModeScreen
          data={data}
          game={game}
          setGame={setGame}
          onHome={() => setScreen('home')}
          onNewGame={startGame}
          onHelp={() => setShowHow(true)}
          lang={lang}
          onLang={onLang}
          sound={sound}
          onSound={onSound}
        />
      )}

      {screen === 'sim' && (
        <SimulationScreen
          data={data}
          onHome={() => setScreen('home')}
          onHelp={() => setShowHow(true)}
          lang={lang}
          onLang={onLang}
          sound={sound}
          onSound={onSound}
        />
      )}

      <HowToPlay open={showHow} onClose={() => setShowHow(false)} />
    </div>
  );
}
