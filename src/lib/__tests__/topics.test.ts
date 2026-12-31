import { describe, expect, it } from 'vitest';
import { PEER_PREFIX } from '../constants';
import { signalTopic } from '../topics';

describe('signaling topics', () => {
  it('maps bare codes and full Peer IDs to the same topic', () => {
    expect(signalTopic('CLNBBB')).toBe('retrochat/v1/signal/CLNBBB');
    expect(signalTopic(PEER_PREFIX + 'CLNBBB')).toBe('retrochat/v1/signal/CLNBBB');
    expect(signalTopic('CLNBBB')).toBe(signalTopic(PEER_PREFIX + 'CLNBBB'));
  });
});
