import { describe, expect, it } from 'vitest';
import { PUBLIC_TURN_ICE_TEXT } from '../constants';
import { resolveIceServers } from '../ice';
import { getStaticTurnServers, usesDeadOpenRelay } from '../turn';
import { defaultServerConfig } from '../storage';

describe('TURN relay resolution', () => {
  it('detects dead free TURN hosts', () => {
    expect(usesDeadOpenRelay('turn:openrelay.metered.ca:80')).toBe(true);
    expect(usesDeadOpenRelay('turn:eu-0.turn.peerjs.com:3478')).toBe(false); // handled by default config
    expect(usesDeadOpenRelay(PUBLIC_TURN_ICE_TEXT)).toBe(false);
  });

  it('generates time-limited static-auth TURN credentials', async () => {
    const servers = await getStaticTurnServers();
    expect(servers).toHaveLength(1);
    expect(String(servers[0].urls)).toContain('staticauth.openrelay.metered.ca:443');
    expect(servers[0].username).toMatch(/^\d+:retrochat$/);
    expect(servers[0].credential).toMatch(/^[A-Za-z0-9+/]+=*$/);
    expect(Number(servers[0].username!.split(':')[0])).toBeGreaterThan(Math.floor(Date.now() / 1000));
  });

  it('includes live TURN for default settings and upgrades old stored presets', async () => {
    const def = await resolveIceServers(defaultServerConfig());
    const allTurn = def.filter(s => String(s.urls).toLowerCase().includes('turn:') || String(s.urls).toLowerCase().includes('turns:'));
    for (const s of allTurn) {
      expect(s.username).toBeTruthy();
      expect(s.credential).toBeTruthy();
    }
    expect(def.some(s => String(s.urls).includes('staticauth.openrelay.metered.ca'))).toBe(true);
    expect(def.some(s => String(s.urls).includes('eu-0.turn.peerjs.com'))).toBe(false);

    const legacy = await resolveIceServers({
      ...defaultServerConfig(),
      iceText: 'stun:stun.l.google.com:19302\nturn:openrelay.metered.ca:443',
      turnUser: 'openrelayproject',
      turnCred: 'openrelayproject',
    });
    expect(legacy.some(s => String(s.urls).includes('staticauth.openrelay.metered.ca'))).toBe(true);
    expect(legacy.some(s => String(s.urls).includes('openrelay.metered.ca:443') && !String(s.urls).includes('staticauth'))).toBe(false);
  });
});
