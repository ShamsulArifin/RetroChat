import Peer from 'peerjs';
import {
  CHUNK_SIZE, CONNECTION_TIMEOUT, HANDSHAKE_TIMEOUT, LOOPBACK_CODE,
  MAX_AUTO_RETRIES, PEER_PREFIX, SIGNALING_TIMEOUT, TYPING_TIMEOUT,
} from './constants';
import { randomNonce, verifyDigest } from './crypto';
import { buildIceServers, DEFAULT_ICE_SERVERS, useDefaultPeerConfig } from './ice';
import { MqttPeer } from './mqttPeer';
import { imageChunks, reassembleImage, validateChunkCount } from './image';
import { makeId, sanitizePeerCode } from './text';
import type {
  ChatMessage, ConnStatus, DiagnosticInfo, ImageMessage, MyStatus, Packet,
  DataConnectionLike, PeerContext, PeerEvent, PeerLike, TextMessage, ThreadMessage,
} from './types';

interface IncomingImage {
  code: string;
  id: string;
  name: string;
  mime: string;
  size: number;
  ts: number;
  handle: string;
  total: number;
  parts: Record<number, string>;
  received: number;
  timer: ReturnType<typeof setTimeout>;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object';
}

export class RetroPeerManager {
  private peer: PeerLike | null = null;
  private connections = new Map<string, DataConnectionLike>();
  private connStatus = new Map<string, ConnStatus>();
  private myNonces = new Map<string, string>();
  private peerNonces = new Map<string, string>();
  private peerHandles = new Map<string, string>();
  private peerKeyRequired = new Map<string, boolean>();
  private verifyDigests = new Map<string, string>();
  private handshakeDone = new Map<string, boolean>();
  private verified = new Map<string, boolean>();
  private rejectedHandshake = new Map<string, boolean>();
  private handshakeTimers = new Map<string, ReturnType<typeof setTimeout>>();
  private connectionTimers = new Map<string, ReturnType<typeof setTimeout>>();
  private signalingTimers = new Map<string, ReturnType<typeof setTimeout>>();
  private typingTimers = new Map<string, ReturnType<typeof setTimeout>>();
  private incomingImages = new Map<string, IncomingImage>();
  private autoRetry = new Map<string, { attempts: number; timer?: ReturnType<typeof setTimeout> }>();
  private autoBlocked = new Set<string>();
  private dialingCode = '';

  constructor(
    private readonly ctx: PeerContext,
    private readonly emit: (event: PeerEvent) => void,
  ) {}

  getConnStatus(code: string): ConnStatus {
    return this.connStatus.get(code) ?? 'offline';
  }

  getVerified(code: string): boolean {
    return this.verified.get(code) ?? false;
  }

  async getDiagnostics(code: string): Promise<DiagnosticInfo | null> {
    const conn = this.connections.get(code);
    const pc = conn?.peerConnection;
    const local = new Set<string>();
    const remote = new Set<string>();
    let selectedPair = '';
    try {
      const stats = await pc?.getStats?.();
      stats?.forEach(r => {
        const rec = r as RTCStats & { candidateType?: string; protocol?: string; nominated?: boolean; state?: string };
        if (r.type === 'local-candidate' && rec.candidateType) local.add(`${rec.candidateType}/${rec.protocol || '?'}`);
        if (r.type === 'remote-candidate' && rec.candidateType) remote.add(`${rec.candidateType}/${rec.protocol || '?'}`);
        if (r.type === 'candidate-pair' && rec.state === 'succeeded' && rec.nominated) selectedPair = r.id;
      });
    } catch { /* stats optional */ }

    const cfg = this.ctx.getServerConfig();
    const iceServers = (useDefaultPeerConfig(cfg)
      ? DEFAULT_ICE_SERVERS
      : buildIceServers(cfg.iceText, cfg.turnUser, cfg.turnCred))
      .flatMap(s => Array.isArray(s.urls) ? s.urls : [s.urls]);

    return {
      code,
      status: this.connStatus.get(code) ?? 'offline',
      verified: this.verified.get(code) ?? false,
      connOpen: !!conn?.open,
      signalingState: pc?.signalingState ?? 'no connection',
      iceConnectionState: pc?.iceConnectionState ?? 'no connection',
      iceGatheringState: pc?.iceGatheringState ?? 'no connection',
      localCandidates: [...local],
      remoteCandidates: [...remote],
      selectedPair,
      iceServers,
      transport: this.ctx.getServerConfig().transport,
      brokerConnected: Boolean((this.peer as unknown as { client?: { connected?: boolean }; disconnected?: boolean })?.client?.connected)
        || (this.ctx.getServerConfig().transport === 'peerjs' && !this.peer?.disconnected),
      userAgent: navigator.userAgent,
    };
  }

