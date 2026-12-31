import { describe, expect, it } from 'vitest';
import { DEFAULT_ICE_TEXT, PUBLIC_TURN_CRED, PUBLIC_TURN_ICE_TEXT, PUBLIC_TURN_USER } from '../constants';
import { buildIceServers, useDefaultPeerConfig } from '../ice';
import { defaultServerConfig } from '../storage';

describe('PeerJS ICE config regression guard', () => {
  it('uses PeerJS built-in DEFAULT_CONFIG on default settings (preserves TURN relays)', () => {
    expect(useDefaultPeerConfig(defaultServerConfig())).toBe(true);
  });

  it('only overrides config when the user customizes server/ICE settings', () => {
    expect(useDefaultPeerConfig({ ...defaultServerConfig(), host: 'peer.example.com' })).toBe(false);
    expect(useDefaultPeerConfig({ ...defaultServerConfig(), iceText: PUBLIC_TURN_ICE_TEXT, turnUser: PUBLIC_TURN_USER })).toBe(false);
  });

  it('does not rely on dead PeerJS TURN relays', () => {
    const servers = buildIceServers(DEFAULT_ICE_TEXT, '', '');
    expect(servers).toHaveLength(1);
    expect(String(servers[0].urls)).toContain('stun:stun.l.google.com:19302');
    expect(String(servers[0].urls)).not.toContain('turn.peerjs.com');
  });

  it('uses the live static-auth TURN host in the public preset', () => {
    const servers = buildIceServers(PUBLIC_TURN_ICE_TEXT, PUBLIC_TURN_USER, PUBLIC_TURN_CRED);
    expect(servers).toHaveLength(2);
    expect(servers[1]).toMatchObject({ username: PUBLIC_TURN_USER, credential: PUBLIC_TURN_CRED });
    expect(String(servers[1].urls)).toContain('turn:staticauth.openrelay.metered.ca:80');
  });
});
