import { describe, expect, it } from 'vitest';
import { DEFAULT_ICE_TEXT, PUBLIC_TURN_ICE_TEXT, PUBLIC_TURN_USER } from '../constants';
import { buildIceServers, PEERJS_DEFAULT_TURN, useDefaultPeerConfig } from '../ice';
import { defaultServerConfig } from '../storage';

describe('PeerJS ICE config regression guard', () => {
  it('uses PeerJS built-in DEFAULT_CONFIG on default settings (preserves TURN relays)', () => {
    expect(useDefaultPeerConfig(defaultServerConfig())).toBe(true);
  });

  it('only overrides config when the user customizes server/ICE settings', () => {
    expect(useDefaultPeerConfig({ ...defaultServerConfig(), host: 'peer.example.com' })).toBe(false);
    expect(useDefaultPeerConfig({ ...defaultServerConfig(), iceText: PUBLIC_TURN_ICE_TEXT, turnUser: PUBLIC_TURN_USER })).toBe(false);
  });

  it('keeps PeerJS TURN fallback when custom ICE has STUN only', () => {
    const servers = buildIceServers(DEFAULT_ICE_TEXT, '', '');
    expect(servers).toContainEqual(PEERJS_DEFAULT_TURN);
    expect(servers[0].urls).toBeTruthy();
  });

  it('uses user-supplied TURN credentials when provided', () => {
    const servers = buildIceServers(PUBLIC_TURN_ICE_TEXT, PUBLIC_TURN_USER, 'openrelayproject');
    expect(servers).toHaveLength(2);
    expect(servers[1]).toMatchObject({ username: PUBLIC_TURN_USER, credential: 'openrelayproject' });
    expect(String(servers[1].urls)).toContain('turn:openrelay.metered.ca:80');
  });
});