  start(): void {
    this.destroy();
    this.ctx.getContactCodes().forEach(code => {
      if (code !== LOOPBACK_CODE) this.setConnStatus(code, 'offline');
    });

    if (typeof Peer === 'undefined') {
      this.setMyStatus('ERROR', 'OFFLINE/ERROR');
      this.emit({ type: 'feedback', text: 'PeerJS failed to load. Loopback & saved logs still work.', isError: true });
      return;
    }

    const cfg = this.ctx.getServerConfig();
    const host = cfg.host.trim();
    const peerId = PEER_PREFIX + this.ctx.getMyCode();

    this.setMyStatus('INIT', 'CONNECTING...');
    try {
      if (cfg.transport === 'peerjs') {
        // Legacy PeerJS cloud broker option. On default settings, omit `config`
        // entirely so PeerJS uses its built-in DEFAULT_CONFIG (STUN + TURN).
        const options: Record<string, unknown> = { debug: 0 };
        if (!useDefaultPeerConfig(cfg)) {
          options.config = {
            sdpSemantics: 'unified-plan',
            iceServers: buildIceServers(cfg.iceText, cfg.turnUser, cfg.turnCred),
          };
        }
        if (host) {
          options.host = host;
          options.port = Number(cfg.port) || 443;
          options.path = cfg.path.trim() || '/';
          options.secure = cfg.secure !== false;
        }
        this.peer = new Peer(peerId, options) as unknown as PeerLike;
      } else {
        const iceServers = useDefaultPeerConfig(cfg)
          ? DEFAULT_ICE_SERVERS
          : buildIceServers(cfg.iceText, cfg.turnUser, cfg.turnCred);
        this.peer = new MqttPeer(peerId, {
          iceConfig: {
            iceServers,
            ...(cfg.forceRelay ? { iceTransportPolicy: 'relay' as RTCIceTransportPolicy } : {}),
          },
          mqttUrl: cfg.mqttUrl.trim() || undefined,
        });
      }
    } catch (err) {
      this.setMyStatus('ERROR', 'OFFLINE/ERROR');
      this.emit({ type: 'feedback', text: `WebRTC initialization failed: ${(err as Error).message}`, isError: true });
      return;
    }

    this.peer.on('open', () => {
      this.setMyStatus('ONLINE', 'ONLINE');
      this.emit({ type: 'feedback', text: this.ctx.getChannelKey() ? 'ONLINE — shared key active' : 'ONLINE' });
      this.autoDialSavedContacts();
    });

    this.peer.on('connection', conn => {
      const remoteCode = this.extractCode(conn.peer);
      if (!remoteCode || remoteCode === this.ctx.getMyCode()) {
        try { conn.close(); } catch { /* ignore */ }
        return;
      }
      this.attachConnection(conn, remoteCode, false);
    });

    this.peer.on('disconnected', () => {
      this.setMyStatus('OFFLINE', 'DISCONNECTED');
      // Stale DataConnections can't recover after the signaling socket drops
      this.connections.forEach(conn => { try { conn.close(); } catch { /* ignore */ } });
      this.connections.clear();
      this.signalingTimers.forEach(clearTimeout);
      this.signalingTimers.clear();
      setTimeout(() => {
        if (this.peer && !this.peer.destroyed) {
          try { this.peer.reconnect(); } catch { /* ignore */ }
        }
      }, 2500);
    });

    this.peer.on('error', err => {
      console.warn('PeerJS error:', err);
      if (err.type === 'peer-unavailable') {
        const codes = this.dialingCode
          ? [this.dialingCode]
          : [...this.connStatus.entries()].filter(([, s]) => s === 'connecting').map(([c]) => c);
        codes.forEach(code => {
          this.setConnStatus(code, 'error');
          this.autoBlocked.add(code);
          this.resetAutoRetry(code);
        });
        this.emit({
          type: 'feedback',
          text: 'Peer code not found or offline. Queued messages will send when they reconnect.',
          isError: true,
        });
      } else if (err.type === 'unavailable-id') {
        this.setMyStatus('ERROR', 'ID IN USE');
        this.emit({ type: 'feedback', text: 'Node code already active in another tab. Click ↻ to regenerate.', isError: true });
      } else if (err.type === 'network' || err.type === 'server-error' || err.type === 'socket-error') {
        this.setMyStatus('ERROR', 'OFFLINE/ERROR');
        this.emit({
          type: 'feedback',
          text: 'Broker error. Use ⚙ SERVER for a custom PeerServer or check network/TURN settings.',
          isError: true,
        });
      } else {
        this.emit({ type: 'feedback', text: `Connection error: ${err.message || err.type}`, isError: true });
      }
    });
  }

