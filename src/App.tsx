import { useCallback, useEffect, useRef, useState } from 'react';
import { ChatHeader } from './components/ChatHeader';
import { Composer } from './components/Composer';
import { ConfirmModal } from './components/ConfirmModal';
import { DiagnosticsModal } from './components/DiagnosticsModal';
import { Header } from './components/Header';
import { ImageLightbox } from './components/ImageLightbox';
import { MessageList } from './components/MessageList';
import { ServerModal } from './components/ServerModal';
import { Sidebar } from './components/Sidebar';
import { Toast } from './components/Toast';
import { VercelModal } from './components/VercelModal';
import { BEVEL_THEMES, LOOPBACK_CODE, MAX_HISTORY_PER_THREAD } from './lib/constants';
import { generateCode } from './lib/crypto';
import { compressImageFile } from './lib/image';
import { RetroPeerManager } from './lib/peer';
import { SFX, setSoundEnabled } from './lib/sound';
import {
  clearAllRetroChatData, computePrunedContacts, defaultServerConfig, loadInitialState,
  loadServerConfig, saveContacts, saveMessages, saveParticipantThemes, saveServerConfig,
  STORAGE_KEYS, type PersistedState,
} from './lib/storage';
import { copyText, downloadDataUrl, formatBytes, formatDateTime, makeId, safeFileName, sanitizeHandle } from './lib/text';
import type {
  ConnStatus, Contact, DiagnosticInfo, ImageMessage, MyStatus, PeerContext, PeerEvent,
  ServerConfig, TextMessage, ThemeKey, ThreadMessage,
} from './lib/types';
import { bindViewportSync } from './lib/viewport';

interface ConfirmState {
  title: string;
  body: string;
  onConfirm: () => void;
}

