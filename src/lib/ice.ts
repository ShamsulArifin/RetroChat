import { DEFAULT_ICE_TEXT } from './constants';
import type { ServerConfig } from './types';

/** PeerJS 1.5.5 built-in TURN relays, used when no custom TURN is configured. */
export const PEERJS_DEFAULT_TURN: RTCIceServer = {
  urls: ['turn:eu-0.turn.peerjs.com:3478', 'turn:us-0.turn.peerjs.com:3478'],
  username: 'peerjs',
  credential: 'peerjsp',
};

export const DEFAULT_ICE_SERVERS: RTCIceServer[] = [
  { urls: 'stun:stun.l.google.com:19302' },
  PEERJS_DEFAULT_TURN,
  // TCP/TLS TURN relay on port 443 works on networks that block UDP 3478
  {
    urls: [
      'turn:openrelay.metered.ca:80',
      'turn:openrelay.metered.ca:443',
      'turns:openrelay.metered.ca:443?transport=tcp',
    ],
    username: 'openrelayproject',
    credential: 'openrelayproject',
  },
];

/**
 * True when PeerJS should be constructed without a custom `config`, so it uses
 * its built-in DEFAULT_CONFIG (STUN + TURN + unified-plan). Overriding
 * iceServers with STUN-only breaks NAT traversal that worked in v1.0.
 */
export function useDefaultPeerConfig(cfg: ServerConfig): boolean {
  return !cfg.host.trim() && cfg.iceText.trim() === DEFAULT_ICE_TEXT && !cfg.turnUser.trim();
}

export function buildIceServers(iceText: string, turnUser: string, turnCred: string): RTCIceServer[] {
  const urls = iceText.split(/[\n,]+/).map(s => s.trim()).filter(Boolean);
  const stun = urls.filter(u => /^stuns?:/i.test(u));
  const turn = urls.filter(u => /^turns?:/i.test(u));
  const servers: RTCIceServer[] = [];

  if (stun.length) servers.push({ urls: stun.length === 1 ? stun[0] : stun });
  else servers.push({ urls: 'stun:stun.l.google.com:19302' });

  if (turn.length) servers.push({ urls: turn.length === 1 ? turn[0] : turn, username: turnUser, credential: turnCred });
  else servers.push(PEERJS_DEFAULT_TURN);

  return servers;
}
