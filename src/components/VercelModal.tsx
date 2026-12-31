import { Modal } from './Modal';

interface VercelModalProps {
  open: boolean;
  onClose: () => void;
}

export function VercelModal({ open, onClose }: VercelModalProps) {
  return (
    <Modal open={open} onClose={onClose} title="▲ VERCEL STATIC DEPLOY READY">
      <div className="text-xs" style={{ lineHeight: 1.6 }}>
        <p><strong>RETRO.CHAT</strong> is a Vite + React + TypeScript app that builds to a static <code>dist/</code> folder. PeerJS is bundled — no runtime CDN is required for messaging.</p>
        <div className="retro-input code-block">
          <div className="dim"># Build &amp; deploy via Vercel CLI</div>
          <div>npm install</div>
          <div>npm run build</div>
          <div>npx vercel --prod</div>
        </div>
        <div className="retro-input code-block" style={{ marginTop: 8 }}>
          <div className="dim"># Or GitHub → Vercel</div>
          <div>1. Push this repo to GitHub.</div>
          <div>2. Import it on vercel.com.</div>
          <div>3. Framework: Vite · Build: npm run build · Output: dist</div>
        </div>
        <p>Messaging uses direct WebRTC DataChannels. Signaling defaults to a public MQTT WebSocket relay (more reliable than PeerJS cloud); use <strong>⚙ SERVER</strong> for a custom broker, STUN/TURN relays, or PeerJS compatibility. Chat logs, contacts, keys, and your 6-char node code persist locally in <code>localStorage</code>. Set the same <strong>KEY</strong> on both peers to verify identity.</p>
      </div>
      <div className="modal-actions">
        <button type="button" className="retro-btn retro-btn-primary btn-xs" style={{ padding: '0.375rem 1rem' }} onClick={onClose}>GOT IT [OK]</button>
      </div>
    </Modal>
  );
}
