import { useEffect, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useI18n } from '../i18n';
import { IconClose } from './Icons';

type ModalProps = {
  open: boolean;
  onClose: () => void;
  children: ReactNode;
  className?: string;
  dismissible?: boolean;
  labelledBy?: string;
};

export function Modal({
  open,
  onClose,
  children,
  className = '',
  dismissible = true,
  labelledBy,
}: ModalProps) {
  const { t } = useI18n();

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && dismissible) onClose();
    };
    document.addEventListener('keydown', onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = previous;
    };
  }, [dismissible, onClose, open]);

  if (!open) return null;

  return createPortal(
    <div
      className="modal-overlay"
      onPointerDown={(event) => {
        if (event.target === event.currentTarget && dismissible) onClose();
      }}
    >
      <div
        className={`modal ${className}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby={labelledBy}
      >
        {dismissible && (
          <button
            type="button"
            className="icon-btn modal-close"
            onClick={onClose}
            aria-label={t('close')}
          >
            <IconClose size={19} />
          </button>
        )}
        {children}
      </div>
    </div>,
    document.body
  );
}
