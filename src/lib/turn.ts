/**
 * Free static-auth TURN relay from Metered Open Relay (20 GB/month free).
 * coturn static auth uses a time-limited username `<expiry>:<user>` and an
 * HMAC-SHA1 credential derived from the shared secret, so credentials are
 * generated locally in the browser with no API key or backend.
 */
const STATIC_AUTH_SECRET = 'openrelayprojectsecret';
const TTL_SECONDS = 24 * 60 * 60;

const STATIC_TURN_URLS = [
  'turn:staticauth.openrelay.metered.ca:80',
  'turn:staticauth.openrelay.metered.ca:443',
  'turns:staticauth.openrelay.metered.ca:443?transport=tcp',
];

function hmacSha1Base64(keyText: string, message: string): string {
  const bytes = Array.from(unescape(encodeURIComponent(message)), c => c.charCodeAt(0));
  const blockSize = 64;
  const key = Array.from(unescape(encodeURIComponent(keyText)), c => c.charCodeAt(0));
  if (key.length > blockSize) {
    // SHA-1 of key (fallback path is only used when crypto.subtle is absent)
    throw new Error('HMAC key too long for fallback');
  }
  const ipad = new Array<number>(blockSize).fill(0x36);
  const opad = new Array<number>(blockSize).fill(0x5c);
  for (let i = 0; i < key.length; i++) {
    ipad[i] ^= key[i];
    opad[i] ^= key[i];
  }
  const sha1 = (data: number[]): number[] => {
    const ml = data.length * 8;
    const padded = [...data, 0x80];
    while (padded.length % 64 !== 56) padded.push(0);
    for (let i = 7; i >= 0; i--) padded.push(Math.floor(ml / Math.pow(2, i * 8)) & 0xff);
    let h0 = 0x67452301, h1 = 0xefcdab89, h2 = 0x98badcfe, h3 = 0x10325476, h4 = 0xc3d2e1f0;
    const rol = (x: number, n: number) => (x << n) | (x >>> (32 - n));
    for (let off = 0; off < padded.length; off += 64) {
      const w = new Array<number>(80);
      for (let i = 0; i < 16; i++) {
        w[i] = (padded[off + i * 4] << 24) | (padded[off + i * 4 + 1] << 16) |
          (padded[off + i * 4 + 2] << 8) | padded[off + i * 4 + 3];
      }
      for (let i = 16; i < 80; i++) w[i] = rol(w[i - 3] ^ w[i - 8] ^ w[i - 14] ^ w[i - 16], 1) >>> 0;
      let [a, b, c, d, e] = [h0, h1, h2, h3, h4];
      for (let i = 0; i < 80; i++) {
        let f: number, k: number;
        if (i < 20) { f = (b & c) | (~b & d); k = 0x5a827999; }
        else if (i < 40) { f = b ^ c ^ d; k = 0x6ed9eba1; }
        else if (i < 60) { f = (b & c) | (b & d) | (c & d); k = 0x8f1bbcdc; }
        else { f = b ^ c ^ d; k = 0xca62c1d6; }
        const temp = (rol(a, 5) + f + e + k + w[i]) >>> 0;
        e = d; d = c; c = rol(b, 30) >>> 0; b = a; a = temp;
      }
      h0 = (h0 + a) >>> 0; h1 = (h1 + b) >>> 0; h2 = (h2 + c) >>> 0;
      h3 = (h3 + d) >>> 0; h4 = (h4 + e) >>> 0;
    }
    return [h0, h1, h2, h3, h4].flatMap(x => [(x >>> 24) & 0xff, (x >>> 16) & 0xff, (x >>> 8) & 0xff, x & 0xff]);
  };
  const digest = sha1([...ipad, ...bytes]);
  const outer = sha1([...opad, ...digest]);
  return btoa(String.fromCharCode(...outer));
}

export async function getStaticTurnServers(): Promise<RTCIceServer[]> {
  const expiry = Math.floor(Date.now() / 1000) + TTL_SECONDS;
  const username = `${expiry}:retrochat`;
  let credential: string;

  if (globalThis.crypto?.subtle?.sign && typeof TextEncoder !== 'undefined') {
    try {
      const key = await globalThis.crypto.subtle.importKey(
        'raw', new TextEncoder().encode(STATIC_AUTH_SECRET), { name: 'HMAC', hash: 'SHA-1' }, false, ['sign'],
      );
      const sig = await globalThis.crypto.subtle.sign('HMAC', key, new TextEncoder().encode(username));
      credential = btoa(String.fromCharCode(...new Uint8Array(sig)));
    } catch {
      credential = hmacSha1Base64(STATIC_AUTH_SECRET, username);
    }
  } else {
    credential = hmacSha1Base64(STATIC_AUTH_SECRET, username);
  }

  return [{ urls: STATIC_TURN_URLS, username, credential }];
}

/** Additional independent free TURN providers to maximize the chance one is reachable. */
export const EXTRA_TURN_SERVERS: RTCIceServer[] = [
  {
    // Homeway free anonymous TURN (TLS on 443); browsers require non-empty
    // username/credential fields even when the relay ignores them.
    urls: [
      'turn:webrtc.homeway.io:3478?transport=udp',
      'turn:webrtc.homeway.io:53?transport=udp',
      'turn:webrtc.homeway.io:3478?transport=tcp',
      'turns:webrtc.homeway.io:443?transport=tcp',
    ],
    username: 'anonymous',
    credential: 'anonymous',
  },
  {
    urls: [
      'turn:freeturn.net:80',
      'turn:freeturn.net:443',
      'turns:freeturn.net:443?transport=tcp',
    ],
    username: 'free',
    credential: 'free',
  },
];

export interface RelayTestResult {
  server: string;
  ok: boolean;
  detail: string;
  elapsedMs: number;
}

/** Tests a single TURN server by checking whether a `relay` ICE candidate appears. */
export function testTurnRelay(server: RTCIceServer, timeoutMs = 8000): Promise<RelayTestResult> {
  const label = Array.isArray(server.urls) ? server.urls[0] : String(server.urls);
  const started = Date.now();
  return new Promise(resolve => {
    let pc: RTCPeerConnection | null = null;
    let timer: ReturnType<typeof setTimeout>;
    const finish = (ok: boolean, detail: string) => {
      clearTimeout(timer);
      try { pc?.close(); } catch { /* ignore */ }
      resolve({ server: label, ok, detail, elapsedMs: Date.now() - started });
    };
    try {
      pc = new RTCPeerConnection({ iceServers: [server], iceTransportPolicy: 'relay' });
      pc.createDataChannel('turn-test');
      pc.onicecandidate = e => {
        if (!e.candidate) {
          if (pc?.iceGatheringState === 'complete') finish(false, 'gathering finished without relay');
          return;
        }
        if (e.candidate.type === 'relay') {
          finish(true, `relay/${e.candidate.protocol || '?'}`);
        }
      };
      pc.onicegatheringstatechange = () => {
        if (pc?.iceGatheringState === 'complete') finish(false, 'gathering finished without relay');
      };
      void pc.createOffer().then(o => pc?.setLocalDescription(o)).catch(err => finish(false, String(err?.message || err)));
      timer = setTimeout(() => finish(false, 'timed out'), timeoutMs);
    } catch (err) {
      finish(false, String((err as Error)?.message || err));
    }
  });
}

/** True when stored/custom ICE config still points at the dead 2024 openrelay host. */
export function usesDeadOpenRelay(iceText: string): boolean {
  return /(?:^|[^a-z0-9.-])openrelay\.metered\.ca(?::|\?|$|[\s,])/i.test(iceText);
}
