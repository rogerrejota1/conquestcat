import type { Lang } from '../types';

type LanguageToggleProps = {
  lang: Lang;
  onChange: (lang: Lang) => void;
  compact?: boolean;
};

export function LanguageToggle({ lang, onChange, compact = false }: LanguageToggleProps) {
  return (
    <div
      className={`lang-switch${compact ? ' compact' : ''}`}
      role="group"
      aria-label="Idioma"
    >
      <button
        type="button"
        className={lang === 'ca' ? 'active' : ''}
        aria-pressed={lang === 'ca'}
        onClick={() => onChange('ca')}
      >
        CA
      </button>
      <button
        type="button"
        className={lang === 'es' ? 'active' : ''}
        aria-pressed={lang === 'es'}
        onClick={() => onChange('es')}
      >
        ES
      </button>
    </div>
  );
}
