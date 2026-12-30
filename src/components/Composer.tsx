import { useRef, useState, type ChangeEvent, type FormEvent, type KeyboardEvent } from 'react';
import { ASCII_EMOTICONS, LOOPBACK_CODE, TYPING_THROTTLE } from '../lib/constants';
import { SFX } from '../lib/sound';

interface ComposerProps {
  activeCode: string;
  onSendText: (text: string) => void;
  onSendImage: (file: File) => void;
  onTyping: (isTyping: boolean) => void;
}

export function Composer({ activeCode, onSendText, onSendImage, onTyping }: ComposerProps) {
  const [text, setText] = useState('');
  const [showAscii, setShowAscii] = useState(false);
  const lastTypingSentAt = useRef(0);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const autoGrow = (node: HTMLTextAreaElement) => {
    node.style.height = 'auto';
    node.style.height = `${Math.min(node.scrollHeight, 112)}px`;
  };

  const submit = () => {
    const value = text.trim();
    if (!value) return;
    onSendText(text);
    setText('');
    if (inputRef.current) inputRef.current.style.height = 'auto';
    lastTypingSentAt.current = 0;
    if (activeCode !== LOOPBACK_CODE) onTyping(false);
    inputRef.current?.focus();
  };

  const onFormSubmit = (e: FormEvent) => {
    e.preventDefault();
    submit();
  };

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      submit();
    } else if (e.key.length === 1) {
      SFX.key();
    }
  };

  const onInput = (e: ChangeEvent<HTMLTextAreaElement>) => {
    const value = e.target.value;
    setText(value);
    autoGrow(e.target);
    const now = Date.now();
    if (activeCode !== LOOPBACK_CODE && now - lastTypingSentAt.current > TYPING_THROTTLE) {
      lastTypingSentAt.current = now;
      onTyping(value.length > 0);
    }
  };

  const onFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (file) onSendImage(file);
  };

  return (
    <>
      {showAscii && (
        <div className="ascii-picker">
          {ASCII_EMOTICONS.map(emo => (
            <button
              key={emo}
              type="button"
              className="retro-btn btn-xs text-xs"
              onClick={() => {
                setText(prev => prev + (prev && !prev.endsWith(' ') ? ' ' : '') + emo);
                inputRef.current?.focus();
                SFX.key();
              }}
            >
              {emo}
            </button>
          ))}
        </div>
      )}
      <form className="composer" onSubmit={onFormSubmit}>
        <button
          type="button"
          className="retro-btn btn-xs shrink-0"
          style={{ padding: '0.5rem 0.625rem' }}
          onClick={() => setShowAscii(v => !v)}
          title="Quick ASCII Emoticons"
        >
          ^_^
        </button>
        <button
          type="button"
          className="retro-btn btn-xs shrink-0"
          style={{ padding: '0.5rem 0.625rem' }}
          onClick={() => fileRef.current?.click()}
          title="Send an image (recipient can download it)"
        >
          🖼 IMG
        </button>
        <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={onFileChange} />
        <div className="flex-1 min-w-0">
          <textarea
            ref={inputRef}
            rows={1}
            maxLength={2000}
            placeholder="TYPE MESSAGE... (Enter ↵ send / Shift+Enter ↵ newline)"
            className="retro-input"
            value={text}
            onChange={onInput}
            onKeyDown={onKeyDown}
          />
        </div>
        <button type="submit" className="retro-btn retro-btn-primary btn-xs shrink-0" style={{ padding: '0.5rem 0.75rem' }}>
          SEND ↵
        </button>
      </form>
    </>
  );
}
