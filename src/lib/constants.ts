import type { ThemeKey } from './types';

export const APP_VERSION = '1.3.3';
export const PEER_PREFIX = 'retrochat-v1-';
export const LOOPBACK_CODE = 'LOOPBK';
export const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export const THEMES: { key: ThemeKey; label: string; short: string; swatch: string }[] = [
  { key: 'crt-green', label: 'CRT GREEN', short: 'CRT', swatch: '#4af626' },
  { key: 'amber-bbs', label: 'AMBER BBS', short: 'AMBER', swatch: '#ffb000' },
  { key: 'win95', label: 'WIN95 CLASSIC', short: 'WIN95', swatch: '#008080' },
  { key: 'win31', label: 'WIN 3.1 TEAL', short: 'WIN3.1', swatch: '#008080' },
  { key: 'mac-system7', label: 'MAC SYSTEM 7', short: 'SYS7', swatch: '#111111' },
  { key: 'mac-platinum', label: 'MAC PLATINUM', short: 'PLAT', swatch: '#3366cc' },
  { key: 'amiga-workbench', label: 'AMIGA WORKBENCH', short: 'AMIGA', swatch: '#ff8000' },
  { key: 'dos-blue', label: 'DOS BLUE', short: 'DOS', swatch: '#0000aa' },
  { key: 'gameboy-lcd', label: 'GAMEBOY LCD', short: 'GB', swatch: '#9bbc0f' },
  { key: 'dark', label: 'DARK', short: 'DARK', swatch: '#58a6ff' },
  { key: 'white', label: 'WHITE', short: 'WHITE', swatch: '#2563eb' },
  { key: 'pink', label: 'PINK', short: 'PINK', swatch: '#ff4fa3' },
  { key: 'purple', label: 'PURPLE', short: 'PURP', swatch: '#b47cff' },
];

/** Themes with 3D beveled desktop-style controls (no CRT scanlines). */
export const BEVEL_THEMES: ThemeKey[] = [
  'win95', 'win31', 'mac-system7', 'mac-platinum',
  'amiga-workbench', 'dos-blue', 'gameboy-lcd',
];

export const THEME_SWATCHES: Record<ThemeKey, string> = Object.fromEntries(
  THEMES.map(t => [t.key, t.swatch]),
) as Record<ThemeKey, string>;

export const ASCII_EMOTICONS = [
  // Classic ASCII & terminal tags
  ':)', ':(', ';)', ':P', ':D', 'XD', 'B)', 'o_O', 'O_O', '@_@',
  '(^_^)', '(>_<)', '(-_-)', '(T_T)', '(¬_¬)', '(⊙_⊙)', '(•_•)', '(≧▽≦)',
  '¯\\_(ツ)_/¯', '(╯°□°）╯︵ ┻━┻', '┬─┬ノ( º _ ºノ)', '( ͡° ͜ʖ ͡°)', '(づ｡◕‿‿◕｡)づ',
  'ヽ(´▽｀)/', '>:(', '<3', '<(*)', '(*_*)', '>>--►', 'o/', '\\o/', '¿?!¡',
  '[OK]', '[ACK]', '[HI]', '[BYE]', '[AFK]', '[BRB]', '[LOL]', '[OMG]', '[SOS]',
  '***', '///', '===',
  // Unicode emojis
  '👍', '👎', '👏', '🙏', '🤝', '❤️', '💙', '🔥', '✨', '🎉',
  '💾', '📡', '💻', '🖥️', '⚡', '🚀', '🕹️', '👾', '☕', '🍕',
  '✅', '❌', '⚠️', '🔒', '🔑', '📷', '😀', '😂', '😍', '🤔', '😎', '😭', '😱', '🥳', '💀',
];

export const DEFAULT_ICE_TEXT = [
  'stun:stun.l.google.com:19302',
  'stun:stun1.l.google.com:19302',
  'stun:stun.cloudflare.com:3478',
].join('\n');

// Free static-auth TURN relay (Metered Open Relay) for restrictive NAT / firewalls.
// WebRTC DataChannel traffic remains DTLS-encrypted end-to-end through the relay.
// HMAC credentials are generated locally in turn.ts (username 'AUTO' triggers this).
export const PUBLIC_TURN_ICE_TEXT = [
  DEFAULT_ICE_TEXT,
  'turn:staticauth.openrelay.metered.ca:80',
  'turn:staticauth.openrelay.metered.ca:443',
  'turns:staticauth.openrelay.metered.ca:443?transport=tcp',
].join('\n');
export const PUBLIC_TURN_USER = 'AUTO';
export const PUBLIC_TURN_CRED = 'AUTO';
export const MAX_CONTACTS = 40;
export const MAX_HISTORY_PER_THREAD = 300;
export const MAX_IMAGES_PER_THREAD = 8;
export const IMAGE_MAX_DIM = 1024;
export const IMAGE_MAX_CHARS = 700000;
export const CHUNK_SIZE = 10000;
export const MAX_IMAGE_CHUNKS = 80;
export const MAX_AUTO_RETRIES = 6;
export const HANDSHAKE_TIMEOUT = 8000;
export const SIGNALING_TIMEOUT = 12000;
export const CONNECTION_TIMEOUT = 45000;
export const TYPING_TIMEOUT = 3000;
export const TYPING_THROTTLE = 1500;
