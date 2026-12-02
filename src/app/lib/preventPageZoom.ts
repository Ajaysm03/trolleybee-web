/**
 * Stops the whole page from being pinch-zoomed on phones and tablets.
 *
 * Android and desktop browsers obey the viewport tag (maximum-scale=1,
 * user-scalable=no) in index.html, but iPhone/iPad Safari ignores it, so we also
 * cancel Safari's pinch gestures here. The CSS `touch-action: pan-x pan-y` on
 * <html>/<body> (theme.css) stops double-tap zoom.
 *
 * Anything inside an element marked `data-allow-zoom` (the receipt photo
 * viewer) is left alone, because it does its own zooming.
 */
export function preventPageZoom() {
  if (typeof document === 'undefined') return;

  const insideZoomArea = (target: EventTarget | null) =>
    target instanceof Element && !!target.closest('[data-allow-zoom]');

  // Safari-only gesture events (pinch / rotate).
  const onGesture = (e: Event) => {
    if (!insideZoomArea(e.target)) e.preventDefault();
  };
  document.addEventListener('gesturestart', onGesture, { passive: false });
  document.addEventListener('gesturechange', onGesture, { passive: false });
  document.addEventListener('gestureend', onGesture, { passive: false });

  // Two-finger touch moves = pinch. One finger (scrolling) is untouched.
  document.addEventListener(
    'touchmove',
    (e: TouchEvent) => {
      if (e.touches.length > 1 && !insideZoomArea(e.target)) e.preventDefault();
    },
    { passive: false },
  );
}
