import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronLeft, ChevronRight, X, ZoomIn, ZoomOut } from 'lucide-react';

/**
 * Full-screen photo viewer for receipt pages.
 *
 * The rest of the app blocks page zoom (see lib/preventPageZoom.ts), so this
 * viewer zooms the photo itself: pinch with two fingers, double-tap (or
 * double-click) to zoom in/out, drag to move around, mouse wheel on desktop.
 * The `data-allow-zoom` attribute tells the page-zoom blocker to leave it alone.
 */

const MIN_SCALE = 1;
const MAX_SCALE = 5;
const DOUBLE_TAP_SCALE = 2.5;

type Point = { x: number; y: number };
type View = { scale: number; x: number; y: number };

const RESET: View = { scale: 1, x: 0, y: 0 };

interface Props {
  images: string[];
  startIndex?: number;
  onClose: () => void;
}

export function ZoomableImageViewer({ images, startIndex = 0, onClose }: Props) {
  const [index, setIndex] = useState(startIndex);
  const [view, setView] = useState<View>(RESET);
  const viewRef = useRef<View>(RESET);
  const stageRef = useRef<HTMLDivElement>(null);
  const imgRef = useRef<HTMLImageElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  // Active pointers and the state when the current gesture began.
  const pointers = useRef(new Map<number, Point>());
  const gesture = useRef<{ view: View; dist: number; mid: Point } | null>(null);
  const lastTap = useRef<{ time: number; point: Point } | null>(null);
  const moved = useRef(false);

  const count = images.length;

  /** Keep the photo from being dragged off-screen. */
  const clamp = useCallback((v: View): View => {
    const stage = stageRef.current;
    const img = imgRef.current;
    const scale = Math.min(MAX_SCALE, Math.max(MIN_SCALE, v.scale));
    if (!stage || !img || scale === 1) return { scale, x: 0, y: 0 };
    const maxX = Math.max(0, (img.offsetWidth * scale - stage.clientWidth) / 2);
    const maxY = Math.max(0, (img.offsetHeight * scale - stage.clientHeight) / 2);
    return {
      scale,
      x: Math.min(maxX, Math.max(-maxX, v.x)),
      y: Math.min(maxY, Math.max(-maxY, v.y)),
    };
  }, []);

  const apply = useCallback((v: View) => {
    const next = clamp(v);
    viewRef.current = next;
    setView(next);
  }, [clamp]);

  /** A point relative to the centre of the stage (where scale 1 / x 0 / y 0 sits). */
  const toStage = (clientX: number, clientY: number): Point => {
    const r = stageRef.current!.getBoundingClientRect();
    return { x: clientX - r.left - r.width / 2, y: clientY - r.top - r.height / 2 };
  };

  /** Zoom to `scale`, keeping the photo point under `focus` where it is. */
  const zoomAt = useCallback((from: View, scale: number, focus: Point) => {
    const s = Math.min(MAX_SCALE, Math.max(MIN_SCALE, scale));
    const qx = (focus.x - from.x) / from.scale;
    const qy = (focus.y - from.y) / from.scale;
    apply({ scale: s, x: focus.x - s * qx, y: focus.y - s * qy });
  }, [apply]);

  // Reset zoom when changing page.
  useEffect(() => { apply(RESET); }, [index, apply]);

  // Escape closes, arrows change page; lock background scroll while open.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      else if (e.key === 'ArrowLeft') setIndex(i => Math.max(0, i - 1));
      else if (e.key === 'ArrowRight') setIndex(i => Math.min(count - 1, i + 1));
    };
    window.addEventListener('keydown', onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    closeRef.current?.focus();
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [onClose, count]);

  // Wheel zoom (desktop / trackpad). Needs a non-passive listener.
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const factor = Math.exp(-e.deltaY * 0.0015);
      zoomAt(viewRef.current, viewRef.current.scale * factor, toStage(e.clientX, e.clientY));
    };
    stage.addEventListener('wheel', onWheel, { passive: false });
    return () => stage.removeEventListener('wheel', onWheel);
  }, [zoomAt]);

  const startGesture = () => {
    const pts = [...pointers.current.values()];
    if (pts.length >= 2) {
      const [a, b] = pts;
      gesture.current = {
        view: viewRef.current,
        dist: Math.hypot(a.x - b.x, a.y - b.y) || 1,
        mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
      };
    } else if (pts.length === 1) {
      gesture.current = { view: viewRef.current, dist: 0, mid: pts[0] };
    } else {
      gesture.current = null;
    }
  };

  const onPointerDown = (e: React.PointerEvent) => {
    try { (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); } catch { /* pointer already gone */ }
    pointers.current.set(e.pointerId, toStage(e.clientX, e.clientY));
    if (pointers.current.size === 1) moved.current = false;
    startGesture();
  };

  const onPointerMove = (e: React.PointerEvent) => {
    if (!pointers.current.has(e.pointerId) || !gesture.current) return;
    pointers.current.set(e.pointerId, toStage(e.clientX, e.clientY));
    const pts = [...pointers.current.values()];
    const g = gesture.current;

    if (pts.length >= 2) {
      const [a, b] = pts;
      const dist = Math.hypot(a.x - b.x, a.y - b.y);
      const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      const s = Math.min(MAX_SCALE, Math.max(MIN_SCALE, g.view.scale * (dist / g.dist)));
      // Zoom around the starting midpoint, then follow the fingers as they move.
      const qx = (g.mid.x - g.view.x) / g.view.scale;
      const qy = (g.mid.y - g.view.y) / g.view.scale;
      apply({ scale: s, x: mid.x - s * qx, y: mid.y - s * qy });
      moved.current = true;
    } else if (pts.length === 1) {
      const dx = pts[0].x - g.mid.x;
      const dy = pts[0].y - g.mid.y;
      if (Math.abs(dx) > 4 || Math.abs(dy) > 4) moved.current = true;
      if (g.view.scale > 1) apply({ ...g.view, x: g.view.x + dx, y: g.view.y + dy });
    }
  };

  const onPointerUp = (e: React.PointerEvent) => {
    const wasSingle = pointers.current.size === 1;
    const point = pointers.current.get(e.pointerId);
    pointers.current.delete(e.pointerId);
    startGesture();

    if (!wasSingle || !point || moved.current) return;

    // Swipe-free tap: check for a double tap.
    const now = Date.now();
    const prev = lastTap.current;
    if (prev && now - prev.time < 300 && Math.hypot(prev.point.x - point.x, prev.point.y - point.y) < 30) {
      lastTap.current = null;
      if (viewRef.current.scale > 1) apply(RESET);
      else zoomAt(viewRef.current, DOUBLE_TAP_SCALE, point);
    } else {
      lastTap.current = { time: now, point };
    }
  };

  const zoomBy = (factor: number) => zoomAt(viewRef.current, viewRef.current.scale * factor, { x: 0, y: 0 });

  const btn = 'p-2.5 rounded-full bg-white/12 border border-white/15 text-white backdrop-blur-xl hover:bg-white/22 disabled:opacity-30 disabled:hover:bg-white/12 transition-colors';

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={count > 1 ? `Receipt page ${index + 1} of ${count}` : 'Receipt photo'}
      data-allow-zoom
      className="fixed inset-0 z-[60] bg-[#1C1C1E]/95 backdrop-blur-xl flex flex-col select-none"
    >
      {/* Top bar */}
      <div className="flex items-center justify-between px-3 pt-[calc(0.75rem+env(safe-area-inset-top))] pb-2 text-white">
        <span className="font-display text-lg tabular-nums">
          {count > 1 ? `${index + 1} / ${count}` : ''}
        </span>
        <div className="flex items-center gap-2">
          <button onClick={() => zoomBy(1 / 1.5)} disabled={view.scale <= MIN_SCALE} aria-label="Zoom out" className={btn}>
            <ZoomOut className="w-5 h-5" />
          </button>
          <button onClick={() => zoomBy(1.5)} disabled={view.scale >= MAX_SCALE} aria-label="Zoom in" className={btn}>
            <ZoomIn className="w-5 h-5" />
          </button>
          <button ref={closeRef} onClick={onClose} aria-label="Close" className={btn}>
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Photo */}
      <div
        ref={stageRef}
        className="relative flex-1 overflow-hidden flex items-center justify-center touch-none cursor-grab active:cursor-grabbing"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
      >
        <img
          ref={imgRef}
          src={images[index]}
          alt={count > 1 ? `Receipt page ${index + 1}` : 'Receipt'}
          draggable={false}
          onLoad={() => apply(viewRef.current)}
          className="max-w-full max-h-full object-contain will-change-transform"
          style={{
            transform: `translate3d(${view.x}px, ${view.y}px, 0) scale(${view.scale})`,
            transition: pointers.current.size ? 'none' : 'transform 0.15s ease-out',
          }}
        />
      </div>

      {/* Bottom bar: hint + page buttons */}
      <div className="flex items-center justify-between gap-3 px-3 pt-2 pb-[calc(0.75rem+env(safe-area-inset-bottom))] text-white">
        <button
          onClick={() => setIndex(i => i - 1)}
          disabled={index === 0}
          aria-label="Previous page"
          className={`${btn} ${count > 1 ? '' : 'invisible'}`}
        >
          <ChevronLeft className="w-5 h-5" />
        </button>
        <p className="text-xs text-white/70 text-center">Pinch or double-tap to zoom · drag to move</p>
        <button
          onClick={() => setIndex(i => i + 1)}
          disabled={index >= count - 1}
          aria-label="Next page"
          className={`${btn} ${count > 1 ? '' : 'invisible'}`}
        >
          <ChevronRight className="w-5 h-5" />
        </button>
      </div>
    </div>,
    document.body,
  );
}
