import type { ThemeKey } from './types';

export const PEER_PREFIX = 'retrochat-v1-';
export const LOOPBACK_CODE = 'LOOPBK';
export const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export const THEMES: { key: ThemeKey; label: string; swatch: string }[] = [
  { key: 'crt-green', label: 'CRT GREEN', swatch: '#4af626' },
  { key: 'amber-bbs', label: 'AMBER BBS', swatch: '#ffb000' },
  { key: 'win95', label: 'WIN95 CLASSIC', swatch: '#008080' },
  { key: 'win31', label: 'WIN 3.1 TEAL', swatch: '#008080' },
  { key: 'mac-system7', label: 'MAC SYSTEM 7', swatch: '#111111' },
  { key: 'mac-platinum', label: 'MAC PLATINUM', swatch: '#3366cc' },
  { key: 'amiga-workbench', label: 'AMIGA WORKBENCH', swatch: '#ff8000' },
  { key: 'dos-blue', label: 'DOS BLUE', swatch: '#0000aa' },
  { key: 'gameboy-lcd', label: 'GAMEBOY LCD', swatch: '#9bbc0f' },
  { key: 'dark', label: 'DARK', swatch: '#58a6ff' },
  { key: 'white', label: 'WHITE', swatch: '#2563eb' },
  { key: 'pink', label: 'PINK', swatch: '#ff4fa3' },
  { key: 'purple', label: 'PURPLE', swatch: '#b47cff' },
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
  '¯\\_(ツ)_/¯', '(^_^)', '>:(', '<3', '[OK]', '[ACK]', 'o_O',
  '(╯°□°）╯︵ ┻━┻', '(•_•)', '>>--►',
];

export const DEFAULT_ICE_TEXT = 'stun:stun.l.google.com:19302';
export const MAX_CONTACTS = 40;
export const MAX_HISTORY_PER_THREAD = 300;
export const MAX_IMAGES_PER_THREAD = 8;
export const IMAGE_MAX_DIM = 1024;
export const IMAGE_MAX_CHARS = 700000;
export const CHUNK_SIZE = 10000;
export const MAX_IMAGE_CHUNKS = 80;
export const MAX_AUTO_RETRIES = 6;
export const HANDSHAKE_TIMEOUT = 8000;
export const CONNECTION_TIMEOUT = 15000;
export const TYPING_TIMEOUT = 3000;
export const TYPING_THROTTLE = 1500;
