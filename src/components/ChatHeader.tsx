import { LOOPBACK_CODE, THEMES } from '../lib/constants';
import type { ConnStatus, Contact, ThemeKey } from '../lib/types';

interface ChatHeaderProps {
  code: string;
  contact: Contact | undefined;
  status: ConnStatus;
  verified: boolean;
  myCode: string;
  participantTheme: ThemeKey | '';
  onParticipantThemeChange: (theme: ThemeKey | '') => void;
  onReconnect: () => void;
  onExport: () => void;
  onClear: () => void;
  onDiagnostics: () => void;
}

const DOT: Record<ConnStatus, string> = {
  connected: 'status-connected',
  connecting: 'status-connecting',
  offline: 'status-offline',
  error: 'status-error',
};

export function ChatHeader({
  code, contact, status, verified, myCode, participantTheme,
  onParticipantThemeChange, onReconnect, onExport, onClear, onDiagnostics,
}: ChatHeaderProps) {
  const isLoopback = code === LOOPBACK_CODE;
  const effectiveStatus: ConnStatus = isLoopback ? 'connected' : status;
  const subtitle = isLoopback
    ? 'Local echo bot — try PING, HELP, TIME, ID'
    : effectiveStatus === 'connected'
      ? 'CONNECTED (P2P WebRTC DataChannel)'
      : effectiveStatus === 'connecting'
        ? 'CONNECTING... Establishing WebRTC link'
        : effectiveStatus === 'error'
          ? 'OFFLINE / ERROR — Peer unreachable (queued messages will retry)'
          : 'OFFLINE — Saved history & queued messages available';

  return (
    <div className="chat-header">
      <div className="chat-header-info">
        <span className={`status-dot ${DOT[effectiveStatus]}`} />
        <div className="min-w-0">
          <div className="row gap-sm" style={{ flexWrap: 'wrap' }}>
            <h2 className="font-display text-glow truncate">{contact?.handle || code}</h2>
            <span className="code-tag">{isLoopback ? 'SYS-BOT' : code}</span>
            {!isLoopback && effectiveStatus === 'connected' && (
              <span
                className={`verify-badge ${verified ? 'verified' : 'unverified'}`}
                title={verified ? 'Shared channel key matched' : 'Set the same KEY on both peers to authenticate each other'}
              >
                {verified ? '🔒 VERIFIED' : '⚠ UNVERIFIED'}
              </span>
            )}
          </div>
          <div className="chat-peer-subtitle truncate">{subtitle}</div>
        </div>
      </div>

      <div className="chat-controls no-scrollbar">
        <select
          className="retro-input btn-xs cursor-pointer"
          value={participantTheme}
          onChange={e => onParticipantThemeChange(e.target.value as ThemeKey | '')}
          title="Theme for this participant"
          aria-label="Participant Theme"
        >
          <option value="">THEME: DEFAULT</option>
          {THEMES.map(t => <option key={t.key} value={t.key}>{t.label}</option>)}
        </select>
        {!isLoopback && effectiveStatus !== 'connected' && effectiveStatus !== 'connecting' && (
          <button type="button" className="retro-btn btn-xs" onClick={onReconnect} title="Reconnect to this peer">↻ RECONNECT</button>
        )}
        <button type="button" className="retro-btn btn-xs" onClick={onExport} title="Download chat log as .TXT">↓ EXPORT .TXT</button>
        <button type="button" className="retro-btn btn-xs" onClick={onDiagnostics} title="WebRTC connection diagnostics">ℹ DIAG</button>
        <button type="button" className="retro-btn retro-btn-danger btn-xs" onClick={onClear} title="Clear active thread">✕ CLEAR</button>
        <span className="text-tiny dim desktop-only" style={{ marginLeft: 4 }}>NODE: {myCode}</span>
      </div>
    </div>
  );
}
