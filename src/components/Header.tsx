import { useEffect, useState } from 'react';
import { APP_VERSION, THEMES } from '../lib/constants';
import type { ThemeKey } from '../lib/types';

interface HeaderProps {
  theme: ThemeKey;
  scanlines: boolean;
  sound: boolean;
  onThemeChange: (theme: ThemeKey) => void;
  onToggleScanlines: () => void;
  onToggleSound: () => void;
  onOpenServer: () => void;
  onOpenVercel: () => void;
  onToggleSidebar: () => void;
}

export function Header({
  theme, scanlines, sound, onThemeChange, onToggleScanlines, onToggleSound,
  onOpenServer, onOpenVercel, onToggleSidebar,
}: HeaderProps) {
  const [compact, setCompact] = useState(() =>
    typeof window !== 'undefined' && window.matchMedia('(max-width: 639px)').matches);

  useEffect(() => {
    const mq = window.matchMedia('(max-width: 639px)');
    const onChange = () => setCompact(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  return (
    <header className="retro-panel win95-titlebar top-bar">
      <div className="top-bar-title-group">
        <button
          type="button"
          className="retro-btn btn-xs top-bar-toggle"
          onClick={onToggleSidebar}
          title="Toggle Sidebar"
          aria-label="Toggle Sidebar"
        >
          [=]
        </button>
        <h1 className="font-display text-glow">
          RETRO.CHAT<span className="sm-inline text-xs font-mono dim ml-2" style={{ marginLeft: '0.5rem', fontWeight: 400 }}>v{APP_VERSION} // P2P</span>
        </h1>
      </div>

      <div className="top-bar-controls no-scrollbar">
        <select
          className="retro-input btn-xs cursor-pointer"
          value={theme}
          onChange={e => onThemeChange(e.target.value as ThemeKey)}
          title="Default Theme"
          aria-label="Default Theme"
        >
          {THEMES.map(t => <option key={t.key} value={t.key}>{compact ? t.short : `DEF: ${t.label}`}</option>)}
        </select>
        <button type="button" className="retro-btn btn-xs" onClick={onToggleScanlines} title="Toggle CRT Scanlines">
          {compact ? 'CRT' : `CRT: ${scanlines ? 'ON' : 'OFF'}`}
        </button>
        <button type="button" className="retro-btn btn-xs" onClick={onToggleSound} title="Toggle Sound Effects">
          {compact ? 'SFX' : `SFX: ${sound ? 'ON' : 'OFF'}`}
        </button>
        <button type="button" className="retro-btn btn-xs small-only" onClick={onOpenServer} title="Signaling / ICE Settings">⚙</button>
        <button type="button" className="retro-btn btn-xs desktop-only" onClick={onOpenServer} title="Signaling / ICE Settings">⚙ SERVER</button>
        <button type="button" className="retro-btn btn-xs desktop-only" onClick={onOpenVercel} title="Deploy Info">▲ VERCEL</button>
      </div>
    </header>
  );
}
