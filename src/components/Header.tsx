import { useI18n } from '../i18n';
import type { Lang } from '../types';
import { Brand } from './Brand';
import {
  IconClose,
  IconDice,
  IconPlay,
  IconSparkles,
  IconVolume,
  IconVolumeOff,
} from './Icons';
import { LanguageToggle } from './LanguageToggle';

export type Screen = 'home' | 'free' | 'sim';

type HeaderProps = {
  lang: Lang;
  onLang: (lang: Lang) => void;
  sound: boolean;
  onSound: () => void;
  screen: Screen;
  onNavigate: (screen: Screen) => void;
  onHow: () => void;
};

export function Header({
  lang,
  onLang,
  sound,
  onSound,
  screen,
  onNavigate,
  onHow,
}: HeaderProps) {
  const { t } = useI18n();
  const items: Array<{ key: Screen | 'how'; label: string }> = [
    { key: 'home', label: t('navHome') },
    { key: 'free', label: t('navPlay') },
    { key: 'sim', label: t('navSim') },
    { key: 'how', label: t('navHow') },
  ];

  return (
    <header className="site-header">
      <Brand onClick={() => onNavigate('home')} />
      <nav className="site-nav" aria-label="Principal">
        {items.map((item) => (
          <button
            key={item.key}
            type="button"
            className={screen === item.key ? 'active' : ''}
            onClick={() =>
              item.key === 'how' ? onHow() : onNavigate(item.key as Screen)
            }
            aria-current={screen === item.key ? 'page' : undefined}
          >
            {item.label}
          </button>
        ))}
      </nav>
      <div className="header-actions">
        <button
          type="button"
          className="icon-btn"
          onClick={onSound}
          aria-label={sound ? t('soundOn') : t('soundOff')}
          title={sound ? t('soundOn') : t('soundOff')}
        >
          {sound ? <IconVolume size={19} /> : <IconVolumeOff size={19} />}
        </button>
        <LanguageToggle lang={lang} onChange={onLang} />
        <button type="button" className="btn btn-primary btn-small" onClick={() => onNavigate('free')}>
          <IconDice size={17} />
          {t('navPlay')}
        </button>
      </div>
      <button
        type="button"
        className="icon-btn mobile-help"
        onClick={onHow}
        aria-label={t('help')}
      >
        <IconSparkles size={19} />
      </button>
    </header>
  );
}

export function GameActions({
  lang,
  onLang,
  sound,
  onSound,
  onHelp,
  onClose,
}: {
  lang: Lang;
  onLang: (lang: Lang) => void;
  sound: boolean;
  onSound: () => void;
  onHelp: () => void;
  onClose: () => void;
}) {
  const { t } = useI18n();
  return (
    <div className="game-actions">
      <button
        type="button"
        className="icon-btn"
        onClick={onSound}
        aria-label={sound ? t('soundOn') : t('soundOff')}
        title={sound ? t('soundOn') : t('soundOff')}
      >
        {sound ? <IconVolume size={18} /> : <IconVolumeOff size={18} />}
      </button>
      <LanguageToggle lang={lang} onChange={onLang} compact />
      <button type="button" className="btn btn-ghost btn-small" onClick={onHelp}>
        <IconSparkles size={16} />
        <span className="hide-mobile">{t('help')}</span>
      </button>
      <button
        type="button"
        className="icon-btn"
        onClick={onClose}
        aria-label={t('backHome')}
        title={t('backHome')}
      >
        <IconClose size={19} />
      </button>
    </div>
  );
}

export function PlayIcon() {
  return <IconPlay size={16} />;
}
