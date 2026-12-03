import React, { useState, useRef, useCallback, useMemo, useEffect } from 'react';
import { Mic, MicOff, Loader2, Plus, RotateCcw, X, Check, Pencil, ChevronDown } from 'lucide-react';
import { parseGroceryInput } from '../../lib/unitDetection';
import { getLocalizedItemName, t, getLocalizedUnit } from '../../lib/i18n';
import { GlassArt, GlassTile, CATEGORY_ART, artForItem } from '../glass/GlassArt';
import { useData } from '../../lib/DataContext';
import { toast } from 'sonner';
import type { SupportedLanguage, ParsedItem } from '../../lib/types';
import { motion, AnimatePresence, useMotionValue, useTransform, animate } from 'motion/react';

// Map app language codes to BCP 47 locale tags for speech recognition
const SPEECH_LANG_MAP: Record<SupportedLanguage, string> = {
  en: 'en-US',
  ml: 'ml-IN',
  hi: 'hi-IN',
  ta: 'ta-IN',
  te: 'te-IN',
  kn: 'kn-IN',
};

const SWIPE_DISMISS_THRESHOLD = 120;

interface VoiceButtonProps {
  listId: string;
  language: SupportedLanguage;
  className?: string;
}

export function VoiceButton({ listId, language, className = '' }: VoiceButtonProps) {
  const [isListening, setIsListening] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [interimTranscript, setInterimTranscript] = useState('');
  const [parsedItems, setParsedItems] = useState<ParsedItem[]>([]);
  const [showPreview, setShowPreview] = useState(false);
  const [editingTranscript, setEditingTranscript] = useState(false);
  const [editedTranscript, setEditedTranscript] = useState('');
  const [removedIndices, setRemovedIndices] = useState<Set<number>>(new Set());
  const recognitionRef = useRef<any>(null);
  const retryTimerRef = useRef<ReturnType<typeof setTimeout>>();
  const dismissTimerRef = useRef<ReturnType<typeof setTimeout>>();
  const mountedRef = useRef(true);
  const editInputRef = useRef<HTMLInputElement>(null);
  const { addItems } = useData();

  // Swipe-to-dismiss: track sheet Y offset with motion value
  const sheetY = useMotionValue(0);
  const backdropOpacity = useTransform(sheetY, [0, 300], [1, 0.2]);
  const dragStartYRef = useRef<number | null>(null);
  const isDraggingRef = useRef(false);

  // On unmount: stop any recognition in progress and cancel pending timers, so
  // late callbacks don't set state on an unmounted component or keep the mic on.
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      clearTimeout(retryTimerRef.current);
      clearTimeout(dismissTimerRef.current);
      const recognition = recognitionRef.current;
      recognitionRef.current = null;
      if (recognition) {
        // Detach handlers first so abort() doesn't trigger onerror/onend callbacks.
        recognition.onstart = null;
        recognition.onresult = null;
        recognition.onerror = null;
        recognition.onend = null;
        try { recognition.abort(); } catch { /* already stopped */ }
      }
    };
  }, []);

  const isSupported = typeof window !== 'undefined' &&
    ('SpeechRecognition' in window || 'webkitSpeechRecognition' in window);

  const showTranscriptPreview = useCallback((text: string) => {
    setTranscript(text);
    setEditedTranscript(text);
    setInterimTranscript('');
    const parsed = parseGroceryInput(text);
    setParsedItems(parsed);
    setRemovedIndices(new Set());
    setShowPreview(true);
    setEditingTranscript(false);
    sheetY.set(0);
  }, [sheetY]);

  const confirmAdd = useCallback(async () => {
    const itemsToAdd = parsedItems.filter((_, i) => !removedIndices.has(i));
    if (itemsToAdd.length === 0) {
      toast.error(t('voice.error', language));
      return;
    }

    setIsProcessing(true);
    try {
      const items = itemsToAdd.map(p => ({
        canonical_name: p.canonical_name,
        display_name: getLocalizedItemName(p.canonical_name, language),
        quantity: p.quantity,
        unit: p.unit,
        category: p.category,
      }));

      await addItems(listId, items);
      toast.success(t('voice.added_items', language).replace('{count}', String(items.length)));
      setShowPreview(false);
      setTranscript('');
      setParsedItems([]);
      setRemovedIndices(new Set());
    } catch (err) {
      // DataContext already showed an error toast; keep the preview open to retry.
      console.error('Voice processing error:', err);
    } finally {
      setIsProcessing(false);
    }
  }, [listId, language, addItems, parsedItems, removedIndices]);

  const applyEditedTranscript = useCallback(() => {
    const trimmed = editedTranscript.trim();
    if (!trimmed) return;
    setTranscript(trimmed);
    const parsed = parseGroceryInput(trimmed);
    setParsedItems(parsed);
    setRemovedIndices(new Set());
    setEditingTranscript(false);
  }, [editedTranscript]);

  const dismissPreview = useCallback(() => {
    setShowPreview(false);
    setTranscript('');
    setInterimTranscript('');
    setParsedItems([]);
    setRemovedIndices(new Set());
    setEditingTranscript(false);
  }, []);

  const toggleRemoveItem = useCallback((index: number) => {
    setRemovedIndices(prev => {
      const next = new Set(prev);
      if (next.has(index)) {
        next.delete(index);
      } else {
        next.add(index);
      }
      return next;
    });
  }, []);

  // ── Swipe-to-dismiss handlers on drag handle area ──
  const handleDragHandlePointerDown = useCallback((e: React.PointerEvent) => {
    dragStartYRef.current = e.clientY;
    isDraggingRef.current = false;
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
  }, []);

  const handleDragHandlePointerMove = useCallback((e: React.PointerEvent) => {
    if (dragStartYRef.current === null) return;
    const delta = e.clientY - dragStartYRef.current;
    if (delta > 0) {
      isDraggingRef.current = true;
      sheetY.set(delta);
    }
  }, [sheetY]);

  const handleDragHandlePointerUp = useCallback(() => {
    if (dragStartYRef.current === null) return;
    const currentY = sheetY.get();
    dragStartYRef.current = null;

    if (currentY > SWIPE_DISMISS_THRESHOLD) {
      // Animate out then dismiss
      animate(sheetY, 600, { duration: 0.2 });
      clearTimeout(dismissTimerRef.current);
      dismissTimerRef.current = setTimeout(dismissPreview, 200);
    } else {
      // Snap back
      animate(sheetY, 0, { type: 'spring', stiffness: 400, damping: 30 });
    }
    isDraggingRef.current = false;
  }, [sheetY, dismissPreview]);

  const startListening = useCallback(() => {
    if (!isSupported) {
      toast.error(t('voice.not_supported', language));
      return;
    }

    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    const recognition = new SpeechRecognition();

    recognition.lang = SPEECH_LANG_MAP[language] || 'en-US';
    recognition.continuous = false;
    recognition.interimResults = true;
    recognition.maxAlternatives = 1;

    recognition.onstart = () => {
      setIsListening(true);
      setTranscript('');
      setInterimTranscript('');
    };

    recognition.onresult = (event: any) => {
      let final = '';
      let interim = '';

      for (let i = 0; i < event.results.length; i++) {
        const result = event.results[i];
        if (result.isFinal) {
          final += result[0].transcript;
        } else {
          interim += result[0].transcript;
        }
      }

      if (final) {
        setIsListening(false);
        showTranscriptPreview(final);
      } else {
        setInterimTranscript(interim);
      }
    };

    recognition.onerror = (event: any) => {
      console.error('Speech recognition error:', event.error);
      setIsListening(false);
      setInterimTranscript('');
      if (event.error !== 'aborted') {
        toast.error(t('voice.error', language));
      }
    };

    recognition.onend = () => {
      setIsListening(false);
    };

    recognitionRef.current = recognition;
    recognition.start();
  }, [isSupported, language, showTranscriptPreview]);

  const stopListening = useCallback(() => {
    if (recognitionRef.current) {
      recognitionRef.current.stop();
      setIsListening(false);
    }
  }, []);

  const retryListening = useCallback(() => {
    dismissPreview();
    clearTimeout(retryTimerRef.current);
    retryTimerRef.current = setTimeout(() => {
      if (mountedRef.current) startListening();
    }, 200);
  }, [dismissPreview, startListening]);

  const handleClick = () => {
    if (isListening) {
      stopListening();
    } else if (!isProcessing && !showPreview) {
      startListening();
    }
  };

  const activeItemCount = useMemo(
    () => parsedItems.filter((_, i) => !removedIndices.has(i)).length,
    [parsedItems, removedIndices]
  );

  return (
    <>
      {/* Mic Button */}
      <motion.button
        onClick={handleClick}
        disabled={isProcessing || !isSupported}
        aria-label={isListening ? t('voice.stop_aria', language) : isProcessing ? t('voice.processing', language) : t('voice.start_aria', language)}
        aria-pressed={isListening}
        className={`relative flex items-center justify-center rounded-full bg-[#1C1C1E] shadow-[0_10px_24px_rgba(28,28,30,0.28)] dark:ring-1 dark:ring-white/10 transition-all ${
          isListening
            ? 'w-16 h-16 ring-4 ring-[#DCF24A]'
            : isProcessing
              ? 'opacity-80 w-14 h-14'
              : 'hover:opacity-90 w-14 h-14'
        } ${!isSupported ? 'opacity-50 cursor-not-allowed' : ''} ${className}`}
        whileTap={{ scale: 0.9 }}
        animate={isListening ? { scale: [1, 1.1, 1] } : {}}
        transition={isListening ? { repeat: Infinity, duration: 1.5 } : {}}
      >
        {isProcessing ? (
          <Loader2 className="w-6 h-6 text-[#DCF24A] animate-spin" />
        ) : isListening ? (
          <MicOff className="w-7 h-7 text-[#DCF24A]" />
        ) : (
          <Mic className="w-6 h-6 text-[#DCF24A]" />
        )}

        {isListening && (
          <motion.div
            className="absolute inset-0 rounded-full border-[3px] border-[#DCF24A]"
            animate={{ scale: [1, 1.5], opacity: [0.6, 0] }}
            transition={{ repeat: Infinity, duration: 1.2 }}
          />
        )}
      </motion.button>

      {/* Live interim transcript while listening */}
      <AnimatePresence>
        {isListening && interimTranscript && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 10 }}
            className="fixed bottom-28 left-4 right-4 z-50 flex justify-center pointer-events-none"
          >
            <div className="glass-strong rounded-full shadow-xl px-5 py-3 max-w-sm">
              <div className="flex items-center gap-2">
                <div className="w-2.5 h-2.5 rounded-full bg-highlight ring-2 ring-[#1C1C1E]/20 animate-pulse flex-shrink-0" />
                <p className="text-sm text-muted-foreground italic truncate">
                  {interimTranscript}
                </p>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Transcript Preview Sheet */}
      <AnimatePresence>
        {showPreview && (
          <>
            {/* Backdrop — fades as sheet is dragged down */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              style={{ opacity: backdropOpacity }}
              onClick={dismissPreview}
              className="fixed inset-0 z-50 bg-black/30 backdrop-blur-sm"
            />

            {/* Bottom sheet — draggable via handle */}
            <motion.div
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%' }}
              transition={{ type: 'spring', damping: 28, stiffness: 300 }}
              className="fixed bottom-0 left-0 right-0 z-50"
            >
              <motion.div
                style={{ y: sheetY }}
                className="glass-strong rounded-t-[28px] shadow-2xl pb-[env(safe-area-inset-bottom)] max-h-[75dvh] flex flex-col"
              >
              {/* Drag handle — swipe down to dismiss */}
              <div
                className="flex flex-col items-center pt-3 pb-2 cursor-grab active:cursor-grabbing select-none touch-none"
                onPointerDown={handleDragHandlePointerDown}
                onPointerMove={handleDragHandlePointerMove}
                onPointerUp={handleDragHandlePointerUp}
                onPointerCancel={handleDragHandlePointerUp}
              >
                <div className="w-10 h-1 rounded-full bg-muted-foreground/30" />
                {/* Swipe hint — bouncing chevron that fades out after a few seconds */}
                <motion.div
                  className="flex flex-col items-center mt-1 pointer-events-none"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: [0, 0.6, 0.6, 0] }}
                  transition={{ duration: 2.5, times: [0, 0.15, 0.7, 1], delay: 0.4 }}
                >
                  <motion.div
                    animate={{ y: [0, 4, 0] }}
                    transition={{ duration: 0.8, repeat: 3, ease: 'easeInOut' }}
                  >
                    <ChevronDown className="w-4 h-4 text-muted-foreground/60" />
                  </motion.div>
                </motion.div>
              </div>

              {/* Header */}
              <div className="flex items-center justify-between px-5 pb-3 pt-1">
                <div className="flex items-center gap-2">
                  <span className="w-8 h-8 rounded-full bg-[#1C1C1E] flex items-center justify-center dark:ring-1 dark:ring-white/10">
                    <Mic className="w-4 h-4 text-[#DCF24A]" />
                  </span>
                  <h3 className="font-display text-2xl text-foreground">
                    {t('voice.heard', language)}
                  </h3>
                </div>
                <button
                  onClick={dismissPreview}
                  aria-label={t('voice.close_aria', language)}
                  className="w-9 h-9 flex items-center justify-center rounded-full glass-tile bg-[var(--glass-tile)] hover:opacity-80 transition-colors"
                >
                  <X className="w-4 h-4 text-muted-foreground" />
                </button>
              </div>

              {/* Transcript display */}
              <div className="px-5 pb-3">
                {editingTranscript ? (
                  <div className="flex gap-2">
                    <input
                      ref={editInputRef}
                      type="text"
                      value={editedTranscript}
                      onChange={(e) => setEditedTranscript(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') applyEditedTranscript();
                        if (e.key === 'Escape') setEditingTranscript(false);
                      }}
                      autoFocus
                      aria-label={t('voice.edit', language)}
                      className="flex-1 px-4 py-2.5 rounded-full border border-[var(--glass-border)] bg-[var(--glass-tile)] text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-highlight"
                    />
                    <button
                      onClick={applyEditedTranscript}
                      aria-label={t('voice.apply_aria', language)}
                      className="w-10 h-10 flex items-center justify-center rounded-full bg-primary text-primary-foreground hover:opacity-90 transition-colors"
                    >
                      <Check className="w-4 h-4" />
                    </button>
                  </div>
                ) : (
                  <div className="flex items-start gap-2">
                    <div className="flex-1 glass-tile bg-[var(--glass-tile)] rounded-3xl px-4 py-3">
                      <p className="font-display text-lg text-foreground leading-snug">
                        "{transcript}"
                      </p>
                    </div>
                    <button
                      onClick={() => {
                        setEditingTranscript(true);
                        setEditedTranscript(transcript);
                        setTimeout(() => editInputRef.current?.focus(), 50);
                      }}
                      className="p-2.5 rounded-full hover:bg-muted transition-colors flex-shrink-0 mt-0.5"
                      title={t('voice.edit', language)}
                      aria-label={t('voice.edit', language)}
                    >
                      <Pencil className="w-3.5 h-3.5 text-muted-foreground" />
                    </button>
                  </div>
                )}
              </div>

              {/* Parsed items list */}
              <div className="flex-1 overflow-y-auto px-5 pb-2 touch-auto">
                {parsedItems.length > 0 ? (
                  <>
                    <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-2">
                      {t('voice.items_found', language).replace('{count}', String(parsedItems.length))}
                    </p>
                    <div className="space-y-1.5">
                      {parsedItems.map((item, index) => {
                        const isRemoved = removedIndices.has(index);
                        const itemArt = artForItem(item.canonical_name || item.name, item.category);
                        const localizedName = getLocalizedItemName(item.canonical_name, language);
                        const localizedUnit = getLocalizedUnit(item.unit, language);

                        return (
                          <motion.div
                            key={`${item.canonical_name}-${index}`}
                            initial={{ opacity: 0, x: -8 }}
                            animate={{ opacity: isRemoved ? 0.4 : 1, x: 0 }}
                            transition={{ duration: 0.2, delay: index * 0.05 }}
                            className={`flex items-center gap-3 p-2.5 rounded-3xl border transition-colors ${
                              isRemoved
                                ? 'border-[var(--glass-border)] bg-muted/30'
                                : 'border-[var(--glass-border)] bg-[var(--glass-tile)]'
                            }`}
                          >
                            <GlassTile art={itemArt} size={40} />
                            <div className="flex-1 min-w-0">
                              <p className={`text-sm font-medium truncate ${
                                isRemoved ? 'line-through text-muted-foreground' : 'text-foreground'
                              }`}>
                                {localizedName}
                              </p>
                              <p className="text-xs text-muted-foreground flex items-center">
                                {item.quantity} {localizedUnit}
                                <span className="mx-1.5">&middot;</span>
                                <GlassArt art={CATEGORY_ART[item.category] ?? 'box'} size={14} className="mr-1 inline-block" /> {item.category}
                              </p>
                            </div>
                            <button
                              onClick={() => toggleRemoveItem(index)}
                              aria-label={(isRemoved ? t('voice.restore_aria', language) : t('voice.remove_aria', language)).replace('{name}', localizedName)}
                              className={`p-2 rounded-full transition-colors flex-shrink-0 ${
                                isRemoved
                                  ? 'bg-highlight text-highlight-foreground hover:opacity-90'
                                  : 'hover:bg-destructive/10 text-destructive'
                              }`}
                            >
                              {isRemoved ? (
                                <RotateCcw className="w-4 h-4" />
                              ) : (
                                <X className="w-4 h-4" />
                              )}
                            </button>
                          </motion.div>
                        );
                      })}
                    </div>
                  </>
                ) : (
                  <div className="text-center py-6">
                    <p className="text-sm text-muted-foreground">
                      {t('voice.no_items_found', language)}
                    </p>
                  </div>
                )}
              </div>

              {/* Action buttons */}
              <div className="px-5 py-4 border-t border-[var(--glass-border)] flex gap-3 pb-[max(1rem,env(safe-area-inset-bottom))]">
                <button
                  onClick={retryListening}
                  className="flex items-center justify-center gap-2 px-4 py-3 rounded-full glass-tile bg-[var(--glass-tile)] text-foreground hover:opacity-80 transition-colors text-sm font-medium"
                >
                  <RotateCcw className="w-4 h-4" />
                  {t('voice.try_again', language)}
                </button>
                <button
                  onClick={confirmAdd}
                  disabled={activeItemCount === 0 || isProcessing}
                  className="flex-1 flex items-center justify-center gap-2 px-4 py-3 rounded-full bg-primary text-primary-foreground hover:opacity-90 disabled:opacity-50 disabled:cursor-not-allowed transition-colors text-sm font-medium"
                >
                  {isProcessing ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Plus className="w-4 h-4" />
                  )}
                  {t('voice.add_all', language)} ({activeItemCount})
                </button>
              </div>
            </motion.div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </>
  );
}