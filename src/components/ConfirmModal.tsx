import { Modal } from './Modal';

interface ConfirmModalProps {
  open: boolean;
  title: string;
  body: string;
  onCancel: () => void;
  onConfirm: () => void;
}

export function ConfirmModal({ open, title, body, onCancel, onConfirm }: ConfirmModalProps) {
  return (
    <Modal open={open} onClose={onCancel} title={title} narrow top>
      <p className="text-xs" style={{ lineHeight: 1.6 }}>{body}</p>
      <div className="modal-actions">
        <button type="button" className="retro-btn btn-xs" style={{ padding: '0.375rem 0.75rem' }} onClick={onCancel}>CANCEL</button>
        <button type="button" className="retro-btn retro-btn-danger btn-xs" style={{ padding: '0.375rem 0.75rem' }} onClick={onConfirm}>CONFIRM</button>
      </div>
    </Modal>
  );
}