  destroy(): void {
    this.handshakeTimers.forEach(clearTimeout);
    this.handshakeTimers.clear();
    this.connectionTimers.forEach(clearTimeout);
    this.connectionTimers.clear();
    this.signalingTimers.forEach(clearTimeout);
    this.signalingTimers.clear();
    this.typingTimers.forEach(clearTimeout);
    this.typingTimers.clear();
    this.autoRetry.forEach(r => clearTimeout(r.timer));
    this.autoRetry.clear();
    this.incomingImages.forEach(t => clearTimeout(t.timer));
    this.incomingImages.clear();
    this.connections.forEach(conn => { try { conn.close(); } catch { /* ignore */ } });
    this.connections.clear();
    this.connStatus.clear();
    this.myNonces.clear();
    this.peerNonces.clear();
    this.peerHandles.clear();
    this.peerKeyRequired.clear();
    this.verifyDigests.clear();
    this.handshakeDone.clear();
    this.verified.clear();
    this.rejectedHandshake.clear();
    this.autoBlocked.clear();
    this.dialingCode = '';
    if (this.peer) {
      try { this.peer.destroy(); } catch { /* ignore */ }
      this.peer = null;
    }
  }

  closeAllConnections(): void {
    this.connections.forEach(conn => { try { conn.close(); } catch { /* ignore */ } });
    this.autoBlocked.clear();
  }

  private extractCode(peerId: string): string {
    return peerId?.startsWith(PEER_PREFIX) ? peerId.slice(PEER_PREFIX.length).toUpperCase().slice(0, 6) : '';
  }

  private setMyStatus(status: MyStatus, label: string): void {
    this.emit({ type: 'my-status', status, label });
  }

  private setConnStatus(code: string, status: ConnStatus, verified?: boolean): void {
    this.connStatus.set(code, status);
    this.emit({ type: 'conn-status', code, status, verified: verified ?? (this.verified.get(code) ?? false) });
  }

  private resetAutoRetry(code: string): void {
    const rec = this.autoRetry.get(code);
    if (rec) clearTimeout(rec.timer);
    this.autoRetry.delete(code);
  }

  /**
   * Deterministic tie-breaker: only the peer with the lower node code initiates
   * automatic reconnects. When both saved peers auto-dial at once, WebRTC offer
   * glare breaks the DataChannel handshake.
   */
  private shouldInitiate(code: string): boolean {
    return this.ctx.getMyCode() < code;
  }

  private scheduleAutoRetry(code: string, delay: number): void {
    if (code === LOOPBACK_CODE || this.autoBlocked.has(code) || !this.shouldInitiate(code)) return;
    const rec = this.autoRetry.get(code) ?? { attempts: 0 };
    if (rec.attempts >= MAX_AUTO_RETRIES) return;
    clearTimeout(rec.timer);
    rec.timer = setTimeout(() => {
      if (this.connections.get(code)?.open || this.connStatus.get(code) === 'connecting') return;
      rec.attempts++;
      this.connect(code, true);
    }, delay);
    this.autoRetry.set(code, rec);
  }

  private autoDialSavedContacts(): void {
    this.ctx.getContactCodes()
      .filter(c => c !== LOOPBACK_CODE && this.shouldInitiate(c) && !this.autoBlocked.has(c) &&
        !this.connections.get(c)?.open && this.connStatus.get(c) !== 'connecting')
      .forEach((code, i) => this.scheduleAutoRetry(code, 700 + i * 350));
  }

