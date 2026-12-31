# RETRO.CHAT — P2P Terminal Messenger

A retro-styled, serverless browser messenger built with **Vite + React + TypeScript** and **PeerJS (WebRTC DataChannels)**. Messages and images go directly peer-to-peer; no chat server or database is involved.

## Quick start

```bash
npm install
npm run dev       # local dev server
npm test          # unit tests (Vitest)
npm run build     # typecheck + production bundle in dist/
npm run preview   # preview the production bundle
```

Deploy `dist/` to Vercel, Netlify, or GitHub Pages (Vite preset, build `npm run build`, output `dist`). `base: './'` makes the bundle path-independent.

## Features

- **6-character node codes** (`retrochat-v1-XXXXXX`) for direct P2P dialing, plus a built-in `LOOPBACK` echo bot (`PING`, `HELP`, `TIME`, `ID`, image echo).
- **Shared-key verification (`KEY`)**: both peers enter the same passphrase; a session-bound SHA-256 digest (nonces + sorted node codes) authenticates the link before any messages flow. Links without a key are clearly marked `UNVERIFIED`.
- **Offline queue**: messages and images sent while a peer is offline are stored locally as `[QUEUED]` and automatically flushed when the link opens. Undelivered sent messages revert to queued on disconnect. Known contacts auto-reconnect with capped backoff.
- **Image sharing**: `🖼 IMG` compresses images (≤1024px JPEG) and sends them in DataChannel-safe chunks; recipients get a thumbnail, **↓ DOWNLOAD**, and **⤢ VIEW FULL** lightbox. Old image payloads are trimmed from `localStorage` under quota pressure.
- **13 themes**: CRT Green, Amber BBS, Win95 Classic, Win 3.1 Teal, Mac System 7, Mac Platinum, Amiga Workbench, DOS Blue, Gameboy LCD, Dark, White, Pink, Purple — plus per-participant theme overrides, CRT scanlines, and Web Audio chiptune SFX.
- **Reliable signaling & ICE (`⚙ SERVER`)**: defaults to a public MQTT-over-WebSocket relay for offer/answer exchange (avoids the flaky PeerJS cloud broker); can switch to PeerJS cloud / self-hosted `PeerServer` for compatibility, and configure custom STUN/TURN URLs and credentials. Chat payloads always travel directly over DTLS-encrypted WebRTC DataChannels.
- **Mobile-first layout**: dynamic viewport height sync (`--app-height` + `visualViewport`), notch/safe-area padding, keyboard-aware resizing, horizontally scrollable control strips, and compact landscape mode.
- **Local persistence**: identity, handle, shared key, server config, contacts (capped at 40, oldest pruned), and up to 300 messages per thread in `localStorage`. `.TXT` log export.

## Project layout

```
src/
  App.tsx                 # UI state, persistence, event wiring
  components/             # Header, Sidebar, ChatHeader, MessageList, Composer, modals
  lib/
    peer.ts               # RetroPeerManager: PeerJS lifecycle, handshake, queue, chunking, auto-retry
    crypto.ts             # SHA-256 (Web Crypto + pure-JS fallback), nonces, verification digest
    image.ts              # Compression, chunking, reassembly
    storage.ts            # localStorage load/save, quota trimming, contact pruning
    sound.ts, text.ts, viewport.ts, constants.ts, types.ts
  styles/                 # themes.css, app.css (no external CSS framework)
  lib/__tests__/          # Vitest unit tests
```

## Wire protocol (DataChannel JSON)

`hello` → `verify` → `msg` / `typing` / `img-start` + `img-chunk`* / `ack`. Every packet carries an optional `code` field for sender validation (kept optional for compatibility with the original single-file client). Images are chunked into 10,000-char base64 slices, max 80 chunks (~700 KB of data URL).
