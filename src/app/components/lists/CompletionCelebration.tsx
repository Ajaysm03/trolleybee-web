import React, { useEffect, useRef, useCallback } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { t } from '../../lib/i18n';
import type { SupportedLanguage } from '../../lib/types';
import { GlassTile, artForListIcon } from '../glass/GlassArt';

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
  onComplete?: () => void;
}

export function CompletionCelebration({ show, language, listIcon = '🎉', onComplete }: CompletionCelebrationProps) {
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
        ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
        onCompleteRef.current?.();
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

  return (
    <AnimatePresence>
      {show && (
        <>
          {/* Canvas for confetti particles */}
          <canvas
            ref={canvasRef}
            className="fixed inset-0 z-[60] pointer-events-none"
          />

          {/* Celebration message overlay */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.3 }}
            className="fixed inset-0 z-[59] flex items-center justify-center pointer-events-none"
          >
            <motion.div
              initial={{ scale: 0, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.8, opacity: 0 }}
              transition={{ type: 'spring', damping: 12, stiffness: 200, delay: 0.1 }}
              className="glass-strong rounded-[28px] shadow-2xl px-8 py-7 text-center max-w-xs mx-4"
            >
              <motion.div
                animate={{ scale: [1, 1.2, 1], rotate: [0, 10, -10, 0] }}
                transition={{ duration: 0.6, delay: 0.3 }}
                className="flex justify-center mb-4"
              >
                <GlassTile art={artForListIcon(listIcon)} size={88} glow="#DCF24A" />
              </motion.div>
              <h3 className="font-display text-[28px] leading-tight text-foreground mb-1">
                {t('lists.all_done', language)}
              </h3>
              <p className="text-sm text-muted-foreground">
                {t('lists.all_done_desc', language)}
              </p>
            </motion.div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}