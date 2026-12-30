import { formatBytes, formatTime } from '../lib/text';
import type { ThreadMessage } from '../lib/types';

interface MessageItemProps {
  msg: ThreadMessage;
  myCode: string;
  myNick: string;
  onViewImage: (msg: Extract<ThreadMessage, { kind: 'image' }>) => void;
  onDownloadImage: (msg: Extract<ThreadMessage, { kind: 'image' }>) => void;
}

export function MessageItem({ msg, myCode, myNick, onViewImage, onDownloadImage }: MessageItemProps) {
  if (msg.sender === 'SYSTEM') {
    return (
      <div className="msg-system">
        <span>*** {'text' in msg ? msg.text : ''} ({formatTime(msg.ts)}) ***</span>
      </div>
    );
  }

  const isMe = msg.sender === myCode;
  const nick = isMe ? myNick : (msg.senderNick || msg.sender);
  const statusLabel = isMe
    ? msg.status === 'delivered' ? '[ACK]'
      : msg.status === 'sent' ? '[SENT]'
        : msg.status === 'queued' ? '[QUEUED]' : '[...]'
    : '';

  let body;
  if (msg.kind === 'image') {
    body = msg.imgData ? (
      <div className="img-wrap">
        <img
          src={msg.imgData}
          alt={msg.fileName}
          className="chat-image"
          onClick={() => onViewImage(msg)}
          title="Click to view full size"
        />
        <div className="img-meta">{msg.fileName} · {formatBytes(msg.size)}</div>
        <div className="img-actions">
          <button type="button" className="retro-btn btn-xs text-tiny" onClick={() => onDownloadImage(msg)}>
            ↓ DOWNLOAD
          </button>
          <button type="button" className="retro-btn btn-xs text-tiny" onClick={() => onViewImage(msg)}>
            ⤢ VIEW FULL
          </button>
        </div>
      </div>
    ) : (
      <div className="text-small muted">[IMAGE DATA CLEARED — {msg.fileName} · {formatBytes(msg.size)}]</div>
    );
  } else {
    body = <div className="msg-text">{msg.text}</div>;
  }

  return (
    <div className={`msg-row ${isMe ? 'me' : 'peer'}`}>
      <div className="msg-bubble">
        <div className="msg-meta">
          <span className="bold">{isMe ? '>' : '<'} {nick}</span>
          <span>{formatTime(msg.ts)} {statusLabel}</span>
        </div>
        {body}
      </div>
    </div>
  );
}
