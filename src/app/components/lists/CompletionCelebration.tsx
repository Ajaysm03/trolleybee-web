import React, { useEffect, useRef, useCallback } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { t } from '../../lib/i18n';
import type { SupportedLanguage } from '../../lib/types';
import { ArrowRight, Archive, Check } from 'lucide-react';
import { GlassBasket } from '../glass/GlassBasket';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: string;
  size: number;
  rotation: number;
  rotationSpeed: number;
  opacity: number;
  shape: 'rect' | 'circle';
}

const COLORS = [
  // Orchard Glass palette: lime, ink, blush, peach, lilac, sky
  '#DCF24A', '#1C1C1E', '#F7B4CB', '#F8C79A', '#E6DCF5',
  '#BFD3FF', '#F8D27A', '#DCF24A', '#F2B9A0', '#C9D9FB',
];

interface CompletionCelebrationProps {
  show: boolean;
  language: SupportedLanguage;
  listIcon?: string;
  /** Called when the celebration is closed ("Done" / after archiving / scanning). */
  onComplete?: () => void;
  /** Name of the finished list (shown under the title). */
  listName?: string;
  /** Number of items bought on this list. */
  itemsBought?: number;
  /** Already-formatted amount spent, if any item had a price. */
  spentText?: string | null;
  /** Open the receipt scanner. */
  onScanReceipt?: () => void;
  /** Archive the list (only passed when the user may archive it). */
  onArchive?: () => void;
}

