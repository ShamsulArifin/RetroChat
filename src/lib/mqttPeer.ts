import { connect, type MqttClient } from 'mqtt';
import { signalTopic } from './topics';
import type { DataConnectionLike, PeerLike } from './types';
const DEFAULT_MQTT_URL = 'wss://broker.hivemq.com:8884/mqtt';

type Signal =
  | { v: 1; from: string; to: string; cid: string; type: 'offer'; sdp: RTCSessionDescriptionInit; metadata?: unknown }
  | { v: 1; from: string; to: string; cid: string; type: 'answer'; sdp: RTCSessionDescriptionInit }
  | { v: 1; from: string; to: string; cid: string; type: 'candidate'; candidate: RTCIceCandidateInit }
  | { v: 1; from: string; to: string; cid: string; type: 'bye' };

type Handler = (...args: any[]) => void;

class Emitter {
  private handlers = new Map<string, Set<Handler>>();
  on(event: string, fn: Handler): this {
    if (!this.handlers.has(event)) this.handlers.set(event, new Set());
    this.handlers.get(event)!.add(fn);
    return this;
  }
  emit(event: string, ...args: any[]): void {
    this.handlers.get(event)?.forEach(fn => {
      try { fn(...args); } catch (err) { console.error('Emitter handler error:', err); }
    });
  }
  clear(): void { this.handlers.clear(); }
}

class MqttDataConnection extends Emitter implements DataConnectionLike {
  readonly peerConnection: RTCPeerConnection;
  readonly peer: string;
  readonly cid: string;
  readonly metadata?: unknown;
  open = false;
  private dc: RTCDataChannel | null = null;
  private closed = false;
  private pendingCandidates: RTCIceCandidateInit[] = [];
  private remoteDescriptionSet = false;

  constructor(
    peer: string,
    cid: string,
    private readonly publish: (signal: Signal) => void,
    iceConfig: RTCConfiguration,
    initiator: boolean,
    metadata?: unknown,
    offerSdp?: RTCSessionDescriptionInit,
  ) {
    super();
    this.peer = peer;
    this.cid = cid;
    this.metadata = metadata;
    const pc = new RTCPeerConnection(iceConfig);
    this.peerConnection = pc;

    pc.onicecandidate = e => {
      if (e.candidate) this.publish({ v: 1, from: '', to: peer, cid, type: 'candidate', candidate: e.candidate.toJSON() });
    };
    pc.oniceconnectionstatechange = () => {
      if (pc.iceConnectionState === 'failed' && !this.closed) {
        this.emit('error', new Error('ICE negotiation failed'));
        this.close();
      }
    };

    if (initiator) {
      this.bindChannel(pc.createDataChannel('retrochat', { ordered: true }));
      void (async () => {
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        this.publish({ v: 1, from: '', to: peer, cid, type: 'offer', sdp: pc.localDescription!.toJSON(), metadata });
      })().catch(err => {
        this.emit('error', err);
        this.close();
      });
    } else {
      pc.ondatachannel = e => this.bindChannel(e.channel);
      void (async () => {
        await pc.setRemoteDescription(offerSdp!);
        this.remoteDescriptionSet = true;
        await this.flushCandidates();
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        this.publish({ v: 1, from: '', to: peer, cid, type: 'answer', sdp: pc.localDescription!.toJSON() });
      })().catch(err => {
        this.emit('error', err);
        this.close();
      });
    }
  }

  private bindChannel(dc: RTCDataChannel): void {
    this.dc = dc;
    dc.onopen = () => {
      this.open = true;
      this.emit('open');
    };
    dc.onmessage = e => {
      try {
        this.emit('data', JSON.parse(String(e.data)));
      } catch (err) {
        console.warn('Invalid DataChannel payload:', err);
      }
    };
    dc.onclose = () => this.finalizeClose();
    dc.onerror = () => this.emit('error', new Error('DataChannel error'));
  }

  handleSignal(signal: Signal): void {
    if (this.closed) return;
    if (signal.type === 'answer') {
      void this.peerConnection.setRemoteDescription(signal.sdp)
        .then(() => { this.remoteDescriptionSet = true; return this.flushCandidates(); })
        .catch(err => { this.emit('error', err); this.close(); });
    } else if (signal.type === 'candidate') {
      if (this.remoteDescriptionSet) {
        void this.peerConnection.addIceCandidate(signal.candidate).catch(() => {});
      } else {
        this.pendingCandidates.push(signal.candidate);
      }
    } else if (signal.type === 'bye') {
      this.close();
    }
  }

