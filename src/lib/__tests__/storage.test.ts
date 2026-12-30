import { describe, expect, it } from 'vitest';
import { computePrunedContacts, trimMessageListForQuota } from '../storage';
import type { Contact, ImageMessage, TextMessage } from '../types';

function contact(code: string, lastTs: number): Contact {
  return { code, handle: code, unread: 0, lastMsg: '', lastTs };
}

function text(id: string): TextMessage {
  return { id, sender: 'AAA111', senderNick: 'A', text: id, ts: 1, status: 'delivered' };
}

function image(id: string): ImageMessage {
  return {
    id, sender: 'AAA111', senderNick: 'A', kind: 'image',
    fileName: 'pic.jpg', mime: 'image/jpeg', size: 100,
    imgData: 'data:image/jpeg;base64,' + id, ts: 1, status: 'delivered',
  };
}

describe('contact cap', () => {
  it('prunes oldest unprotected contacts and never LOOPBK', () => {
    const contacts: Record<string, Contact> = {
      LOOPBK: contact('LOOPBK', 0),
      AAA111: contact('AAA111', 10),
      BBB222: contact('BBB222', 20),
      CCC333: contact('CCC333', 30),
      DDD444: contact('DDD444', 40),
    };
    const pruned = computePrunedContacts(contacts, new Set(['CCC333']), 2);
    expect(pruned).toEqual(['AAA111', 'BBB222']);
  });
});

describe('quota trimming', () => {
  it('clears older image payloads first while keeping text messages intact', () => {
    const list = [image('i1'), text('t1'), image('i2'), image('i3')];
    const trimmed = trimMessageListForQuota(list, 1);
    expect(trimmed.map(m => m.id)).toEqual(['i1', 't1', 'i2', 'i3']);
    expect(trimmed[0].kind === 'image' && trimmed[0].imgData).toBeTruthy();
    expect(trimmed[2].kind === 'image' && trimmed[2].imgData).toBe('');
    expect(trimmed[3].kind === 'image' && trimmed[3].imgData).toBe('');
    expect(trimmed[2].kind === 'image' && trimmed[2].expired).toBe(true);
  });

  it('can strip all image payloads on hard quota failure', () => {
    const trimmed = trimMessageListForQuota([image('i1'), text('t1')], 8, true);
    expect(trimmed[0].kind === 'image' && trimmed[0].imgData).toBe('');
    expect(trimmed[1]).toEqual(text('t1'));
  });
});
