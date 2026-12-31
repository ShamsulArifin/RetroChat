export type ThemeKey =
  | 'crt-green'
  | 'amber-bbs'
  | 'win95'
  | 'win31'
  | 'mac-system7'
  | 'mac-platinum'
  | 'amiga-workbench'
  | 'dos-blue'
  | 'gameboy-lcd'
  | 'dark'
  | 'white'
  | 'pink'
  | 'purple';

export type MessageStatus = 'sending' | 'sent' | 'delivered' | 'queued';

export interface TextMessage {
  id: string;
  sender: string;
  senderNick: string;
  kind?: 'text';
  text: string;
  ts: number;
  status: MessageStatus;
}

export interface ImageMessage {
  id: string;
  sender: string;
  senderNick: string;
  kind: 'image';
  fileName: string;
  mime: string;
  size: number;
  /** data:image/...;base64,... — may be cleared from persisted history to save quota */
  imgData: string;
  expired?: boolean;
  ts: number;
  status: MessageStatus;
}

export type ChatMessage = TextMessage | ImageMessage;
export type SystemMessage = Omit<TextMessage, 'sender'> & { sender: 'SYSTEM' };
export type ThreadMessage = ChatMessage | SystemMessage;

export interface Contact {
  code: string;
  handle: string;
  unread: number;
  lastMsg: string;
  lastTs: number;
}

export type MyStatus = 'INIT' | 'ONLINE' | 'OFFLINE' | 'ERROR';
export type ConnStatus = 'connecting' | 'connected' | 'offline' | 'error';

export interface ServerConfig {
  transport: 'mqtt' | 'peerjs';
  mqttUrl: string;
  forceRelay: boolean;
  host: string;
  port: number;
  path: string;
  secure: boolean;
  iceText: string;
  turnUser: string;
  turnCred: string;
}

export interface DataConnectionLike {
  peer: string;
  open: boolean;
  metadata?: unknown;
  peerConnection: RTCPeerConnection;
  on(event: string, cb: (...args: any[]) => void): unknown;
  send(data: unknown): void;
  close(): void;
}

export interface PeerLike {
  destroyed: boolean;
  disconnected?: boolean;
  on(event: string, cb: (...args: any[]) => void): unknown;
  connect(id: string, options?: { reliable?: boolean; metadata?: unknown }): DataConnectionLike;
  destroy(): void;
  reconnect(): void;
}

export interface PacketBase {
  /** Sender's 6-char node code. Optional for compatibility with older clients. */
  code?: string;
  handle?: string;
}

export type Packet =
  | (PacketBase & { type: 'hello'; nonce: string; keyRequired: boolean })
  | (PacketBase & { type: 'verify'; digest: string; keyRequired: boolean })
  | (PacketBase & { type: 'msg'; id: string; text: string; ts: number })
  | (PacketBase & { type: 'typing'; isTyping: boolean })
  | (PacketBase & {
      type: 'img-start';
      id: string;
      name: string;
      mime: string;
      size: number;
      ts: number;
      total: number;
    })
  | (PacketBase & { type: 'img-chunk'; id: string; index: number; data: string })
  | (PacketBase & { type: 'ack'; id: string });

export type PeerEvent =
  | { type: 'my-status'; status: MyStatus; label: string }
  | { type: 'feedback'; text: string; isError?: boolean }
  | { type: 'conn-status'; code: string; status: ConnStatus; verified: boolean }
  | { type: 'handshake-done'; code: string; verified: boolean; isOutgoing: boolean; handle: string }
  | { type: 'peer-handle'; code: string; handle: string }
  | { type: 'dial'; code: string; isOutgoing: boolean }
  | { type: 'failure-diagnostics'; info: DiagnosticInfo }
  | { type: 'handshake-rejected'; code: string; reason: string }
  | { type: 'message'; code: string; message: ChatMessage }
  | { type: 'ack'; code: string; id: string }
  | { type: 'typing'; code: string; isTyping: boolean }
  | { type: 'messages-updated'; code: string }
  | { type: 'conn-closed'; code: string; wasConnected: boolean }
  | { type: 'queued-sent'; code: string; count: number };

export interface DiagnosticInfo {
  code: string;
  status: ConnStatus;
  verified: boolean;
  connOpen: boolean;
  signalingState: string;
  iceConnectionState: string;
  iceGatheringState: string;
  localCandidates: string[];
  remoteCandidates: string[];
  selectedPair: string;
  iceServers: string[];
  transport: string;
  brokerConnected: boolean;
  userAgent: string;
}

export interface PeerContext {
  getMyCode(): string;
  getMyNick(): string;
  getChannelKey(): string;
  getServerConfig(): ServerConfig;
  getMessages(code: string): ThreadMessage[];
  getContactCodes(): string[];
}
