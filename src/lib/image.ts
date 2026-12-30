import { CHUNK_SIZE, IMAGE_MAX_CHARS, IMAGE_MAX_DIM, MAX_IMAGE_CHUNKS } from './constants';
import { safeFileName } from './text';

export interface CompressedImage {
  data: string;
  mime: string;
  fileName: string;
  size: number;
}

export function compressImageFile(file: File): Promise<CompressedImage> {
  return new Promise((resolve, reject) => {
    if (!file || !/^image\//.test(file.type)) {
      reject(new Error('Please choose an image file.'));
      return;
    }
    if (file.size > 12 * 1024 * 1024) {
      reject(new Error('Image too large (max 12 MB before compression).'));
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read the image file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid or unsupported image.'));
      img.onload = () => {
        const scale = Math.min(1, IMAGE_MAX_DIM / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round((img.naturalWidth || 1) * scale));
        canvas.height = Math.max(1, Math.round((img.naturalHeight || 1) * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas unavailable.'));
          return;
        }
        const draw = () => {
          ctx.fillStyle = '#000000';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          return canvas.toDataURL('image/jpeg', 0.75);
        };
        let data = draw();
        while (data.length > IMAGE_MAX_CHARS && canvas.width > 320) {
          canvas.width = Math.round(canvas.width * 0.75);
          canvas.height = Math.round(canvas.height * 0.75);
          data = draw();
        }
        if (data.length > IMAGE_MAX_CHARS) {
          reject(new Error('Image is still too large to send after compression.'));
          return;
        }
        const base64 = data.slice(data.indexOf(',') + 1);
        resolve({
          data,
          mime: 'image/jpeg',
          fileName: safeFileName(file.name.replace(/\.[^.]+$/, '') + '.jpg'),
          size: Math.round(base64.length * 0.75),
        });
      };
      img.src = reader.result as string;
    };
    reader.readAsDataURL(file);
  });
}

/** Splits the base64 payload of a data URL into DataChannel-safe chunks. */
export function imageChunks(dataUrl: string): string[] {
  const comma = dataUrl.indexOf(',');
  const payload = comma >= 0 ? dataUrl.slice(comma + 1) : dataUrl;
  if (!payload) return [];
  const chunks: string[] = [];
  for (let i = 0; i < payload.length; i += CHUNK_SIZE) {
    chunks.push(payload.slice(i, i + CHUNK_SIZE));
  }
  return chunks;
}

export function validateChunkCount(total: number): boolean {
  return Number.isInteger(total) && total >= 1 && total <= MAX_IMAGE_CHUNKS;
}

export function reassembleImage(parts: Record<number, string>, total: number, mime: string): string | null {
  if (!validateChunkCount(total)) return null;
  const joined: string[] = [];
  for (let i = 0; i < total; i++) {
    const part = parts[i];
    if (typeof part !== 'string') return null;
    joined.push(part);
  }
  const base64 = joined.join('');
  if (base64.length > IMAGE_MAX_CHARS + CHUNK_SIZE) return null;
  const safeMime = /^image\/[a-z0-9.+-]+$/i.test(mime) ? mime : 'image/jpeg';
  return `data:${safeMime};base64,${base64}`;
}