  connect(rawCode: string, isAuto = false): void {
    const code = sanitizePeerCode(rawCode);
    if (code.length !== 6) {
      this.emit({ type: 'feedback', text: 'Please enter a valid 6-character code.', isError: true });
      return;
    }
    if (code === this.ctx.getMyCode()) {
      this.emit({ type: 'feedback', text: 'That is your own code! Use LOOPBACK to self-test.', isError: true });
      return;
    }
    if (code === LOOPBACK_CODE) return; // handled by UI

    if (!isAuto) {
      this.autoBlocked.delete(code);
      this.resetAutoRetry(code);
    } else if (this.autoBlocked.has(code) || !this.shouldInitiate(code)) {
      return;
    }
    if (!this.peer || this.peer.destroyed) {
      this.emit({ type: 'feedback', text: 'Local node offline. Please refresh or check ⚙ SERVER settings.', isError: true });
      return;
    }
    if (this.connections.get(code)?.open) {
      this.emit({ type: 'feedback', text: `Already connected to ${code}.` });
      return;
    }

    this.dialingCode = code;
    this.setConnStatus(code, 'connecting');
    this.emit({ type: 'feedback', text: `Dialing ${code}...` });

    try {
      const conn = this.peer.connect(PEER_PREFIX + code, {
        reliable: true,
        metadata: { outgoing: true, handle: this.ctx.getMyNick() },
      });
      this.attachConnection(conn, code, true);
    } catch (err) {
      this.setConnStatus(code, 'error');
      this.emit({ type: 'feedback', text: `Failed to initiate P2P link: ${(err as Error).message}`, isError: true });
    }
  }

  private clearHandshakeState(code: string): void {
    clearTimeout(this.handshakeTimers.get(code));
    this.handshakeTimers.delete(code);
    this.myNonces.delete(code);
    this.peerNonces.delete(code);
    this.peerHandles.delete(code);
    this.peerKeyRequired.delete(code);
    this.verifyDigests.delete(code);
    this.handshakeDone.set(code, false);
    this.verified.set(code, false);
  }

  private rejectHandshake(code: string, reason: string): void {
    this.rejectedHandshake.set(code, true);
    this.setConnStatus(code, 'error');
    this.autoBlocked.add(code);
    this.resetAutoRetry(code);
    this.clearHandshakeState(code);
    const conn = this.connections.get(code);
    if (conn) { try { conn.close(); } catch { /* ignore */ } }
    this.connections.delete(code);
    this.emit({ type: 'feedback', text: reason, isError: true });
    this.emit({ type: 'handshake-rejected', code, reason });
  }

  private async completeHandshake(code: string): Promise<void> {
    if (this.handshakeDone.get(code) || this.handshakeTimers.has(code)) return;
    const myNonce = this.myNonces.get(code);
    const peerNonce = this.peerNonces.get(code);
    if (!myNonce || !peerNonce) return;

    if (!this.ctx.getChannelKey() && !this.peerKeyRequired.get(code)) {
      this.finishHandshake(code, false, false);
      return;
    }
    const digest = await verifyDigest(
      this.ctx.getChannelKey(), this.ctx.getMyCode(), code, myNonce, peerNonce,
    );
    this.verifyDigests.set(code, digest);
    if (this.handshakeDone.get(code) || this.rejectedHandshake.get(code)) return;
    this.send(code, {
      type: 'verify', code: this.ctx.getMyCode(), digest,
      keyRequired: !!this.ctx.getChannelKey(),
    });
  }

  private finishHandshake(code: string, verified: boolean, isOutgoing: boolean): void {
    if (this.handshakeDone.get(code)) return;
    clearTimeout(this.handshakeTimers.get(code));
    this.handshakeTimers.delete(code);
    this.handshakeDone.set(code, true);
    this.verified.set(code, verified);
    this.peerKeyRequired.set(code, false);
    this.resetAutoRetry(code);
    this.autoBlocked.delete(code);
    this.setConnStatus(code, 'connected', verified);
    this.emit({
      type: 'handshake-done',
      code,
      verified,
      isOutgoing,
      handle: this.peerHandles.get(code) || '',
    });
    this.flushQueued(code);
  }

