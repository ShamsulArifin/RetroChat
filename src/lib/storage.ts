import {
  DEFAULT_ICE_TEXT, LOOPBACK_CODE, MAX_CONTACTS, MAX_HISTORY_PER_THREAD, MAX_IMAGES_PER_THREAD,
} from './constants';
import { generateCode } from './crypto';
import { sanitizeHandle } from './text';
import type { Contact, ServerConfig, ThemeKey, ThreadMessage } from './types';

export const STORAGE_KEYS = {
  ID: 'retro_chat_id',
  NICK: 'retro_chat_nick',
  KEY: 'retro_chat_channel_key',
  SERVER: 'retro_chat_server',
  THEME: 'retro_chat_theme',
  PARTICIPANT_THEMES: 'retro_chat_participant_themes',
  SCANLINES: 'retro_chat_scanlines',
  SOUND: 'retro_chat_sound',
  CONTACTS: 'retro_chat_contacts',
  MESSAGES_PREFIX: 'retro_chat_msgs_',
} as const;

export interface PersistedState {
  myCode: string;
  myNick: string;
  channelKey: string;
  theme: ThemeKey;
  participantThemes: Record<string, ThemeKey>;
  scanlines: boolean;
  sound: boolean;
  contacts: Record<string, Contact>;
  messages: Record<string, ThreadMessage[]>;
}

export function defaultServerConfig(): ServerConfig {
  return {
    transport: 'mqtt',
    mqttUrl: 'wss://broker.hivemq.com:8884/mqtt',
    forceRelay: false,
    host: '',
    port: 443,
    path: '/',
    secure: true,
    iceText: DEFAULT_ICE_TEXT,
    turnUser: '',
    turnCred: '',
  };
}

export function loadServerConfig(): ServerConfig {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.SERVER);
    return raw ? { ...defaultServerConfig(), ...JSON.parse(raw) } : defaultServerConfig();
  } catch {
    return defaultServerConfig();
  }
}

export function saveServerConfig(cfg: ServerConfig): void {
  try { localStorage.setItem(STORAGE_KEYS.SERVER, JSON.stringify(cfg)); } catch { /* quota */ }
}

/** Drops image payloads from the oldest messages first when localStorage is full. */
export function trimMessageListForQuota(
  list: ThreadMessage[],
  maxImages: number,
  stripAllImages = false,
): ThreadMessage[] {
  let seen = 0;
  return list.map(m => {
    if (m.kind !== 'image' || !m.imgData) return m;
    seen++;
    if (stripAllImages || seen > maxImages) {
      return { ...m, imgData: '', expired: true };
    }
    return m;
  });
}

export function computePrunedContacts(
  contacts: Record<string, Contact>,
  protectedCodes: Set<string>,
  maxContacts = MAX_CONTACTS,
): string[] {
  const all = Object.keys(contacts).filter(c => c !== LOOPBACK_CODE);
  const excess = Math.max(0, all.length - maxContacts);
  if (!excess) return [];
  return all
    .filter(c => !protectedCodes.has(c))
    .sort((a, b) => (contacts[a].lastTs || 0) - (contacts[b].lastTs || 0))
    .slice(0, excess);
}

/** Returns the list to keep in memory (trimmed when storage quota was hit). */
export function saveMessages(code: string, list: ThreadMessage[]): ThreadMessage[] {
  const capped = list.slice(-MAX_HISTORY_PER_THREAD);
  const write = (arr: ThreadMessage[]) =>
    localStorage.setItem(STORAGE_KEYS.MESSAGES_PREFIX + code, JSON.stringify(arr));

  try {
    write(capped);
    return list;
  } catch {
    let trimmed = trimMessageListForQuota(capped, MAX_IMAGES_PER_THREAD);
    try {
      write(trimmed);
    } catch {
      trimmed = trimMessageListForQuota(capped, MAX_IMAGES_PER_THREAD, true);
      try { write(trimmed); } catch { /* storage completely unavailable */ }
    }
    const byId = new Map(trimmed.map(m => [m.id, m]));
    return list.map(m => byId.get(m.id) ?? m);
  }
}

