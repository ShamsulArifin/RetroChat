import { useEffect, useRef } from 'react';
import { MessageItem } from './MessageItem';
import type { ThreadMessage } from '../lib/types';

interface MessageListProps {
  code: string;
  messages: ThreadMessage[];
  myCode: string;
  myNick: string;
  onViewImage: (msg: Extract<ThreadMessage, { kind: 'image' }>) => void;
  onDownloadImage: (msg: Extract<ThreadMessage, { kind: 'image' }>) => void;
}

export function MessageList({ code, messages, myCode, myNick, onViewImage, onDownloadImage }: MessageListProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const lastCountRef = useRef(0);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    // Always scroll when switching threads or when a new message arrives
    el.scrollTop = el.scrollHeight;
    lastCountRef.current = messages.length;
  }, [code, messages.length]);

  return (
    <div ref={containerRef} className="messages" role="log" aria-live="polite">
      {messages.length === 0 ? (
        <div className="empty-channel">
          <div className="font-display">[ EMPTY CHANNEL ]</div>
          <div className="text-xs">No messages recorded with {code} yet.</div>
        </div>
      ) : messages.map(msg => (
        <div key={msg.id} className="msg-item">
          <MessageItem
            msg={msg}
            myCode={myCode}
            myNick={myNick}
            onViewImage={onViewImage}
            onDownloadImage={onDownloadImage}
          />
        </div>
      ))}
    </div>
  );
}
