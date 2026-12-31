import { PEER_PREFIX } from './constants';

export const SIGNAL_TOPIC_PREFIX = 'retrochat/v1/signal/';

/** Normalizes both bare codes and full Peer IDs to the same signaling topic. */
export function signalTopic(codeOrPeerId: string): string {
  const bare = codeOrPeerId.startsWith(PEER_PREFIX)
    ? codeOrPeerId.slice(PEER_PREFIX.length)
    : codeOrPeerId;
  return `${SIGNAL_TOPIC_PREFIX}${bare}`;
}
