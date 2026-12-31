import { useEffect, useState, type FormEvent } from 'react';
import { LOOPBACK_CODE, THEME_SWATCHES } from '../lib/constants';
import type { ConnStatus, Contact, MyStatus } from '../lib/types';

interface SidebarProps {
  open: boolean;
  myCode: string;
  myNick: string;
  channelKey: string;
  myStatus: MyStatus;
  myStatusLabel: string;
  connStatus: Record<string, ConnStatus>;
  verified: Record<string, boolean>;
  contacts: Record<string, Contact>;
  activeCode: string;
  participantThemes: Record<string, string>;
  feedback: { text: string; isError: boolean } | null;
  onCopyCode: () => void;
  onRegenCode: () => void;
  onSaveNick: (nick: string) => void;
  onSaveKey: (key: string) => void;
  onConnect: (code: string) => void;
  onSelectThread: (code: string) => void;
  onResetIdentity: () => void;
  onOpenServer: () => void;
  onOpenVercel: () => void;
  onClose: () => void;
}

const STATUS_DOT: Record<MyStatus, string> = {
  INIT: 'status-connecting',
  ONLINE: 'status-online',
  OFFLINE: 'status-offline',
  ERROR: 'status-error',
};

export function Sidebar({
  open, myCode, myNick, channelKey, myStatus, myStatusLabel, connStatus,
  verified, contacts, activeCode, participantThemes, feedback,
  onCopyCode, onRegenCode, onSaveNick, onSaveKey, onConnect, onSelectThread,
  onResetIdentity, onOpenServer, onOpenVercel, onClose,
}: SidebarProps) {
  const [nick, setNick] = useState(myNick);
  const [key, setKey] = useState(channelKey);
  const [peerCode, setPeerCode] = useState('');

  useEffect(() => setNick(myNick), [myNick]);
  useEffect(() => setKey(channelKey), [channelKey]);

  const contactCodes = Object.keys(contacts).sort((a, b) => {
    if (a === LOOPBACK_CODE && b === LOOPBACK_CODE) return 0;
    if (a === LOOPBACK_CODE) return -1;
    if (b === LOOPBACK_CODE) return 1;
    return (contacts[b].lastTs || 0) - (contacts[a].lastTs || 0);
  });

  const activeP2P = contactCodes.filter(c =>
    c !== LOOPBACK_CODE && connStatus[c] === 'connected').length;

  const submitConnect = (e: FormEvent) => {
    e.preventDefault();
    onConnect(peerCode);
    setPeerCode('');
  };

  return (
    <aside className={`retro-panel sidebar${open ? ' open' : ''}`} aria-label="Sidebar">
      <section className="sidebar-section">
        <div className="row justify-between" style={{ marginBottom: '0.5rem' }}>
          <span className="section-title">:: MY NODE ::</span>
          <div className="row gap-xs">
            <span
              className="row gap-xs text-small bold"
              style={{ padding: '2px 6px', border: '1px solid var(--border)', background: 'var(--bg-input)' }}
            >
              <span className={`status-dot ${STATUS_DOT[myStatus]}`} />
              {myStatusLabel}
            </span>
            <button type="button" className="retro-btn btn-xs small-only" onClick={onClose} title="Close menu" aria-label="Close menu">✕</button>
          </div>
        </div>

        <div className="row gap-xs" style={{ marginBottom: '0.5rem' }}>
          <div
            className="retro-input flex-1 text-center font-display text-glow bold"
            style={{ padding: '0.25rem 0', fontSize: '1.875rem', letterSpacing: '0.22em' }}
            title="Your 6-character node code"
          >
            {myCode}
          </div>
          <button type="button" className="retro-btn btn-xs" style={{ padding: '0.5rem 0.625rem' }} onClick={onCopyCode} title="Copy node code">COPY</button>
          <button type="button" className="retro-btn btn-xs" style={{ padding: '0.5rem 0.5rem' }} onClick={onRegenCode} title="Generate new code">↻</button>
        </div>

        <div className="row gap-xs" style={{ marginBottom: '0.5rem' }}>
          <label htmlFor="input-nickname" className="label shrink-0" style={{ width: 52 }}>HANDLE:</label>
          <input
            id="input-nickname"
            className="retro-input flex-1 text-xs"
            style={{ padding: '0.25rem 0.5rem', textTransform: 'uppercase' }}
            maxLength={18}
            placeholder="ANON"
            value={nick}
            onChange={e => setNick(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); onSaveNick(nick); } }}
          />
          <button type="button" className="retro-btn btn-xs" onClick={() => onSaveNick(nick)}>SET</button>
        </div>

        <div className="row gap-xs">
          <label htmlFor="input-channel-key" className="label shrink-0" style={{ width: 52 }} title="Shared secret both peers must enter to verify each other">KEY:</label>
          <input
            id="input-channel-key"
            type="password"
            className="retro-input flex-1 text-xs"
            style={{ padding: '0.25rem 0.5rem' }}
            maxLength={64}
            autoComplete="off"
            spellCheck={false}
            placeholder="SHARED VERIFY KEY"
            value={key}
            onChange={e => setKey(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); onSaveKey(key); } }}
          />
          <button type="button" className="retro-btn btn-xs" onClick={() => onSaveKey(key)} title="Set or clear shared verification key">SET</button>
        </div>
        <div className="text-tiny dim" style={{ marginTop: 4, lineHeight: 1.3 }}>
          {channelKey ? '🔒 KEY SET — peers must match this key to link' : 'NO KEY — links are unverified (set a shared key)'}
        </div>
      </section>

      <section className="sidebar-section">
        <div className="section-title" style={{ marginBottom: '0.5rem' }}>:: CONNECT TO PEER ::</div>
        <form onSubmit={submitConnect} className="row gap-xs">
          <input
            id="input-peer-code"
            className="retro-input flex-1 bold"
            style={{ padding: '0.375rem 0.5rem', fontSize: '0.875rem', letterSpacing: '0.2em', textAlign: 'center', textTransform: 'uppercase' }}
            maxLength={6}
            placeholder="6-CHAR CODE"
            autoComplete="off"
            spellCheck={false}
            value={peerCode}
            onChange={e => setPeerCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6))}
          />
          <button type="submit" className="retro-btn retro-btn-primary btn-xs" style={{ padding: '0.375rem 0.75rem' }}>LINK</button>
        </form>
        {feedback && (
          <div className="text-small" style={{ marginTop: 6, color: feedback.isError ? 'var(--danger)' : 'var(--text-dim)', lineHeight: 1.3 }}>
            {feedback.text}
          </div>
        )}
      </section>

      <section className="sidebar-contacts">
        <div className="sidebar-contacts-head">
          <span className="section-title">:: CHANNELS ::</span>
          <span className="text-small dim">{activeP2P} P2P LIVE</span>
        </div>
        <div className="contacts-list">
          {contactCodes.map(code => {
            const c = contacts[code];
            const isLoopback = code === LOOPBACK_CODE;
            const status = isLoopback ? 'connected' : (connStatus[code] ?? 'offline');
            const dotClass = status === 'connected' ? 'status-connected'
              : status === 'connecting' ? 'status-connecting'
              : status === 'error' ? 'status-error' : 'status-offline';
            const customTheme = participantThemes[code];
            return (
              <button
                key={code}
                type="button"
                className={`contact-item${code === activeCode ? ' active' : ''}`}
                onClick={() => onSelectThread(code)}
              >
                <div className="row gap-sm" style={{ alignItems: 'flex-start' }}>
                  <span className={`status-dot ${dotClass}`} style={{ marginTop: 6 }} />
                  <div className="flex-1 min-w-0">
                    <div className="row justify-between gap-xs">
                      <span className="text-xs bold truncate row gap-xs">
                        {c.handle || code}
                        {customTheme && THEME_SWATCHES[customTheme as keyof typeof THEME_SWATCHES] && (
                          <span
                            className="theme-swatch"
                            title={`Theme: ${customTheme}`}
                            style={{ background: THEME_SWATCHES[customTheme as keyof typeof THEME_SWATCHES] }}
                          />
                        )}
                        {!isLoopback && verified[code] && status === 'connected' && (
                          <span title="Verified via shared key" style={{ color: '#22c55e', fontSize: 10 }}>🔒</span>
                        )}
                      </span>
                      <span className="text-tiny dim shrink-0">{isLoopback ? 'SYS' : code}</span>
                    </div>
                    <div className="row justify-between gap-xs" style={{ marginTop: 2 }}>
                      <span className="contact-sub truncate">{c.lastMsg || 'No messages yet'}</span>
                      {c.unread > 0 && <span className="unread-badge">{c.unread}</span>}
                    </div>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      <footer className="sidebar-footer">
        <button type="button" className="retro-btn retro-btn-danger flex-1 btn-xs" style={{ padding: '0.375rem 0' }} onClick={onResetIdentity}>
          [!] RESET IDENTITY
        </button>
        <button type="button" className="retro-btn btn-xs small-only" onClick={onOpenServer} title="Server settings">⚙</button>
        <button type="button" className="retro-btn btn-xs small-only" onClick={onOpenVercel} title="Deploy info">▲</button>
      </footer>
    </aside>
  );
}