export function CompletionCelebration({ show, language, onComplete, listName, itemsBought, spentText, onScanReceipt, onArchive }: CompletionCelebrationProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const particlesRef = useRef<Particle[]>([]);
  const animFrameRef = useRef<number>(0);
  const startTimeRef = useRef(0);
  const audioCtxRef = useRef<AudioContext | null>(null);
  // Hold the latest onComplete in a ref so a new inline callback from the
  // parent on every render doesn't restart the animation effect.
  const onCompleteRef = useRef(onComplete);
  useEffect(() => {
    onCompleteRef.current = onComplete;
  }, [onComplete]);

  // ── Haptic feedback ──────────────────────────────────────────────
  const triggerHaptic = useCallback(() => {
    try {
      if (navigator.vibrate) {
        // Pattern: short burst, pause, longer burst — feels like a "ta-da!"
        navigator.vibrate([60, 80, 120, 80, 200]);
      }
    } catch {
      // Vibration API not available or blocked — silently ignore
    }
  }, []);

  // ── Celebration sound via Web Audio API ──────────────────────────
  const playSound = useCallback(() => {
    try {
      const ctx = new AudioContext();
      audioCtxRef.current = ctx;

      // Some browsers suspend AudioContext until user interaction;
      // resume() is a no-op if already running, but needed for autoplay-policy compliance.
      if (ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }

      // Ascending major chord arpeggio: C5 → E5 → G5 → C6
      const notes = [523.25, 659.25, 783.99, 1046.5];
      const startTime = ctx.currentTime;

      notes.forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();

        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, startTime);

        const noteStart = startTime + i * 0.12;
        const noteDuration = 0.25;

        gain.gain.setValueAtTime(0, noteStart);
        gain.gain.linearRampToValueAtTime(0.15, noteStart + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, noteStart + noteDuration);

        osc.connect(gain);
        gain.connect(ctx.destination);

        osc.start(noteStart);
        osc.stop(noteStart + noteDuration);
      });

      // Final shimmer — a soft high-frequency sparkle
      const shimmer = ctx.createOscillator();
      const shimmerGain = ctx.createGain();
      shimmer.type = 'triangle';
      shimmer.frequency.setValueAtTime(2093, startTime + 0.48);
      shimmerGain.gain.setValueAtTime(0, startTime + 0.48);
      shimmerGain.gain.linearRampToValueAtTime(0.08, startTime + 0.5);
      shimmerGain.gain.exponentialRampToValueAtTime(0.001, startTime + 0.9);
      shimmer.connect(shimmerGain);
      shimmerGain.connect(ctx.destination);
      shimmer.start(startTime + 0.48);
      shimmer.stop(startTime + 0.9);

      // Clean up after all notes finish
      setTimeout(() => {
        ctx.close().catch(() => {});
        audioCtxRef.current = null;
      }, 1500);
    } catch {
      // Web Audio API not available — silently ignore
    }
  }, []);

  const createParticles = useCallback((width: number, height: number) => {
    const particles: Particle[] = [];
    const count = 120;
    for (let i = 0; i < count; i++) {
      particles.push({
        x: width * 0.5 + (Math.random() - 0.5) * width * 0.6,
        y: height * 0.3 + (Math.random() - 0.5) * height * 0.2,
        vx: (Math.random() - 0.5) * 8,
        vy: -(Math.random() * 6 + 2),
        color: COLORS[Math.floor(Math.random() * COLORS.length)],
        size: Math.random() * 8 + 4,
        rotation: Math.random() * Math.PI * 2,
        rotationSpeed: (Math.random() - 0.5) * 0.2,
        opacity: 1,
        shape: Math.random() > 0.5 ? 'rect' : 'circle',
      });
    }
    return particles;
  }, []);

  useEffect(() => {
    if (!show || !canvasRef.current) return;

    // Trigger sound (if not muted) and haptic feedback
    const isMuted = (() => {
      try { return localStorage.getItem('trolleybee_celebration_sound_muted') === 'true'; } catch { return false; }
    })();
    if (!isMuted) playSound();
    triggerHaptic();

    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    canvas.width = window.innerWidth * dpr;
    canvas.height = window.innerHeight * dpr;
    canvas.style.width = `${window.innerWidth}px`;
    canvas.style.height = `${window.innerHeight}px`;
    ctx.scale(dpr, dpr);

    particlesRef.current = createParticles(window.innerWidth, window.innerHeight);
    startTimeRef.current = performance.now();

    const DURATION = 3000; // 3 seconds
    const GRAVITY = 0.15;

    const animate = (time: number) => {
      const elapsed = time - startTimeRef.current;
      ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);

      const fadeFactor = elapsed > DURATION * 0.6 ? 1 - (elapsed - DURATION * 0.6) / (DURATION * 0.4) : 1;

      for (const p of particlesRef.current) {
        p.x += p.vx;
        p.vy += GRAVITY;
        p.y += p.vy;
        p.vx *= 0.99;
        p.rotation += p.rotationSpeed;
        p.opacity = Math.max(0, fadeFactor);

        ctx.save();
        ctx.globalAlpha = p.opacity;
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rotation);
        ctx.fillStyle = p.color;

        if (p.shape === 'rect') {
          ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
        } else {
          ctx.beginPath();
          ctx.arc(0, 0, p.size / 2, 0, Math.PI * 2);
          ctx.fill();
        }

        ctx.restore();
      }

      if (elapsed < DURATION) {
        animFrameRef.current = requestAnimationFrame(animate);
      } else {
        // Confetti finished; the screen stays until the user picks an action.
        ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
      }
    };

    animFrameRef.current = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(animFrameRef.current);
      // Clean up audio context if still open
      if (audioCtxRef.current) {
        audioCtxRef.current.close().catch(() => {});
        audioCtxRef.current = null;
      }
    };
  // Runs once per celebration (each time `show` becomes true).
  }, [show, createParticles, playSound, triggerHaptic]);

  const close = () => onCompleteRef.current?.();
  const rise = (delay: number) => ({
    initial: { opacity: 0, y: 18 },
    animate: { opacity: 1, y: 0 },
    transition: { duration: 0.7, delay, ease: [0.2, 0.8, 0.2, 1] as const },
  });

  return (
    <AnimatePresence>
      {show && (
        <>
          {/* Canvas for confetti particles */}
          <canvas
            ref={canvasRef}
            className="fixed inset-0 z-[60] pointer-events-none"
          />

          {/* Full-screen "All done!" page (design: basket on top, stats, actions) */}
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="completion-title"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.3 }}
            className="fixed inset-0 z-[59] overflow-y-auto bg-[var(--background)]/80 backdrop-blur-xl"
          >
            <div className="min-h-full w-full max-w-md mx-auto px-4 pt-[calc(3.5rem+env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))] flex flex-col">
              <div className="flex justify-center -mx-4">
                <GlassBasket scale={Math.min(1, (typeof window !== 'undefined' ? window.innerWidth : 390) / 390)} />
              </div>

              <div className="mt-4 flex-1 flex flex-col gap-3.5">
                <motion.div {...rise(0.9)} className="flex flex-col items-center gap-2 text-center">
                  <motion.span
                    initial={{ scale: 0.3, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    transition={{ duration: 0.6, delay: 1.2, ease: [0.2, 0.8, 0.2, 1] }}
                    className="h-[30px] pl-1.5 pr-3 rounded-full bg-highlight text-highlight-foreground flex items-center gap-1.5 text-[13px] font-semibold"
                  >
                    <span className="w-5 h-5 rounded-full bg-[#1C1C1E] text-[#DCF24A] flex items-center justify-center">
                      <Check className="w-3 h-3" strokeWidth={3} />
                    </span>
                    {t('lists.all_done_desc', language)}
                  </motion.span>
                  <h1 id="completion-title" className="font-display text-[44px] leading-none tracking-[-0.03em] text-foreground">
                    {t('lists.all_done', language)}
                  </h1>
                  {listName && <p className="text-base text-foreground/80">{listName}</p>}
                </motion.div>

                {(itemsBought != null || spentText) && (
                  <motion.div {...rise(1.05)} className="flex gap-2.5">
                    {itemsBought != null && (
                      <div className="glass flex-1 rounded-3xl px-4 py-3.5">
                        <p className="text-[30px] font-light tracking-[-0.02em] text-foreground">{itemsBought}</p>
                        <p className="mt-0.5 text-[13px] text-muted-foreground">{t('items.purchased', language)}</p>
                      </div>
                    )}
                    {spentText && (
                      <div className="glass flex-1 rounded-3xl px-4 py-3.5">
                        <p className="text-[30px] font-light tracking-[-0.02em] text-foreground truncate">{spentText}</p>
                        <p className="mt-0.5 text-[13px] text-muted-foreground">{t('analytics.spent', language)}</p>
                      </div>
                    )}
                  </motion.div>
                )}

                <motion.div {...rise(1.2)} className="mt-auto pt-4 flex flex-col gap-2">
                  {onScanReceipt && (
                    <button
                      onClick={onScanReceipt}
                      className="h-14 pl-[22px] pr-1.5 rounded-full bg-[#1C1C1E] text-white dark:ring-1 dark:ring-white/15 flex items-center justify-between text-base font-medium hover:opacity-90"
                    >
                      {t('receipt.scanReceipt', language)}
                      <span className="w-11 h-11 rounded-full bg-[#DCF24A] text-[#1C1C1E] flex items-center justify-center">
                        <ArrowRight className="w-5 h-5" />
                      </span>
                    </button>
                  )}
                  <div className="flex gap-2">
                    {onArchive && (
                      <button
                        onClick={onArchive}
                        className="flex-1 h-[52px] rounded-full bg-white/70 dark:bg-white/10 border border-foreground/[0.12] flex items-center justify-center gap-2 text-[15px] font-medium text-foreground hover:opacity-90"
                      >
                        <Archive className="w-[18px] h-[18px]" />
                        {t('lists.archive', language)}
                      </button>
                    )}
                    <button
                      onClick={close}
                      autoFocus
                      className="flex-1 h-[52px] rounded-full bg-white/70 dark:bg-white/10 border border-foreground/[0.12] flex items-center justify-center text-[15px] font-medium text-foreground hover:opacity-90"
                    >
                      {t('common.done', language)}
                    </button>
                  </div>
                </motion.div>
              </div>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
