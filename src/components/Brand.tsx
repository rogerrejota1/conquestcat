type BrandProps = {
  compact?: boolean;
  onClick?: () => void;
  className?: string;
};

export function Brand({ compact = false, onClick, className = '' }: BrandProps) {
  const content = (
    <>
      <span className="brand-shield" aria-hidden="true">
        <svg viewBox="0 0 48 52">
          <defs>
            <linearGradient id="brandGradient" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#ff7a59" />
              <stop offset="100%" stopColor="#ff2d6f" />
            </linearGradient>
          </defs>
          <path
            d="M24 2.5 44 12v14.5C44 37 35.5 45.6 24 49.5 12.5 45.6 4 37 4 26.5V12L24 2.5Z"
            fill="url(#brandGradient)"
          />
          <path
            d="M24 10.5 36 16v9.5c0 7.6-5.2 13.9-12 16.7-6.8-2.8-12-9.1-12-16.7V16l12-5.5Z"
            fill="#0b1020"
            opacity="0.88"
          />
          <path
            d="M24 15.5 31.5 19v6.5L24 33l-7.5-7.5V19L24 15.5Z"
            fill="#ffd166"
          />
          <circle cx="24" cy="24" r="2.2" fill="#0b1020" />
        </svg>
      </span>
      {!compact && (
        <span className="brand-word">
          <strong>CONQUEST</strong>
          <span>CATALUNYA</span>
        </span>
      )}
    </>
  );

  if (onClick) {
    return (
      <button
        type="button"
        className={`brand ${className}`}
        onClick={onClick}
        aria-label="Conquesta Catalunya · Inici"
      >
        {content}
      </button>
    );
  }
  return <div className={`brand ${className}`}>{content}</div>;
}
