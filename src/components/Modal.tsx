import type { ReactNode } from 'react';

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  narrow?: boolean;
  top?: boolean;
}

export function Modal({ open, onClose, title, children, narrow, top }: ModalProps) {
  if (!open) return null;
  return (
    <div
      className={`modal-backdrop${top ? ' top' : ''}`}
      role="presentation"
      onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div className={`retro-panel modal-box${narrow ? ' narrow' : ''}`} role="dialog" aria-modal="true" aria-label={title}>
        <div className="modal-head">
          <h3 className="font-display text-glow truncate">{title}</h3>
          <button type="button" className="retro-btn btn-xs" onClick={onClose} aria-label="Close">X</button>
        </div>
        {children}
      </div>
    </div>
  );
}