export default function App() {
  const initial = useRef<PersistedState | null>(null);
  if (!initial.current) initial.current = loadInitialState();
  const init = initial.current;

  const [myCode, setMyCode] = useState(init.myCode);
  const [myNick, setMyNick] = useState(init.myNick);
  const [channelKey, setChannelKey] = useState(init.channelKey);
  const [theme, setTheme] = useState<ThemeKey>(init.theme);
  const [participantThemes, setParticipantThemes] = useState<Record<string, ThemeKey>>(init.participantThemes);
  const [scanlines, setScanlines] = useState(init.scanlines);
  const [sound, setSound] = useState(init.sound);
  const [contacts, setContacts] = useState<Record<string, Contact>>(init.contacts);
  const [messages, setMessages] = useState<Record<string, ThreadMessage[]>>(init.messages);
  const [serverConfig, setServerConfig] = useState<ServerConfig>(loadServerConfig);
  const [activeCode, setActiveCode] = useState<string>(LOOPBACK_CODE);

  const [myStatus, setMyStatus] = useState<{ status: MyStatus; label: string }>({ status: 'INIT', label: 'INIT...' });
  const [connStatus, setConnStatus] = useState<Record<string, ConnStatus>>({});
  const [verified, setVerified] = useState<Record<string, boolean>>({});
  const [remoteTyping, setRemoteTyping] = useState<Record<string, boolean>>({});
  const [feedback, setFeedback] = useState<{ text: string; isError: boolean } | null>(null);

  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [lightbox, setLightbox] = useState<ImageMessage | null>(null);
  const [showVercel, setShowVercel] = useState(false);
  const [showServer, setShowServer] = useState(false);
  const [showDiag, setShowDiag] = useState(false);
  const [lastFailureDiag, setLastFailureDiag] = useState<DiagnosticInfo | null>(null);
  const [confirm, setConfirm] = useState<ConfirmState | null>(null);

  const managerRef = useRef<RetroPeerManager | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const stateRef = useRef({
    myCode, myNick, channelKey, contacts, messages, activeCode, serverConfig, connStatus,
  });
  stateRef.current = { myCode, myNick, channelKey, contacts, messages, activeCode, serverConfig, connStatus };

  const showToast = useCallback((msg: string, duration = 2200) => {
    setToast(msg);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), duration);
  }, []);

  const appendMessage = useCallback((code: string, msg: ThreadMessage) => {
    const list = [...(stateRef.current.messages[code] ?? []), msg].slice(-MAX_HISTORY_PER_THREAD);
    const trimmed = saveMessages(code, list);
    stateRef.current.messages[code] = trimmed;
    setMessages(prev => ({ ...prev, [code]: trimmed }));

    const c = stateRef.current.contacts[code];
    if (c) {
      const lastMsg = msg.kind === 'image'
        ? `[IMAGE] ${msg.fileName}`
        : ('text' in msg ? msg.text.replace(/\s+/g, ' ').slice(0, 48) : '');
      const updated: Contact = {
        ...c,
        lastMsg,
        lastTs: msg.ts,
        unread: stateRef.current.activeCode !== code &&
          msg.sender !== stateRef.current.myCode && msg.sender !== 'SYSTEM'
          ? (c.unread || 0) + 1 : c.unread,
      };
      stateRef.current.contacts[code] = updated;
      setContacts(prev => ({ ...prev, [code]: updated }));
    }
  }, []);

  const appendSystemMessage = useCallback((code: string, text: string) => {
    appendMessage(code, {
      id: makeId('sys'),
      sender: 'SYSTEM',
      senderNick: 'SYS',
      text,
      ts: Date.now(),
      status: 'delivered',
    });
  }, [appendMessage]);

  const ensureContact = useCallback((code: string, handle?: string) => {
    const clean = handle ? sanitizeHandle(handle) : '';
    const existing = stateRef.current.contacts[code];
    let nextContacts = stateRef.current.contacts;

    if (!existing) {
      nextContacts = {
        ...nextContacts,
        [code]: { code, handle: clean || `NODE-${code}`, unread: 0, lastMsg: '', lastTs: Date.now() },
      };
    } else if (clean && existing.handle !== clean) {
      nextContacts = { ...nextContacts, [code]: { ...existing, handle: clean } };
    } else {
      return;
    }

    const protectedCodes = new Set([
      LOOPBACK_CODE, stateRef.current.activeCode, code,
      ...Object.entries(stateRef.current.connStatus)
        .filter(([, s]) => s === 'connected' || s === 'connecting')
        .map(([c]) => c),
    ]);
    const pruned = computePrunedContacts(nextContacts, protectedCodes);
    if (pruned.length) {
      nextContacts = { ...nextContacts };
      pruned.forEach(p => {
        delete nextContacts[p];
        delete stateRef.current.messages[p];
        try { localStorage.removeItem(STORAGE_KEYS.MESSAGES_PREFIX + p); } catch { /* ignore */ }
      });
    }
    stateRef.current.contacts = nextContacts;
    setContacts(nextContacts);
    saveContacts(nextContacts);
  }, []);

  const persistThread = useCallback((code: string) => {
    const list = stateRef.current.messages[code] ?? [];
    const trimmed = saveMessages(code, list);
    stateRef.current.messages[code] = trimmed;
    setMessages(prev => ({ ...prev, [code]: [...trimmed] }));
  }, []);

  const handlePeerEvent = useCallback((event: PeerEvent) => {
    switch (event.type) {
      case 'my-status':
        setMyStatus({ status: event.status, label: event.label });
        break;
      case 'feedback':
        setFeedback({ text: event.text, isError: !!event.isError });
        if (event.isError) SFX.error();
        break;
      case 'conn-status':
        setConnStatus(prev => ({ ...prev, [event.code]: event.status }));
        setVerified(prev => ({ ...prev, [event.code]: event.verified }));
        break;
      case 'dial':
        ensureContact(event.code);
        break;
      case 'failure-diagnostics':
        setLastFailureDiag(event.info);
        break;
      case 'peer-handle':
        ensureContact(event.code, event.handle);
        break;
      case 'handshake-done': {
        ensureContact(event.code, event.handle);
        appendSystemMessage(event.code, event.verified
          ? `P2P DataChannel opened with ${event.code} [VERIFIED — shared key matched].`
          : `P2P DataChannel opened with ${event.code} [UNVERIFIED — set the same KEY on both peers to authenticate].`);
        SFX.connect();
        showToast(event.verified ? `LINK ESTABLISHED: ${event.code} [VERIFIED]` : `LINK ESTABLISHED: ${event.code}`);
        break;
      }
      case 'handshake-rejected': {
        if (event.reason) showToast(event.reason, 3200);
        break;
      }
      case 'conn-closed': {
        if (event.wasConnected) {
          appendSystemMessage(event.code, `Connection closed with ${event.code}. Queued messages will retry on reconnect.`);
        }
        break;
      }
      case 'message':
        appendMessage(event.code, event.message);
        SFX.receive();
        break;
      case 'ack': {
        const list = stateRef.current.messages[event.code] ?? [];
        const found = list.find(m => m.id === event.id);
        if (found && found.status !== 'delivered') {
          found.status = 'delivered';
          persistThread(event.code);
        }
        break;
      }
      case 'typing':
        setRemoteTyping(prev => prev[event.code] === event.isTyping ? prev : { ...prev, [event.code]: event.isTyping });
        break;
      case 'messages-updated':
        persistThread(event.code);
        break;
      case 'queued-sent':
        persistThread(event.code);
        if (event.count > 0) showToast(`Sent ${event.count} queued message${event.count > 1 ? 's' : ''}.`);
        break;
    }
  }, [appendMessage, appendSystemMessage, ensureContact, persistThread, showToast]);

  const peerContextRef = useRef<PeerContext>({
    getMyCode: () => stateRef.current.myCode,
    getMyNick: () => stateRef.current.myNick,
    getChannelKey: () => stateRef.current.channelKey,
    getServerConfig: () => stateRef.current.serverConfig,
    getMessages: code => stateRef.current.messages[code] ?? [],
    getContactCodes: () => Object.keys(stateRef.current.contacts),
  });

  useEffect(() => {
    const manager = new RetroPeerManager(peerContextRef.current, handlePeerEvent);
    managerRef.current = manager;
    void manager.start();
    const unbind = bindViewportSync(() => {
      const log = document.querySelector<HTMLElement>('.messages');
      if (log) log.scrollTop = log.scrollHeight;
    });
    return () => {
      unbind();
      manager.destroy();
      managerRef.current = null;
    };
  }, [handlePeerEvent]);

  // Preferences persistence & theme application
  useEffect(() => {
    const effective = participantThemes[activeCode] || theme;
    document.documentElement.setAttribute('data-theme', effective);
    document.documentElement.setAttribute('data-bevel', BEVEL_THEMES.includes(effective) ? 'true' : 'false');
  }, [theme, participantThemes, activeCode]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.THEME, theme);
      localStorage.setItem(STORAGE_KEYS.SCANLINES, String(scanlines));
      localStorage.setItem(STORAGE_KEYS.SOUND, String(sound));
    } catch { /* ignore */ }
    document.body.classList.toggle('scanlines-off', !scanlines);
    setSoundEnabled(sound);
  }, [theme, scanlines, sound]);

  useEffect(() => {
    saveParticipantThemes(participantThemes);
  }, [participantThemes]);

  useEffect(() => { saveContacts(contacts); }, [contacts]);

  // Escape closes topmost overlay
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (confirm) setConfirm(null);
      else if (lightbox) setLightbox(null);
      else if (showDiag) setShowDiag(false);
      else if (showServer) setShowServer(false);
      else if (showVercel) setShowVercel(false);
      else setSidebarOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [confirm, lightbox, showDiag, showServer, showVercel]);

  const switchThread = (code: string) => {
    stateRef.current.activeCode = code;
    setActiveCode(code);
    setContacts(prev => {
      if (!prev[code] || !prev[code].unread) return prev;
      return { ...prev, [code]: { ...prev[code], unread: 0 } };
    });
    setSidebarOpen(false);
  };

  const triggerLoopbackReply = (userText: string) => {
    setRemoteTyping(prev => ({ ...prev, [LOOPBACK_CODE]: true }));
    const delay = 550 + Math.min(userText.length * 18, 900);
    setTimeout(() => {
      setRemoteTyping(prev => ({ ...prev, [LOOPBACK_CODE]: false }));
      const lower = userText.toLowerCase();
      let reply = `[ECHO] ${userText}`;
      if (lower === 'ping') reply = 'PONG! (latency: ~0ms local loopback)';
      else if (lower === 'help') reply = 'Commands: PING, HELP, TIME, ID, or type anything to echo. Use 🖼 IMG to test image download.';
      else if (lower === 'time') reply = `LOCAL CLOCK: ${formatDateTime(Date.now())}`;
      else if (lower === 'id') reply = `YOUR NODE CODE: ${stateRef.current.myCode} (${stateRef.current.myNick})`;
      appendMessage(LOOPBACK_CODE, {
        id: makeId('lb'),
        sender: LOOPBACK_CODE,
        senderNick: 'LOOPBACK',
        text: reply,
        ts: Date.now(),
        status: 'delivered',
      });
      SFX.receive();
    }, delay);
  };

  const handleSendText = (rawText: string) => {
    const text = rawText.trim();
    if (!text) return;
    const code = stateRef.current.activeCode;
    const msg: TextMessage = {
      id: makeId('msg'),
      sender: stateRef.current.myCode,
      senderNick: stateRef.current.myNick,
      text,
      ts: Date.now(),
      status: code === LOOPBACK_CODE ? 'delivered' : 'sending',
    };
    SFX.send();
    if (code === LOOPBACK_CODE) {
      appendMessage(code, msg);
      triggerLoopbackReply(text);
      return;
    }
    const sent = managerRef.current?.sendText(code, msg) ?? false;
    msg.status = sent ? 'sent' : 'queued';
    appendMessage(code, msg);
    if (!sent) showToast('Peer offline — message queued locally, will send on reconnect.');
  };

  const handleSendImage = async (file: File) => {
    try {
      showToast('Compressing image...');
      const img = await compressImageFile(file);
      const code = stateRef.current.activeCode;
      const msg: ImageMessage = {
        id: makeId('img'),
        sender: stateRef.current.myCode,
        senderNick: stateRef.current.myNick,
        kind: 'image',
        fileName: img.fileName,
        mime: img.mime,
        size: img.size,
        imgData: img.data,
        ts: Date.now(),
        status: code === LOOPBACK_CODE ? 'delivered' : 'sending',
      };
      SFX.send();
      if (code === LOOPBACK_CODE) {
        appendMessage(code, msg);
        setTimeout(() => {
          appendMessage(LOOPBACK_CODE, {
            id: makeId('lb'),
            sender: LOOPBACK_CODE,
            senderNick: 'LOOPBACK',
            text: `[IMAGE ECHO] ${msg.fileName} (${formatBytes(msg.size)}) received locally. Use ↓ DOWNLOAD to save it.`,
            ts: Date.now(),
            status: 'delivered',
          });
          SFX.receive();
        }, 500);
        return;
      }
      const sent = managerRef.current?.sendImage(code, msg) ?? false;
      msg.status = sent ? 'sent' : 'queued';
      appendMessage(code, msg);
      if (!sent) showToast('Peer offline — image queued locally, will send on reconnect.');
    } catch (err) {
      showToast((err as Error).message || 'Could not send image.');
      SFX.error();
    }
  };

  const handleTyping = (isTyping: boolean) => {
    managerRef.current?.sendTyping(stateRef.current.activeCode, isTyping);
  };

  const handleConnect = (raw: string) => {
    const code = raw.trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
    if (code === LOOPBACK_CODE) {
      switchThread(LOOPBACK_CODE);
      return;
    }
    if (code.length === 6) {
      ensureContact(code);
      switchThread(code);
    }
    managerRef.current?.connect(code, false);
  };

  const handleSaveNick = (raw: string) => {
    const clean = sanitizeHandle(raw.replace(/[^A-Z0-9_\- ]/gi, ''));
    stateRef.current.myNick = clean;
    setMyNick(clean);
    try { localStorage.setItem(STORAGE_KEYS.NICK, clean); } catch { /* ignore */ }
    showToast(`Handle updated: ${clean}`);
    SFX.send();
    // Peers are notified via the next hello / message packet; restart live links to sync immediately
    managerRef.current?.closeAllConnections();
  };

  const handleSaveKey = (raw: string) => {
    const key = raw.trim().slice(0, 64);
    stateRef.current.channelKey = key;
    setChannelKey(key);
    try {
      if (key) localStorage.setItem(STORAGE_KEYS.KEY, key);
      else localStorage.removeItem(STORAGE_KEYS.KEY);
    } catch { /* ignore */ }
    showToast(key ? 'Shared verification key set — reconnecting peers to verify.' : 'Shared key cleared — links will be unverified.');
    SFX.send();
    managerRef.current?.closeAllConnections();
  };

  const handleRegenCode = () => {
    setConfirm({
      title: 'REGENERATE NODE CODE?',
      body: 'This will assign a new 6-character code and restart your PeerJS connection. Saved chat logs remain.',
      onConfirm: () => {
        const code = generateCode(6);
        stateRef.current.myCode = code;
        setMyCode(code);
        try { localStorage.setItem(STORAGE_KEYS.ID, code); } catch { /* ignore */ }
        managerRef.current?.start();
        showToast(`New node code: ${code}`);
      },
    });
  };

  const handleExportLogs = () => {
    const code = stateRef.current.activeCode;
    const c = stateRef.current.contacts[code];
    const list = stateRef.current.messages[code] ?? [];
    const header = [
      '========================================',
      'RETRO.CHAT TRANSCRIPT',
      `LOCAL NODE : ${stateRef.current.myCode} (${stateRef.current.myNick})`,
      `CHANNEL    : ${code} (${c?.handle || code})`,
      `EXPORTED   : ${formatDateTime(Date.now())}`,
      '========================================',
      '',
    ].join('\n');
    const body = list.map(m => {
      const who = m.sender === 'SYSTEM' ? 'SYS'
        : m.sender === stateRef.current.myCode ? stateRef.current.myNick
          : (m.senderNick || m.sender);
      const text = m.kind === 'image'
        ? `[IMAGE: ${m.fileName} (${formatBytes(m.size)}) — open the chat to download]`
        : ('text' in m ? m.text : '');
      return `[${formatDateTime(m.ts)}] <${who}> ${text}`;
    }).join('\n');
    const blob = new Blob([header + body + '\n'], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    downloadDataUrl(url, `retro-chat-${code}-${Date.now()}.txt`);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast('Exported chat log (.TXT)');
  };

  const handleClearChat = () => {
    const code = stateRef.current.activeCode;
    setConfirm({
      title: 'CLEAR ACTIVE CHAT?',
      body: `Delete all locally saved messages for ${code}?`,
      onConfirm: () => {
        stateRef.current.messages[code] = [];
        saveMessages(code, []);
        setMessages(prev => ({ ...prev, [code]: [] }));
        setContacts(prev => prev[code]
          ? { ...prev, [code]: { ...prev[code], lastMsg: '', unread: 0 } }
          : prev);
        showToast('Chat thread cleared.');
      },
    });
  };

  const handleResetIdentity = () => {
    setConfirm({
      title: 'RESET ALL LOCAL DATA?',
      body: 'This wipes your 6-digit node code, nickname, shared key, server settings, contacts, and all saved message logs from localStorage.',
      onConfirm: () => {
        clearAllRetroChatData();
        window.location.reload();
      },
    });
  };

  const handleServerSave = (cfg: ServerConfig) => {
    stateRef.current.serverConfig = cfg;
    setServerConfig(cfg);
    saveServerConfig(cfg);
    setShowServer(false);
    managerRef.current?.start();
    showToast('Server settings saved — node restarted.');
  };

  const handleServerReset = () => handleServerSave(defaultServerConfig());

  const handleDownloadImage = (img: ImageMessage) => {
    if (!img.imgData) {
      showToast('Image data was cleared from local storage.');
      return;
    }
    downloadDataUrl(img.imgData, safeFileName(img.fileName));
    showToast(`Downloading ${img.fileName}`);
  };

  const handleViewImage = (img: ImageMessage) => {
    if (!img.imgData) {
      showToast('Image data was cleared from local storage.');
      return;
    }
    setLightbox(img);
  };

  const activeMessages = messages[activeCode] ?? [];
  const activeContact = contacts[activeCode];
  const activeStatus = connStatus[activeCode] ?? 'offline';
  const activeVerified = verified[activeCode] ?? false;

  return (
    <div className="app-shell">
      {scanlines && <div className="scanlines-overlay" aria-hidden="true" />}

      <Header
        theme={theme}
        scanlines={scanlines}
        sound={sound}
        onThemeChange={setTheme}
        onToggleScanlines={() => setScanlines(v => !v)}
        onToggleSound={() => setSound(v => !v)}
        onOpenServer={() => setShowServer(true)}
        onOpenVercel={() => setShowVercel(true)}
        onToggleSidebar={() => setSidebarOpen(v => !v)}
      />

      <div className="workspace">
        <Sidebar
          open={sidebarOpen}
          myCode={myCode}
          myNick={myNick}
          channelKey={channelKey}
          myStatus={myStatus.status}
          myStatusLabel={myStatus.label}
          connStatus={connStatus}
          verified={verified}
          contacts={contacts}
          activeCode={activeCode}
          participantThemes={participantThemes}
          feedback={feedback}
          onCopyCode={() => {
            if (copyText(myCode)) { showToast(`Copied node code: ${myCode}`); SFX.send(); }
            else showToast('Copy failed — select manually.');
          }}
          onRegenCode={handleRegenCode}
          onSaveNick={handleSaveNick}
          onSaveKey={handleSaveKey}
          onConnect={handleConnect}
          onSelectThread={switchThread}
          onResetIdentity={handleResetIdentity}
          onOpenServer={() => setShowServer(true)}
          onOpenVercel={() => setShowVercel(true)}
          onClose={() => setSidebarOpen(false)}
        />
        {sidebarOpen && (
          <div className="mobile-backdrop" onClick={() => setSidebarOpen(false)} role="presentation" />
        )}

        <main className="retro-panel chat-main">
          <ChatHeader
            code={activeCode}
            contact={activeContact}
            status={activeStatus}
            verified={activeVerified}
            myCode={myCode}
            participantTheme={participantThemes[activeCode] ?? ''}
            onParticipantThemeChange={(val: ThemeKey | '') => {
              setParticipantThemes(prev => {
                const next = { ...prev };
                if (val) next[activeCode] = val;
                else delete next[activeCode];
                return next;
              });
              showToast(val ? `Theme set to ${val.toUpperCase()} for ${activeCode}` : `Theme reset to default for ${activeCode}`);
            }}
            onReconnect={() => managerRef.current?.connect(activeCode, false)}
            onExport={handleExportLogs}
            onClear={handleClearChat}
            onDiagnostics={() => setShowDiag(true)}
          />

          <MessageList
            code={activeCode}
            messages={activeMessages}
            myCode={myCode}
            myNick={myNick}
            onViewImage={handleViewImage}
            onDownloadImage={handleDownloadImage}
          />

          <div className="typing-bar">
            <span className="truncate">
              {remoteTyping[activeCode] && (
                <span className="blink-cursor">{activeContact?.handle || activeCode} is typing...</span>
              )}
            </span>
            <span className="text-tiny dim desktop-only">NODE: {myCode}</span>
          </div>

          <Composer
            activeCode={activeCode}
            onSendText={handleSendText}
            onSendImage={handleSendImage}
            onTyping={handleTyping}
          />
        </main>
      </div>

      <Toast message={toast} />
      <ImageLightbox image={lightbox} onClose={() => setLightbox(null)} onDownload={handleDownloadImage} />
      <ServerModal
        open={showServer}
        config={serverConfig}
        onClose={() => setShowServer(false)}
        onSave={handleServerSave}
        onReset={handleServerReset}
      />
      <DiagnosticsModal
        open={showDiag}
        code={activeCode}
        getInfo={code => managerRef.current?.getDiagnostics(code).then(info => info ?? lastFailureDiag) ?? Promise.resolve(lastFailureDiag)}
        onClose={() => setShowDiag(false)}
        onToast={showToast}
      />
      <VercelModal open={showVercel} onClose={() => setShowVercel(false)} />
      <ConfirmModal
        open={!!confirm}
        title={confirm?.title ?? ''}
        body={confirm?.body ?? ''}
        onCancel={() => setConfirm(null)}
        onConfirm={() => {
          const cb = confirm?.onConfirm;
          setConfirm(null);
          cb?.();
        }}
      />
    </div>
  );
}
