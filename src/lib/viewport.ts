/**
 * Keeps --app-height matched to the visible viewport so mobile browsers
 * with dynamic address bars / on-screen keyboards never clip the composer,
 * without reacting to pinch-zoom (which would cause a resize feedback loop).
 */
function applyViewportHeight(onKeyboardResize?: () => void): void {
  const vv = window.visualViewport;
  const base = window.innerHeight;
  const active = document.activeElement;
  const isTyping = active instanceof HTMLInputElement || active instanceof HTMLTextAreaElement;
  // Only follow visualViewport.height when the keyboard is likely open;
  // otherwise use window.innerHeight so pinch-zoom never resizes the layout.
  const h = isTyping && vv ? Math.min(Math.round(vv.height), base) : base;
  if (h > 0) document.documentElement.style.setProperty('--app-height', `${h}px`);
  if (isTyping) onKeyboardResize?.();
}

export function syncViewportHeight(): void {
  applyViewportHeight();
}

export function bindViewportSync(onKeyboardResize?: () => void): () => void {
  applyViewportHeight(onKeyboardResize);
  const onResize = () => applyViewportHeight(onKeyboardResize);
  const onOrientation = () => setTimeout(() => applyViewportHeight(onKeyboardResize), 120);
  const onFocus = () => applyViewportHeight(onKeyboardResize);
  window.addEventListener('resize', onResize);
  window.addEventListener('orientationchange', onOrientation);
  window.addEventListener('focusin', onFocus);
  window.addEventListener('focusout', onFocus);
  window.visualViewport?.addEventListener('resize', onResize);
  window.visualViewport?.addEventListener('scroll', onResize);

  return () => {
    window.removeEventListener('resize', onResize);
    window.removeEventListener('orientationchange', onOrientation);
    window.removeEventListener('focusin', onFocus);
    window.removeEventListener('focusout', onFocus);
    window.visualViewport?.removeEventListener('resize', onResize);
    window.visualViewport?.removeEventListener('scroll', onResize);
  };
}
