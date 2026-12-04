import { useI18n } from '../i18n';
import type { CatalunyaData } from '../data';
import type { Difficulty } from '../types';
import {
  IconChevronRight,
  IconCrown,
  IconDice,
  IconMap,
  IconPlay,
  IconSparkles,
  IconSwords,
  IconTarget,
  IconTrophy,
  IconUsers,
} from './Icons';
import { MapPreview } from './MapPreview';

const DIFF_KEY: Record<Difficulty, string> = {
  easy: 'difficultyEasy',
  normal: 'difficultyNormal',
  hard: 'difficultyHard',
};

type HomeProps = {
  data: CatalunyaData;
  difficulty: Difficulty;
  onDifficulty: (difficulty: Difficulty) => void;
  onPlay: () => void;
  onSim: () => void;
  onContinue: () => void;
  onHow: () => void;
  hasSave: boolean;
  saveGoal: number | null;
};

export function HomeScreen({
  data,
  difficulty,
  onDifficulty,
  onPlay,
  onSim,
  onContinue,
  onHow,
  hasSave,
  saveGoal,
}: HomeProps) {
  const { t, fmtNum, fmtPop } = useI18n();

  return (
    <main className="home">
      <section className="hero">
        <div className="hero-copy">
          <span className="eyebrow">
            <span className="eyebrow-dot" />
            {t('heroEyebrow')}
          </span>
          <h1>
            <span>{t('heroTitle1')}</span>
            <em>{t('heroTitle2')}</em>
            <span>{t('heroTitle3')}</span>
          </h1>
          <p className="hero-subtitle">{t('heroSubtitle')}</p>

          <div className="difficulty-picker">
            <span className="difficulty-label">{t('difficulty')}</span>
            <div className="difficulty-options">
              {(['easy', 'normal', 'hard'] as Difficulty[]).map((option) => (
                <button
                  key={option}
                  type="button"
                  className={option === difficulty ? 'active' : ''}
                  onClick={() => onDifficulty(option)}
                  aria-pressed={option === difficulty}
                >
                  <strong>{t(DIFF_KEY[option])}</strong>
                  <span>{t(`${DIFF_KEY[option]}Desc`)}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="hero-actions">
            <button type="button" className="btn btn-primary btn-large" onClick={onPlay}>
              <IconDice size={20} />
              {t('heroCta')}
            </button>
            <button type="button" className="btn btn-ghost btn-large" onClick={onSim}>
              <IconPlay size={18} />
              {t('heroSim')}
            </button>
          </div>

          {hasSave && (
            <button type="button" className="continue-link" onClick={onContinue}>
              <span className="continue-icon"><IconCrown size={18} /></span>
              <span>
                <strong>{t('heroContinue')}</strong>
                {saveGoal && <small>{t('objective')}: {saveGoal} {t('statMunis')}</small>}
              </span>
              <IconChevronRight size={18} />
            </button>
          )}

          <div className="hero-stats">
            <div>
              <strong>{fmtNum(947)}</strong>
              <span>{t('statMunis')}</span>
            </div>
            <div>
              <strong>{fmtNum(data.comarques.length)}</strong>
              <span>{t('statComarques')}</span>
            </div>
            <div>
              <strong>{fmtPop(data.totalPopulation)}</strong>
              <span>{t('statPop')}</span>
            </div>
          </div>
        </div>

        <div className="hero-visual">
          <div className="hero-map-card">
            <MapPreview munis={data.munis} features={data.features} />
            <div className="hero-float hero-float-top">
              <span className="float-icon"><IconMap size={18} /></span>
              <div>
                <strong>{fmtNum(947)}</strong>
                <span>{t('statMunis')}</span>
              </div>
            </div>
            <div className="hero-float hero-float-bottom">
              <span className="pulse-dot" />
              <div>
                <strong>{t('mapTitle')}</strong>
                <span>43 {t('statComarques')} · 8,1 M {t('statPop')}</span>
              </div>
            </div>
            <div className="hero-map-tag">
              <IconCrown size={15} />
              947 / 947
            </div>
          </div>
        </div>
      </section>

      <section className="home-section">
        <div className="section-head">
          <span className="eyebrow">{t('navPlay')}</span>
          <h2>{t('modesTitle')}</h2>
          <p>{t('modesSubtitle')}</p>
        </div>
        <div className="mode-grid">
          <article className="mode-card mode-free">
            <div className="mode-icon"><IconSwords size={26} /></div>
            <h3>{t('modeFreeTitle')}</h3>
            <p>{t('modeFreeDesc')}</p>
            <button type="button" className="mode-link" onClick={onPlay}>
              {t('modeFreeCta')} <IconChevronRight size={16} />
            </button>
          </article>
          <article className="mode-card mode-sim">
            <div className="mode-icon"><IconPlay size={24} /></div>
            <h3>{t('modeSimTitle')}</h3>
            <p>{t('modeSimDesc')}</p>
            <button type="button" className="mode-link" onClick={onSim}>
              {t('modeSimCta')} <IconChevronRight size={16} />
            </button>
          </article>
          <article className="mode-card mode-how">
            <div className="mode-icon"><IconSparkles size={25} /></div>
            <h3>{t('modeHowTitle')}</h3>
            <p>{t('modeHowDesc')}</p>
            <button type="button" className="mode-link" onClick={onHow}>
              {t('modeHowCta')} <IconChevronRight size={16} />
            </button>
          </article>
        </div>
      </section>

      <section className="home-section steps-section">
        <div className="section-head">
          <span className="eyebrow">{t('howTitle')}</span>
          <h2>{t('stepsTitle')}</h2>
        </div>
        <div className="steps-grid">
          <article className="step-card">
            <span className="step-number">01</span>
            <div className="step-icon"><IconMap size={22} /></div>
            <h3>{t('step1Title')}</h3>
            <p>{t('step1Desc')}</p>
          </article>
          <article className="step-card">
            <span className="step-number">02</span>
            <div className="step-icon"><IconDice size={22} /></div>
            <h3>{t('step2Title')}</h3>
            <p>{t('step2Desc')}</p>
          </article>
          <article className="step-card">
            <span className="step-number">03</span>
            <div className="step-icon"><IconCrown size={22} /></div>
            <h3>{t('step3Title')}</h3>
            <p>{t('step3Desc')}</p>
          </article>
        </div>
      </section>

      <section className="data-banner">
        <div className="data-copy">
          <span className="eyebrow">{t('mapTitle')}</span>
          <h2>{t('statMunis')}, {t('statComarques').toLowerCase()} i una corona.</h2>
          <p>{t('mapDesc')}</p>
          <div className="data-stats">
            <div><IconUsers size={18} /><strong>8.146.265</strong><span>{t('statPop')}</span></div>
            <div><IconTarget size={18} /><strong>947</strong><span>{t('statMunis')}</span></div>
            <div><IconTrophy size={18} /><strong>43</strong><span>{t('statComarques')}</span></div>
          </div>
        </div>
        <div className="data-credits">
          <h3>{t('creditsTitle')}</h3>
          <ul>
            <li>{t('creditsMap')}</li>
            <li>{t('creditsPop')}</li>
            <li>{t('creditsFont')}</li>
          </ul>
          <p>{t('legal')}</p>
        </div>
      </section>

      <footer className="site-footer">
        <div className="footer-brand">
          <span className="brand-shield small" aria-hidden="true">
            <svg viewBox="0 0 48 52">
              <path d="M24 2.5 44 12v14.5C44 37 35.5 45.6 24 49.5 12.5 45.6 4 37 4 26.5V12L24 2.5Z" fill="#ff4d6d" />
              <path d="M24 10.5 36 16v9.5c0 7.6-5.2 13.9-12 16.7-6.8-2.8-12-9.1-12-16.7V16l12-5.5Z" fill="#0b1020" />
              <path d="M24 15.5 31.5 19v6.5L24 33l-7.5-7.5V19L24 15.5Z" fill="#ffd166" />
            </svg>
          </span>
          <div>
            <strong>Conquesta Catalunya</strong>
            <span>{t('footerMade')}</span>
          </div>
        </div>
        <div className="footer-links">
          <button type="button" onClick={onHow}>{t('navHow')}</button>
          <span>© 2026</span>
        </div>
      </footer>
    </main>
  );
}
