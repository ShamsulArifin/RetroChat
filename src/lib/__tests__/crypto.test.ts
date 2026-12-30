import { describe, expect, it } from 'vitest';
import { generateCode, sha256Hex, sha256Sync, verifyDigest } from '../crypto';

describe('crypto', () => {
  it('matches known SHA-256 test vectors (sync fallback)', () => {
    expect(sha256Sync('')).toBe('e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');
    expect(sha256Sync('abc')).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  });

  it('Web Crypto digest matches pure-JS fallback', async () => {
    const input = 'RETROCHAT-AUTH|secret|ABC123|DEF456|nonce1|nonce2';
    expect(await sha256Hex(input)).toBe(sha256Sync(input));
  });

  it('verification digest is symmetric across peers and session-bound', async () => {
    const a = await verifyDigest('shared-key', 'ABC123', 'XYZ789', 'nonceA', 'nonceB');
    const b = await verifyDigest('shared-key', 'XYZ789', 'ABC123', 'nonceB', 'nonceA');
    expect(a).toBe(b);

    const wrongKey = await verifyDigest('other-key', 'ABC123', 'XYZ789', 'nonceA', 'nonceB');
    expect(wrongKey).not.toBe(a);

    const otherSession = await verifyDigest('shared-key', 'ABC123', 'XYZ789', 'nonceA', 'nonceC');
    expect(otherSession).not.toBe(a);
  });

  it('generates 6-char codes from the unambiguous alphabet', () => {
    const alphabet = new Set('ABCDEFGHJKLMNPQRSTUVWXYZ23456789');
    for (let i = 0; i < 50; i++) {
      const code = generateCode(6);
      expect(code).toHaveLength(6);
      expect([...code].every(c => alphabet.has(c))).toBe(true);
    }
  });
});
