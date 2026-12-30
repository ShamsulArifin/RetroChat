interface ToastProps {
  message: string | null;
}

export function Toast({ message }: ToastProps) {
  return (
    <div
      className={`toast retro-elevated text-glow${message ? '' : ' hidden'}`}
      role="status"
      aria-live="polite"
    >
      {message ?? ''}
    </div>
  );
}
