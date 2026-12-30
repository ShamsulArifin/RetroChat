import { formatBytes } from '../lib/text';
import type { ImageMessage } from '../lib/types';
import { Modal } from './Modal';

interface ImageLightboxProps {
  image: ImageMessage | null;
  onClose: () => void;
  onDownload: (image: ImageMessage) => void;
}

export function ImageLightbox({ image, onClose, onDownload }: ImageLightboxProps) {
  return (
    <Modal open={!!image} onClose={onClose} title={image?.fileName || 'IMAGE'} top>
      {image && (
        <>
          <img src={image.imgData} alt={image.fileName} className="lightbox-img" />
          <div className="row justify-between gap-sm" style={{ flexWrap: 'wrap', paddingTop: 8 }}>
            <span className="text-small dim truncate">{formatBytes(image.size)} · {image.senderNick || image.sender}</span>
            <button
              type="button"
              className="retro-btn retro-btn-primary btn-xs"
              style={{ padding: '0.375rem 0.75rem' }}
              onClick={() => onDownload(image)}
            >
              ↓ DOWNLOAD IMAGE
            </button>
          </div>
        </>
      )}
    </Modal>
  );
}