  private attachConnection(conn: DataConnectionLike, code: string, isOutgoing: boolean): void {
    this.connections.set(code, conn);
    this.setConnStatus(code, 'connecting');
    this.rejectedHandshake.set(code, false);
    this.clearHandshakeState(code);
    this.emit({ type: 'dial', code, isOutgoing });
    clearTimeout(this.signalingTimers.get(code));
    this.signalingTimers.set(code, setTimeout(() => {
      this.signalingTimers.delete(code);
      // If the broker never sent OPEN/OFFER, no RTCPeerConnection is created.
      if (conn.peerConnection || this.handshakeDone.get(code)) return;
      void this.getDiagnostics(code).then(info => {
        if (info) this.emit({ type: 'failure-diagnostics', info });
      });
      this.setConnStatus(code, 'error');
      this.emit({
        type: 'feedback',
        text: `Signaling timed out for ${code} — broker did not complete handshake. Run ℹ DIAG on both peers and share the copied output.`,
        isError: true,
      });
      try { conn.close(); } catch { /* ignore */ }
      this.connections.delete(code);
      const attempts = this.autoRetry.get(code)?.attempts ?? 0;
      this.scheduleAutoRetry(code, Math.min(4000 * Math.pow(2, attempts), 60000));
    }, SIGNALING_TIMEOUT));

    clearTimeout(this.connectionTimers.get(code));
    this.connectionTimers.set(code, setTimeout(async () => {
      this.connectionTimers.delete(code);
      if (this.connStatus.get(code) === 'connected' || this.handshakeDone.get(code)) return;

      const pc = conn.peerConnection;
      let detail = pc
        ? ` (signaling: ${pc.signalingState}, ice: ${pc.iceConnectionState}, gathering: ${pc.iceGatheringState})`
        : '';
      try {
        const stats = await pc?.getStats?.();
        const types = new Set<string>();
        stats?.forEach(r => {
          if (r.type === 'local-candidate' || r.type === 'remote-candidate') {
            const t = (r as RTCStats & { candidateType?: string }).candidateType;
            if (t) types.add(t);
          }
        });
        if (types.size) detail += ` (candidates: ${[...types].join(', ')})`;
      } catch { /* stats optional */ }

      void this.getDiagnostics(code).then(info => {
        if (info) this.emit({ type: 'failure-diagnostics', info });
      });
      this.setConnStatus(code, 'error');
      this.emit({
        type: 'feedback',
        text: `Link failed${detail}. Run ℹ DIAG on both peers and share the copied output. Queued messages will retry.`,
        isError: true,
      });
      try { conn.close(); } catch { /* ignore */ }
      this.connections.delete(code);
      const attempts = this.autoRetry.get(code)?.attempts ?? 0;
      this.scheduleAutoRetry(code, Math.min(8000 * Math.pow(2, attempts), 60000));
    }, CONNECTION_TIMEOUT));

    conn.on('open', () => {
      clearTimeout(this.signalingTimers.get(code));
      this.signalingTimers.delete(code);
      clearTimeout(this.connectionTimers.get(code));
      this.connectionTimers.delete(code);
      if (this.rejectedHandshake.get(code)) return;
      const myKey = this.ctx.getChannelKey();
      this.myNonces.set(code, randomNonce());
      this.verified.set(code, false);

      this.send(code, {
        type: 'hello',
        code: this.ctx.getMyCode(),
        handle: this.ctx.getMyNick(),
        nonce: this.myNonces.get(code)!,
        keyRequired: !!myKey,
      });

      if (!myKey) {
        // Match the original single-file app: connect immediately on DataChannel open
        this.finishHandshake(code, false, isOutgoing);
      } else {
        this.handshakeDone.set(code, false);
        this.handshakeTimers.set(code, setTimeout(() => {
          if (!this.handshakeDone.get(code)) {
            this.rejectHandshake(code, 'Verification timed out — both peers must set the same KEY.');
          }
        }, HANDSHAKE_TIMEOUT));
      }
    });

    conn.on('data', (raw: unknown) => {
      if (!isRecord(raw)) return;
      const packet = raw as unknown as Packet;
      if (packet.code && packet.code !== code) return;

      if (packet.type === 'hello') {
        this.peerNonces.set(code, String(packet.nonce || ''));
        this.peerKeyRequired.set(code, !!packet.keyRequired);
        if (packet.handle) {
          this.peerHandles.set(code, packet.handle);
          this.emit({ type: 'peer-handle', code, handle: packet.handle });
        }
        const myKey = this.ctx.getChannelKey();
        if (myKey && (!packet.keyRequired || !packet.nonce)) {
          this.rejectHandshake(code, 'Peer has no shared KEY — verification failed.');
          return;
        }
        if (myKey || packet.keyRequired) void this.completeHandshake(code);
        return;
      }
      if (packet.type === 'verify') {
        if (!this.ctx.getChannelKey() && !packet.keyRequired) {
          this.finishHandshake(code, false, isOutgoing);
          return;
        }
        void (async () => {
          if (!this.verifyDigests.has(code)) await this.completeHandshake(code);
          if (this.rejectedHandshake.get(code) || this.handshakeDone.get(code)) return;
          if (packet.digest === this.verifyDigests.get(code)) this.finishHandshake(code, true, isOutgoing);
          else this.rejectHandshake(code, 'Channel key mismatch — peer rejected.');
        })();
        return;
      }
      if (!this.handshakeDone.get(code)) return;
      this.handleDataPacket(code, packet);
    });

    conn.on('close', () => {
      clearTimeout(this.connectionTimers.get(code));
      this.connectionTimers.delete(code);
      if (this.rejectedHandshake.get(code)) {
        this.rejectedHandshake.set(code, false);
        return;
      }
      const wasConnected = this.connStatus.get(code) === 'connected';
      this.setConnStatus(code, 'offline');
      this.connections.delete(code);
      this.clearHandshakeState(code);
      this.clearIncomingImagesFor(code);
      clearTimeout(this.typingTimers.get(code));
      this.typingTimers.delete(code);
      this.emit({ type: 'typing', code, isTyping: false });
      this.markUnsentAsQueued(code);
      this.emit({ type: 'conn-closed', code, wasConnected });
      if (wasConnected) {
        const attempts = this.autoRetry.get(code)?.attempts ?? 0;
        this.scheduleAutoRetry(code, Math.min(4000 * Math.pow(2, attempts), 60000));
      }
    });

    conn.on('error', err => {
      console.warn('DataChannel error:', code, err);
      if (this.handshakeDone.get(code)) {
        this.setConnStatus(code, 'error');
        this.markUnsentAsQueued(code);
      }
    });
  }

