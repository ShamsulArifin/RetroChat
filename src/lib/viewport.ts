/**
 * The layout is locked to the viewport with CSS `position: fixed; inset: 0; height: 100dvh`.
 * We only override --app-height when the on-screen keyboard is clearly open, and
 * never on pinch-zoom or ordinary toolbar show/hide, so mobile size stays stable.
 */
function applyViewportHeight(onKeyboardResize?: () => void): void {
  const vv = window.visualViewport;
  const root = document.documentElement;
  const active = document.activeElement;
  const isTyping = active instanceof HTMLInputElement || active instanceof HTMLTextAreaElement;
  const keyboardOpen = isTyping && !!vv && vv.height < window.innerHeight - 120;

  if (keyboardOpen && vv) {
    root.style.setProperty('--app-height', `${Math.round(vv.height)}px`);
    onKeyboardResize?.();
  } else {
    root.style.removeProperty('--app-height');
  }
}

export function syncViewportHeight(): void {
  applyViewportHeight();
}

export function bindViewportSync(onKeyboardResize?: () => void): () => void {
  applyViewportHeight(onKeyboardResize);
  const onResize = () => applyViewportHeight(onKeyboardResize);
  const onOrientation = () => setTimeout(() => applyViewportHeight(onKeyboardResize), 150);
  window.addEventListener('resize', onResize);
  window.addEventListener('orientationchange', onOrientation);
  window.addEventListener('focusin', onResize);
  window.addEventListener('focusout', onResize);
  window.visualViewport?.addEventListener('resize', onResize);
  window.visualViewport?.addEventListener('scroll', onResize);

  // iOS Safari ignores user-scalable=no; WebKit gesture events let us block pinch-zoom
  const blockPinch = (e: Event) => e.preventDefault();
  document.addEventListener('gesturestart', blockPinch, { passive: false });
  document.addEventListener('gesturechange', blockPinch, { passive: false });

  return () => {
    window.removeEventListener('resize', onResize);
    window.removeEventListener('orientationchange', onOrientation);
    window.removeEventListener('focusin', onResize);
    window.removeEventListener('focusout', onResize);
    window.visualViewport?.removeEventListener('resize', onResize);
    window.visualViewport?.removeEventListener('scroll', onResize);
    document.removeEventListener('gesturestart', blockPinch);
    document.removeEventListener('gesturechange', blockPinch);
  };
}