  private async flushCandidates(): Promise<void> {
    const pending = this.pendingCandidates.splice(0);
    for (const c of pending) {
      try { await this.peerConnection.addIceCandidate(c); } catch { /* stale candidate */ }
    }
  }

  send(data: unknown): void {
    if (!this.dc || this.dc.readyState !== 'open') throw new Error('DataChannel is not open');
    this.dc.send(JSON.stringify(data));
  }

  close(): void {
    if (this.closed) return;
    this.publish({ v: 1, from: '', to: this.peer, cid: this.cid, type: 'bye' });
    this.finalizeClose();
  }

  private finalizeClose(): void {
    if (this.closed) return;
    this.closed = true;
    this.open = false;
    try { this.dc?.close(); } catch { /* ignore */ }
    try { this.peerConnection.close(); } catch { /* ignore */ }
    this.emit('close');
    this.clear();
  }
}

export interface MqttPeerOptions {
  iceConfig: RTCConfiguration;
  mqttUrl?: string;
}

/**
 * PeerJS-compatible signaling shim over MQTT/WebSocket (HiveMQ public broker by
 * default). Used as the primary transport because 0.peerjs.com frequently drops
 * connection offers between peers. All chat payloads still travel directly over
 * DTLS-encrypted WebRTC DataChannels; the broker only sees SDP/ICE signaling.
 */
export class MqttPeer extends Emitter implements PeerLike {
  readonly id: string;
  destroyed = false;
  private client: MqttClient;
  private conns = new Map<string, MqttDataConnection>();
  private url: string;

  constructor(id: string, options: MqttPeerOptions) {
    super();
    this.id = id;
    this.iceConfig = options.iceConfig;
    this.url = options.mqttUrl || DEFAULT_MQTT_URL;
    this.client = connect(this.url, {
      clientId: `retrochat-${id}-${Math.random().toString(36).slice(2, 8)}`,
      clean: true,
      reconnectPeriod: 2500,
      connectTimeout: 10000,
      keepalive: 30,
    });

    this.client.on('connect', () => {
      this.client.subscribe(signalTopic(id), { qos: 0 }, err => {
        if (err) this.emit('error', { type: 'server-error', message: err.message });
        else this.emit('open');
      });
    });
    this.client.on('message', (topic, payload) => this.onMessage(topic, payload));
    this.client.on('close', () => this.emit('disconnected'));
    this.client.on('offline', () => this.emit('disconnected'));
    this.client.on('error', err => this.emit('error', { type: 'network', message: err.message }));
    this.client.on('reconnect', () => this.emit('open'));
  }

  private publishSignal(signal: Signal): void {
    const topic = signalTopic(signal.to);
    console.debug('[RETRO MQTT] publish', topic, signal.type, 'connected=', this.client.connected);
    if (!this.client.connected) return;
    this.client.publish(topic, JSON.stringify(signal), { qos: 0 });
  }

  private onMessage(topic: string, payload: Uint8Array): void {
    if (topic !== signalTopic(this.id)) return;
    console.debug('[RETRO MQTT] received', topic);
    let signal: Signal;
    try { signal = JSON.parse(payload.toString()) as Signal; } catch { return; }
    if (!signal || signal.v !== 1 || signal.to !== this.id || !signal.from || !signal.cid) return;

    if (signal.type === 'offer') {
      if (this.conns.has(signal.cid)) return;
      const conn = new MqttDataConnection(
        signal.from, signal.cid, s => this.publishSignal({ ...s, from: this.id }),
        this.iceConfig, false, undefined, signal.sdp,
      );
      this.conns.set(signal.cid, conn);
      conn.on('close', () => this.conns.delete(signal.cid));
      this.emit('connection', conn);
      return;
    }
    const conn = this.conns.get(signal.cid);
    if (conn) conn.handleSignal(signal);
  }

  private iceConfig: RTCConfiguration;

  connect(remoteId: string, options?: { reliable?: boolean; metadata?: unknown }): DataConnectionLike {
    const cid = Math.random().toString(36).slice(2, 10);
    const conn = new MqttDataConnection(
      remoteId, cid, s => this.publishSignal({ ...s, from: this.id }),
      this.iceConfig, true, options?.metadata,
    );
    this.conns.set(cid, conn);
    conn.on('close', () => this.conns.delete(cid));
    return conn;
  }

  setIceConfig(config: RTCConfiguration): void {
    this.iceConfig = config;
  }

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    this.conns.forEach(c => c.close());
    this.conns.clear();
    try { this.client.end(true); } catch { /* ignore */ }
    this.clear();
  }

  reconnect(): void {
    try { this.client.reconnect(); } catch { /* ignore */ }
  }
}
