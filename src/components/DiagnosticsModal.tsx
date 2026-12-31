import { useEffect, useState } from 'react';
import { APP_VERSION } from '../lib/constants';
import { copyText } from '../lib/text';
import type { DiagnosticInfo } from '../lib/types';
import { Modal } from './Modal';

interface DiagnosticsModalProps {
  open: boolean;
  code: string;
  getInfo: (code: string) => Promise<DiagnosticInfo | null>;
  onClose: () => void;
  onToast: (msg: string) => void;
}

export function DiagnosticsModal({ open, code, getInfo, onClose, onToast }: DiagnosticsModalProps) {
  const [info, setInfo] = useState<DiagnosticInfo | null>(null);
  const [loading, setLoading] = useState(false);

  const refresh = () => {
    setLoading(true);
    getInfo(code).then(data => { setInfo(data); setLoading(false); });
  };

  useEffect(() => { if (open) refresh(); }, [open, code]);

  const text = info ? [
    `RETRO.CHAT DIAGNOSTICS v${APP_VERSION} (${code})`,
    `My node: ${localStorage.getItem('retro_chat_id') || '?'}`,
    `Status: ${info.status} | Open: ${info.connOpen} | Verified: ${info.verified}`,
    `Signaling: ${info.signalingState}`,
    `ICE connection: ${info.iceConnectionState}`,
    `ICE gathering: ${info.iceGatheringState}`,
    `Local candidates: ${info.localCandidates.join(', ') || '(none)'}`,
    `Remote candidates: ${info.remoteCandidates.join(', ') || '(none)'}`,
    `Selected pair: ${info.selectedPair || '(none)'}`,
    `ICE servers: ${info.iceServers.join(', ') || '(none)'}`,
    `Transport: ${info.transport} | Broker connected: ${info.brokerConnected}`,
    `UA: ${info.userAgent}`,
  ].join('\n') : 'No connection data';

  return (
    <Modal open={open} onClose={onClose} title="ℹ CONNECTION DIAGNOSTICS">
      <div className="text-xs" style={{ lineHeight: 1.6 }}>
        <p className="dim" style={{ marginBottom: 8 }}>
          Run this on <strong>both</strong> peers while dialing and paste the copied text so the exact
          failing stage (signaling / ICE gathering / TURN relay) can be seen.
        </p>
        <pre className="retro-input code-block" style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', margin: 0 }}>
          {loading ? 'Gathering stats...' : text}
        </pre>
        <div className="modal-actions">
          <button type="button" className="retro-btn btn-xs" style={{ padding: '0.375rem 0.75rem' }} onClick={refresh}>↻ REFRESH</button>
          <button
            type="button"
            className="retro-btn retro-btn-primary btn-xs"
            style={{ padding: '0.375rem 0.75rem' }}
            onClick={() => {
              if (copyText(text)) onToast('Diagnostics copied');
              else onToast('Copy failed — select manually');
            }}
          >
            COPY DIAGNOSTICS
          </button>
        </div>
      </div>
    </Modal>
  );
}