  private handleDataPacket(code: string, packet: Packet): void {
    switch (packet.type) {
      case 'typing': {
        this.emit({ type: 'typing', code, isTyping: !!packet.isTyping });
        clearTimeout(this.typingTimers.get(code));
        if (packet.isTyping) {
          this.typingTimers.set(code, setTimeout(() => {
            this.emit({ type: 'typing', code, isTyping: false });
          }, TYPING_TIMEOUT));
        }
        break;
      }
      case 'msg': {
        this.emit({ type: 'typing', code, isTyping: false });
        clearTimeout(this.typingTimers.get(code));
        const nick = this.peerHandles.get(code) || packet.handle || '';
        const message: TextMessage = {
          id: packet.id || makeId('msg'),
          sender: code,
          senderNick: nick,
          text: String(packet.text ?? '').slice(0, 2000),
          ts: packet.ts || Date.now(),
          status: 'delivered',
        };
        this.emit({ type: 'message', code, message });
        this.send(code, { type: 'ack', code: this.ctx.getMyCode(), id: message.id });
        break;
      }
      case 'img-start': {
        this.handleImageStart(code, packet);
        break;
      }
      case 'img-chunk': {
        this.handleImageChunk(code, packet);
        break;
      }
      case 'ack': {
        if (packet.id) this.emit({ type: 'ack', code, id: packet.id });
        break;
      }
      default:
        break;
    }
  }