export function loadMessages(code: string): ThreadMessage[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.MESSAGES_PREFIX + code);
    return raw ? JSON.parse(raw) as ThreadMessage[] : [];
  } catch {
    return [];
  }
}

export function loadInitialState(): PersistedState {
  let myCode = '';
  let myNick = 'ANON';
  let channelKey = '';
  let theme: ThemeKey = 'crt-green';
  let participantThemes: Record<string, ThemeKey> = {};
  let scanlines = true;
  let sound = true;
  let contacts: Record<string, Contact> = {};

  try {
    const savedId = localStorage.getItem(STORAGE_KEYS.ID);
    myCode = savedId && /^[A-Z0-9]{6}$/.test(savedId) ? savedId : generateCode(6);
    localStorage.setItem(STORAGE_KEYS.ID, myCode);
    myNick = sanitizeHandle(localStorage.getItem(STORAGE_KEYS.NICK) || 'ANON');
    channelKey = (localStorage.getItem(STORAGE_KEYS.KEY) || '').trim().slice(0, 64);
    theme = (localStorage.getItem(STORAGE_KEYS.THEME) || 'crt-green') as ThemeKey;
    participantThemes = JSON.parse(localStorage.getItem(STORAGE_KEYS.PARTICIPANT_THEMES) || '{}');
    scanlines = localStorage.getItem(STORAGE_KEYS.SCANLINES) !== 'false';
    sound = localStorage.getItem(STORAGE_KEYS.SOUND) !== 'false';
    contacts = JSON.parse(localStorage.getItem(STORAGE_KEYS.CONTACTS) || '{}');
  } catch {
    myCode = generateCode(6);
    contacts = {};
    participantThemes = {};
  }

  if (!contacts[LOOPBACK_CODE]) {
    contacts[LOOPBACK_CODE] = {
      code: LOOPBACK_CODE,
      handle: 'LOOPBACK TEST',
      unread: 0,
      lastMsg: 'System ready. Type to test echo!',
      lastTs: Date.now(),
    };
  }

  // Enforce contact cap on boot before loading message histories
  computePrunedContacts(contacts, new Set([LOOPBACK_CODE])).forEach(code => {
    delete contacts[code];
    delete participantThemes[code];
    try { localStorage.removeItem(STORAGE_KEYS.MESSAGES_PREFIX + code); } catch { /* ignore */ }
  });
  saveContacts(contacts);
  saveParticipantThemes(participantThemes);

  const messages: Record<string, ThreadMessage[]> = {};
  Object.keys(contacts).forEach(code => { messages[code] = loadMessages(code); });

  if (!messages[LOOPBACK_CODE] || messages[LOOPBACK_CODE].length === 0) {
    messages[LOOPBACK_CODE] = [{
      id: 'welcome-1',
      sender: LOOPBACK_CODE,
      senderNick: 'LOOPBACK',
      text: 'WELCOME TO RETRO.CHAT!\nShare your 6-char node code on the left so peers can connect directly via WebRTC.\n\nSend a message or an image here to test echo, typing indicators, sound effects, and localStorage saving.',
      ts: Date.now(),
      status: 'delivered',
    }];
    saveMessages(LOOPBACK_CODE, messages[LOOPBACK_CODE]);
  }

  return { myCode, myNick, channelKey, theme, participantThemes, scanlines, sound, contacts, messages };
}

export function saveContacts(contacts: Record<string, Contact>): void {
  try { localStorage.setItem(STORAGE_KEYS.CONTACTS, JSON.stringify(contacts)); } catch { /* quota */ }
}

export function saveParticipantThemes(themes: Record<string, ThemeKey>): void {
  try { localStorage.setItem(STORAGE_KEYS.PARTICIPANT_THEMES, JSON.stringify(themes)); } catch { /* quota */ }
}

export function clearAllRetroChatData(): void {
  Object.keys(localStorage)
    .filter(k => k.startsWith('retro_chat_'))
    .forEach(k => localStorage.removeItem(k));
}
