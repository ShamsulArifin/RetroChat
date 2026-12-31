import { DEFAULT_ICE_TEXT } from './constants';
import { EXTRA_TURN_SERVERS, getStaticTurnServers, usesDeadOpenRelay } from './turn';
import type { ServerConfig } from './types';

/** PeerJS 1.5.5 built-in TURN relays (dead as of 2026; kept for legacy config only). */
export const PEERJS_DEFAULT_TURN: RTCIceServer = {
  urls: ['turn:eu-0.turn.peerjs.com:3478', 'turn:us-0.turn.peerjs.com:3478'],
  username: 'peerjs',
  credential: 'peerjsp',
};

export const DEFAULT_ICE_SERVERS: RTCIceServer[] = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun.cloudflare.com:3478' },
  // Live TURN relay credentials are generated dynamically by resolveIceServers()
];

/**
 * True when PeerJS should be constructed without a custom `config`, so it uses
 * its built-in DEFAULT_CONFIG. Only relevant to the legacy `peerjs` transport.
 */
export function useDefaultPeerConfig(cfg: ServerConfig): boolean {
  return !cfg.host.trim() && cfg.iceText.trim() === DEFAULT_ICE_TEXT && !cfg.turnUser.trim();
}

/** Browsers reject TURN/TURNS entries missing username or credential. */
export function sanitizeIceServers(servers: RTCIceServer[]): RTCIceServer[] {
  return servers.map(s => {
    const isTurn = String(s.urls).toLowerCase().includes('turn:') || String(s.urls).toLowerCase().includes('turns:');
    if (!isTurn) return { urls: s.urls };
    return {
      urls: s.urls,
      username: s.username || 'anonymous',
      credential: s.credential || 'anonymous',
    };
  });
}

export function buildIceServers(iceText: string, turnUser: string, turnCred: string): RTCIceServer[] {
  const urls = iceText.split(/[\n,]+/).map(s => s.trim()).filter(Boolean);
  const stun = urls.filter(u => /^stuns?:/i.test(u));
  const turn = urls.filter(u => /^turns?:/i.test(u));
  const servers: RTCIceServer[] = [];

  if (stun.length) servers.push({ urls: stun.length === 1 ? stun[0] : stun });
  else servers.push({ urls: 'stun:stun.l.google.com:19302' });

  if (turn.length) servers.push({ urls: turn.length === 1 ? turn[0] : turn, username: turnUser, credential: turnCred });
  return sanitizeIceServers(servers);
}

/**
 * Resolves the RTCIceServer list, always including a working TURN relay.
 * Old free relays (PeerJS TURN / openrelay.metered.ca) are dead, so they are
 * replaced with Metered's live static-auth TURN with fresh HMAC credentials.
 */
export async function resolveIceServers(cfg: ServerConfig): Promise<RTCIceServer[]> {
  if (cfg.turnUser.trim() === 'AUTO' || useDefaultPeerConfig(cfg) || usesDeadOpenRelay(cfg.iceText)) {
    const urls = cfg.iceText.split(/[\n,]+/).map(s => s.trim())
      .filter(u => /^stuns?:/i.test(u) && !usesDeadOpenRelay(u));
    const stun = urls.length
      ? [{ urls: urls.length === 1 ? urls[0] : urls }]
      : DEFAULT_ICE_SERVERS;
    return sanitizeIceServers([...stun, ...(await getStaticTurnServers()), ...EXTRA_TURN_SERVERS]);
  }
  return sanitizeIceServers([...buildIceServers(cfg.iceText, cfg.turnUser, cfg.turnCred), ...EXTRA_TURN_SERVERS]);
}
