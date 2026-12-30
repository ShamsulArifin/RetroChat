/**
 * Keeps --app-height matched to the visible viewport so mobile browsers
 * with dynamic address bars / on-screen keyboards never clip the composer.
 */
export function syncViewportHeight(): void {
  const vv = window.visualViewport;
  const h = (vv && vv.height) ? Math.round(vv.height) : window.innerHeight;
  if (h > 0) document.documentElement.style.setProperty('--app-height', `${h}px`);
}

export function bindViewportSync(onKeyboardResize?: () => void): () => void {
  syncViewportHeight();
  const onResize = () => syncViewportHeight();
  const onOrientation = () => setTimeout(syncViewportHeight, 120);
  const onVVResize = () => {
    syncViewportHeight();
    onKeyboardResize?.();
  };
  const onVVScroll = () => syncViewportHeight();

  window.addEventListener('resize', onResize);
  window.addEventListener('orientationchange', onOrientation);
  window.visualViewport?.addEventListener('resize', onVVResize);
  window.visualViewport?.addEventListener('scroll', onVVScroll);

  return () => {
    window.removeEventListener('resize', onResize);
    window.removeEventListener('orientationchange', onOrientation);
    window.visualViewport?.removeEventListener('resize', onVVResize);
    window.visualViewport?.removeEventListener('scroll', onVVScroll);
  };
}
