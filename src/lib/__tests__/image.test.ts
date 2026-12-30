import { describe, expect, it } from 'vitest';
import { CHUNK_SIZE } from '../constants';
import { imageChunks, reassembleImage, validateChunkCount } from '../image';

describe('image chunking', () => {
  const dataUrl = 'data:image/jpeg;base64,' + 'A'.repeat(CHUNK_SIZE * 2 + 137);

  it('splits base64 payload into DataChannel-sized chunks and reassembles exactly', () => {
    const payload = dataUrl.slice(dataUrl.indexOf(',') + 1);
    const chunks = imageChunks(dataUrl);
    expect(chunks).toHaveLength(3);
    expect(chunks[0]).toHaveLength(CHUNK_SIZE);
    expect(chunks.join('')).toBe(payload);

    const parts = Object.fromEntries(chunks.map((data, index) => [index, data]));
    expect(reassembleImage(parts, chunks.length, 'image/jpeg')).toBe(dataUrl);
  });

  it('rejects missing chunks and excessive chunk counts', () => {
    expect(validateChunkCount(0)).toBe(false);
    expect(validateChunkCount(81)).toBe(false);
    expect(validateChunkCount(80)).toBe(true);
    expect(reassembleImage({ 0: 'abc' }, 2, 'image/jpeg')).toBeNull();
  });

  it('sanitizes unsupported mime types', () => {
    const parts = { 0: 'AAAA' };
    expect(reassembleImage(parts, 1, 'image/svg+xml<script>')).toBe('data:image/jpeg;base64,AAAA');
  });
});
