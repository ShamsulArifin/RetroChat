import { useEffect, useState } from 'react';
import {
  DEFAULT_ICE_TEXT, PUBLIC_TURN_CRED, PUBLIC_TURN_ICE_TEXT, PUBLIC_TURN_USER,
} from '../lib/constants';
import { resolveIceServers } from '../lib/ice';
import { testTurnRelay, type RelayTestResult } from '../lib/turn';
import type { ServerConfig } from '../lib/types';
import { Modal } from './Modal';

interface ServerModalProps {
  open: boolean;
  config: ServerConfig;
  onClose: () => void;
  onSave: (config: ServerConfig) => void;
  onReset: () => void;
}

export function ServerModal({ open, config, onClose, onSave, onReset }: ServerModalProps) {
  const [form, setForm] = useState<ServerConfig>(config);
  const [relayResults, setRelayResults] = useState<RelayTestResult[] | null>(null);
  const [testingRelay, setTestingRelay] = useState(false);

  const runRelayTest = async () => {
    setTestingRelay(true);
    setRelayResults(null);
    const servers = await resolveIceServers(form);
    const turnServers = servers.filter(s =>
      String(s.urls).toLowerCase().includes('turn:') || String(s.urls).toLowerCase().includes('turns:'));
    const results = await Promise.all(turnServers.map(s => testTurnRelay(s)));
    setRelayResults(results);
    setTestingRelay(false);
  };

  useEffect(() => { if (open) setForm(config); }, [open, config]);

  const set = <K extends keyof ServerConfig>(key: K, value: ServerConfig[K]) =>
    setForm(prev => ({ ...prev, [key]: value }));

  return (
    <Modal open={open} onClose={onClose} title="⚙ SIGNALING &amp; ICE CONFIG">
      <div className="text-xs" style={{ lineHeight: 1.6 }}>
        <p><strong>MQTT relay</strong> (recommended) uses a public WebSocket MQTT broker only to exchange WebRTC offers — more reliable than the PeerJS cloud broker. <strong>PeerJS cloud</strong> is kept for compatibility with older clients. Chat messages stay DTLS-encrypted peer-to-peer in both modes.</p>

        <div className="field-grid">
          <label>
            <span className="field-label">SIGNALING TRANSPORT</span>
            <select
              className="retro-input field-input cursor-pointer"
              value={form.transport}
              onChange={e => set('transport', e.target.value as 'mqtt' | 'peerjs')}
            >
              <option value="mqtt">MQTT RELAY (RECOMMENDED)</option>
              <option value="peerjs">PEERJS CLOUD / CUSTOM</option>
            </select>
          </label>
          {form.transport === 'mqtt' && (
            <label>
              <span className="field-label">MQTT BROKER URL (WSS)</span>
              <input
                className="retro-input field-input"
                placeholder="wss://broker.hivemq.com:8884/mqtt"
                value={form.mqttUrl}
                onChange={e => set('mqttUrl', e.target.value)}
              />
            </label>
          )}
        </div>

        {form.transport === 'peerjs' && <div className="field-grid" style={{ marginTop: 8 }}>
          <label>
            <span className="field-label">PEERSERVER HOST</span>
            <input className="retro-input field-input" placeholder="blank = PeerJS cloud" value={form.host} onChange={e => set('host', e.target.value)} />
          </label>
          <label>
            <span className="field-label">PORT</span>
            <input className="retro-input field-input" type="number" min={1} max={65535} placeholder="443" value={form.port} onChange={e => set('port', Number(e.target.value) || 443)} />
          </label>
          <label>
            <span className="field-label">PATH</span>
            <input className="retro-input field-input" placeholder="/" value={form.path} onChange={e => set('path', e.target.value)} />
          </label>
          <label className="row gap-xs" style={{ paddingTop: 18 }}>
            <input type="checkbox" checked={form.secure} onChange={e => set('secure', e.target.checked)} />
            <span>SECURE (WSS/HTTPS)</span>
          </label>
        </div>}

        <label className="row gap-xs" style={{ marginTop: 8 }}>
          <input type="checkbox" checked={form.forceRelay} onChange={e => set('forceRelay', e.target.checked)} />
          <span>FORCE TURN RELAY (skip direct P2P — use when ICE stays "checking")</span>
        </label>

        <label style={{ display: 'block', marginTop: 8 }}>
          <span className="field-label">ICE SERVER URLs (comma or newline separated)</span>
          <textarea
            className="retro-input field-input"
            rows={2}
            style={{ resize: 'none' }}
            placeholder={DEFAULT_ICE_TEXT}
            value={form.iceText}
            onChange={e => set('iceText', e.target.value)}
          />
        </label>

        <div className="field-grid" style={{ marginTop: 8 }}>
          <label>
            <span className="field-label">TURN USERNAME (optional)</span>
            <input className="retro-input field-input" value={form.turnUser} onChange={e => set('turnUser', e.target.value)} />
          </label>
          <label>
            <span className="field-label">TURN CREDENTIAL (optional)</span>
            <input className="retro-input field-input" type="password" value={form.turnCred} onChange={e => set('turnCred', e.target.value)} />
          </label>
        </div>
        <p className="text-small dim" style={{ marginTop: 8 }}>
          Multiple free TURN relays are tried automatically (Metered static-auth, Homeway, freeturn.net).
          Chat data stays DTLS-encrypted end-to-end through relays; only connection metadata is exposed.
          Saving restarts your node connection while keeping chat history.
        </p>
        <div style={{ marginTop: 8 }}>
          <button
            type="button"
            className="retro-btn btn-xs"
            style={{ padding: '0.375rem 0.75rem' }}
            disabled={testingRelay}
            onClick={() => void runRelayTest()}
          >
            {testingRelay ? 'TESTING RELAYS...' : '🧪 TEST TURN RELAYS'}
          </button>
          {relayResults && (
            <div className="retro-input code-block" style={{ marginTop: 6, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>
              {relayResults.map(r => `${r.ok ? '✅' : '❌'} ${r.detail} — ${r.server} (${r.elapsedMs}ms)`).join('\n')}
            </div>
          )}
        </div>
      </div>
      <div className="modal-actions" style={{ justifyContent: 'space-between', flexWrap: 'wrap' }}>
        <div className="row gap-xs" style={{ flexWrap: 'wrap' }}>
          <button
            type="button"
            className="retro-btn retro-btn-primary btn-xs"
            style={{ padding: '0.375rem 0.75rem' }}
            onClick={() => setForm(prev => ({
              ...prev,
              host: '',
              iceText: PUBLIC_TURN_ICE_TEXT,
              turnUser: PUBLIC_TURN_USER,
              turnCred: PUBLIC_TURN_CRED,
            }))}
            title="Free public TURN relay (Metered Open Relay) — apply on both peers"
          >
            ⚡ PUBLIC TURN PRESET
          </button>
          <button
            type="button"
            className="retro-btn btn-xs"
            style={{ padding: '0.375rem 0.75rem' }}
            onClick={() => setForm(prev => ({ ...prev, iceText: DEFAULT_ICE_TEXT, turnUser: '', turnCred: '' }))}
          >
            PEERJS DEFAULT
          </button>
        </div>
        <div className="row gap-xs">
          <button type="button" className="retro-btn btn-xs" style={{ padding: '0.375rem 0.75rem' }} onClick={onReset}>DEFAULTS</button>
          <button type="button" className="retro-btn retro-btn-primary btn-xs" style={{ padding: '0.375rem 0.75rem' }} onClick={() => onSave({
            ...form,
            host: form.host.trim(),
            path: form.path.trim() || '/',
            iceText: form.iceText.trim() || DEFAULT_ICE_TEXT,
            turnUser: form.turnUser.trim(),
          })}>SAVE &amp; RESTART</button>
        </div>
      </div>
    </Modal>
  );
}