  private handleImageStart(code: string, packet: Extract<Packet, { type: 'img-start' }>): void {
    if (!packet.id || !validateChunkCount(packet.total) || packet.size > 900000) return;
    clearTimeout(this.incomingImages.get(packet.id)?.timer);
    const timer = setTimeout(() => {
      this.incomingImages.delete(packet.id);
      this.emit({ type: 'feedback', text: 'Incoming image transfer timed out.', isError: true });
    }, 30000);
    this.incomingImages.set(packet.id, {
      code,
      id: packet.id,
      name: packet.name,
      mime: packet.mime,
      size: packet.size || 0,
      ts: packet.ts || Date.now(),
      handle: packet.handle || '',
      total: packet.total,
      parts: {},
      received: 0,
      timer,
    });
  }

  private handleImageChunk(code: string, packet: Extract<Packet, { type: 'img-chunk' }>): void {
    const t = this.incomingImages.get(packet.id);
    if (!t || t.code !== code || !Number.isInteger(packet.index) ||
        packet.index < 0 || packet.index >= t.total ||
        typeof packet.data !== 'string' || packet.data.length > CHUNK_SIZE + 100) return;
    if (Object.prototype.hasOwnProperty.call(t.parts, packet.index)) return;
    t.parts[packet.index] = packet.data;
    t.received++;
    if (t.received < t.total) return;

    clearTimeout(t.timer);
    this.incomingImages.delete(packet.id);
    const dataUrl = reassembleImage(t.parts, t.total, t.mime);
    if (!dataUrl) return;
    const message: ImageMessage = {
      id: t.id,
      sender: code,
      senderNick: this.peerHandles.get(code) || t.handle || '',
      kind: 'image',
      fileName: t.name,
      mime: t.mime,
      size: t.size,
      imgData: dataUrl,
      ts: t.ts,
      status: 'delivered',
    };
    this.emit({ type: 'message', code, message });
    this.send(code, { type: 'ack', code: this.ctx.getMyCode(), id: message.id });
  }

  private clearIncomingImagesFor(code: string): void {
    this.incomingImages.forEach((t, id) => {
      if (t.code === code) {
        clearTimeout(t.timer);
        this.incomingImages.delete(id);
      }
    });
  }

  private send(code: string, payload: Packet): boolean {
    const conn = this.connections.get(code);
    if (!conn?.open) return false;
    try {
      conn.send(payload);
      return true;
    } catch (err) {
      console.error('Send error:', err);
      return false;
    }
  }

  sendText(code: string, msg: TextMessage): boolean {
    return this.send(code, {
      type: 'msg', code: this.ctx.getMyCode(), id: msg.id,
      text: msg.text, handle: this.ctx.getMyNick(), ts: msg.ts,
    });
  }

  sendTyping(code: string, isTyping: boolean): boolean {
    return this.send(code, { type: 'typing', code: this.ctx.getMyCode(), isTyping });
  }

  sendImage(code: string, msg: ImageMessage): boolean {
    const chunks = imageChunks(msg.imgData);
    if (!chunks.length || !validateChunkCount(chunks.length)) return false;
    const started = this.send(code, {
      type: 'img-start',
      code: this.ctx.getMyCode(),
      id: msg.id,
      name: msg.fileName,
      mime: msg.mime,
      size: msg.size,
      ts: msg.ts,
      handle: this.ctx.getMyNick(),
      total: chunks.length,
    });
    if (!started) return false;
    for (let i = 0; i < chunks.length; i++) {
      if (!this.send(code, { type: 'img-chunk', code: this.ctx.getMyCode(), id: msg.id, index: i, data: chunks[i] })) {
        return false;
      }
    }
    return true;
  }

  sendMessage(code: string, msg: ChatMessage): boolean {
    return msg.kind === 'image' ? this.sendImage(code, msg) : this.sendText(code, msg);
  }

  private markUnsentAsQueued(code: string): void {
    const list = this.ctx.getMessages(code);
    let changed = false;
    list.forEach(m => {
      if (m.sender === this.ctx.getMyCode() && m.status === 'sent') { m.status = 'queued'; changed = true; }
    });
    if (changed) this.emit({ type: 'messages-updated', code });
  }

  flushQueued(code: string): void {
    const list = this.ctx.getMessages(code);
    let count = 0;
    for (const m of list) {
      if (m.sender !== this.ctx.getMyCode() || m.status !== 'queued') continue;
      if (count >= 20) break;
      if (!this.sendMessage(code, m)) break;
      m.status = 'sent';
      count++;
    }
    if (count) this.emit({ type: 'queued-sent', code, count });
  }
}

export type { ThreadMessage };
