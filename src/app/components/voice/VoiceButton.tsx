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

  // The sheet opens as soon as listening starts (design: "Add by voice" sheet with a big mic).
  const sheetOpen = isListening || showPreview;

  const closeSheet = useCallback(() => {
    if (recognitionRef.current && isListening) {
      try { recognitionRef.current.abort(); } catch { /* already stopped */ }
      setIsListening(false);
    }
    dismissPreview();
  }, [isListening, dismissPreview]);

  // Big mic inside the sheet: stop while listening, otherwise listen again.
  const handleBigMic = () => {
    if (isListening) {
      stopListening();
    } else if (!isProcessing) {
      // Listen again without closing the sheet (Try again)
      setTranscript('');
      setParsedItems([]);
      setRemovedIndices(new Set());
      setEditingTranscript(false);
      startListening();
    }
  };

  // e.g. "English (United States)" for the recogniser's language
  const speechLangName = useMemo(() => {
    const tag = SPEECH_LANG_MAP[language] || 'en-US';
    try {
      return new Intl.DisplayNames([tag], { type: 'language' }).of(tag) ?? tag;
    } catch {
      return tag;
    }
  }, [language]);

  const liveText = isListening ? interimTranscript : transcript;

  return (
    <>
      {/* Mic Button (sits inside the quick-add pill) */}
      <motion.button
        type="button"
        onClick={handleClick}
        disabled={isProcessing || !isSupported}
        aria-label={isListening ? t('voice.stop_aria', language) : isProcessing ? t('voice.processing', language) : t('voice.start_aria', language)}
        aria-pressed={isListening}
        className={`relative flex-shrink-0 w-11 h-11 flex items-center justify-center rounded-full transition-colors ${
          isListening
            ? 'bg-[#1C1C1E] text-[#DCF24A] dark:ring-1 dark:ring-white/15'
            : 'bg-white/80 dark:bg-white/10 text-foreground hover:bg-white'
        } ${!isSupported ? 'opacity-50 cursor-not-allowed' : ''} ${className}`}
        whileTap={{ scale: 0.9 }}
      >
        {isProcessing ? (
          <Loader2 className="w-[18px] h-[18px] animate-spin" />
        ) : isListening ? (
          <MicOff className="w-[18px] h-[18px]" />
        ) : (
          <Mic className="w-[18px] h-[18px]" />
        )}
      </motion.button>

      {/* Add-by-voice sheet */}
      <AnimatePresence>
        {sheetOpen && (
          <>
            {/* Backdrop — fades as sheet is dragged down */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              style={{ opacity: backdropOpacity }}
              onClick={closeSheet}
              className="fixed inset-0 z-50 bg-[rgba(28,28,30,0.22)]"
            />

            {/* Floating sheet — draggable via handle */}
            <motion.div
              initial={{ y: 60, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: '100%', opacity: 0 }}
              transition={{ duration: 0.5, ease: [0.2, 0.8, 0.2, 1] }}
              className="fixed z-50 left-2 right-2 bottom-[max(0.5rem,env(safe-area-inset-bottom))] sm:left-1/2 sm:right-auto sm:w-[440px] sm:-translate-x-1/2"
            >
              <motion.section
                role="dialog"
                aria-modal="true"
                aria-labelledby="voice-sheet-title"
                style={{ y: sheetY }}
                className="glass-strong rounded-[36px] shadow-[0_-10px_40px_rgba(90,46,16,0.12)] max-h-[calc(100dvh-92px)] flex flex-col px-[18px] pb-[18px]"
              >
              {/* Drag handle — swipe down to dismiss */}
              <div
                className="flex flex-col items-center pt-2.5 pb-1 cursor-grab active:cursor-grabbing select-none touch-none"
                onPointerDown={handleDragHandlePointerDown}
                onPointerMove={handleDragHandlePointerMove}
                onPointerUp={handleDragHandlePointerUp}
                onPointerCancel={handleDragHandlePointerUp}
              >
                <div className="w-10 h-[5px] rounded-full bg-foreground/20" />
                {showPreview && (
                  <motion.div
                    className="flex flex-col items-center mt-0.5 pointer-events-none"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: [0, 0.6, 0.6, 0] }}
                    transition={{ duration: 2.5, times: [0, 0.15, 0.7, 1], delay: 0.4 }}
                  >
                    <motion.div animate={{ y: [0, 4, 0] }} transition={{ duration: 0.8, repeat: 3, ease: 'easeInOut' }}>
                      <ChevronDown className="w-4 h-4 text-muted-foreground/60" />
                    </motion.div>
                  </motion.div>
                )}
              </div>

              <div className="relative flex items-center justify-center pb-1">
                <h2 id="voice-sheet-title" className="text-[26px] leading-[1.1] font-light tracking-[-0.02em] text-foreground text-center">
                  {isListening ? t('voice.listening', language) : t('voice.heard', language)}
                </h2>
                <button
                  onClick={closeSheet}
                  aria-label={t('voice.close_aria', language)}
                  className="absolute right-0 w-11 h-11 flex items-center justify-center rounded-full bg-foreground/[0.06] text-foreground hover:opacity-80"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="flex-1 min-h-0 overflow-y-auto touch-auto flex flex-col gap-3.5 pt-2">
                {/* Big mic with pulse rings */}
                <div className="flex flex-col items-center gap-2.5">
                  <div className="relative w-[132px] h-[132px] flex items-center justify-center">
                    {isListening && (
                      <>
                        <span aria-hidden="true" className="absolute w-[92px] h-[92px] rounded-full bg-highlight" style={{ animation: 'os-ring 1.8s ease-out infinite' }} />
                        <span aria-hidden="true" className="absolute w-[92px] h-[92px] rounded-full bg-highlight" style={{ animation: 'os-ring 1.8s 0.9s ease-out infinite' }} />
                      </>
                    )}
                    <button
                      type="button"
                      onClick={handleBigMic}
                      disabled={isProcessing}
                      aria-pressed={isListening}
                      aria-label={isListening ? t('voice.stop_aria', language) : t('voice.try_again', language)}
                      title={isListening ? t('voice.stop_aria', language) : t('voice.try_again', language)}
                      className="relative w-[92px] h-[92px] rounded-full bg-[#1C1C1E] text-[#DCF24A] flex items-center justify-center shadow-[0_14px_30px_rgba(28,28,30,0.28),inset_0_1px_0_rgba(255,255,255,0.18)] dark:ring-1 dark:ring-white/15 active:scale-95 transition-transform disabled:opacity-70"
                    >
                      {isListening ? <Mic className="w-[34px] h-[34px]" /> : <RotateCcw className="w-[30px] h-[30px]" />}
                    </button>
                  </div>
                  <div role="status" className="flex items-center gap-2 text-sm text-foreground/80">
                    {isListening && (
                      <span aria-hidden="true" className="h-4 flex items-center gap-[3px]">
                        {[0, 1, 2, 3].map(k => (
                          <motion.span
                            key={k}
                            className="w-[3px] h-4 rounded-sm bg-foreground origin-center"
                            animate={{ scaleY: [0.35, 1, 0.35] }}
                            transition={{ duration: 0.9, delay: k * 0.15, repeat: Infinity, ease: 'easeInOut' }}
                          />
                        ))}
                      </span>
                    )}
                    <span>
                      <strong className="font-semibold">
                        {isListening ? t('voice.listening', language) : isProcessing ? t('voice.processing', language) : t('voice.tap_to_speak', language)}
                      </strong>
                      {' · '}{speechLangName}
                    </span>
                  </div>

                  {/* Transcript (live while listening; editable afterwards) */}
                  {editingTranscript ? (
                    <div className="w-full flex gap-2">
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
                        className="flex-1 min-w-0 h-12 px-4 rounded-[22px] border border-[var(--glass-border)] bg-white/60 dark:bg-white/10 text-foreground text-base focus:outline-none focus:ring-2 focus:ring-highlight"
                      />
                      <button
                        onClick={applyEditedTranscript}
                        aria-label={t('voice.apply_aria', language)}
                        className="w-12 h-12 flex-shrink-0 flex items-center justify-center rounded-full bg-[#1C1C1E] text-[#DCF24A] hover:opacity-90"
                      >
                        <Check className="w-5 h-5" />
                      </button>
                    </div>
                  ) : liveText ? (
                    <div className="w-full flex items-start gap-1">
                      <blockquote className="flex-1 m-0 px-4 py-3 rounded-[22px] bg-white/60 dark:bg-white/10 border border-[var(--glass-border)] font-display italic text-lg leading-[1.35] text-foreground text-center">
                        “{liveText}”
                      </blockquote>
                      {showPreview && !isListening && (
                        <button
                          onClick={() => {
                            setEditingTranscript(true);
                            setEditedTranscript(transcript);
                            setTimeout(() => editInputRef.current?.focus(), 50);
                          }}
                          className="w-11 h-11 flex-shrink-0 flex items-center justify-center rounded-full hover:bg-muted transition-colors"
                          title={t('voice.edit', language)}
                          aria-label={t('voice.edit', language)}
                        >
                          <Pencil className="w-4 h-4 text-muted-foreground" />
                        </button>
                      )}
                    </div>
                  ) : null}
                </div>

                {/* Parsed items */}
                {showPreview && !isListening && (
                  parsedItems.length > 0 ? (
                    <>
                      <div className="flex items-baseline justify-between px-0.5">
                        <h3 className="text-lg font-medium text-foreground">
                          {t('voice.items_found', language).replace('{count}', String(activeItemCount))}
                        </h3>
                      </div>
                      <ul className="m-0 p-0 list-none flex flex-col gap-2">
                        {parsedItems.map((item, index) => {
                          const isRemoved = removedIndices.has(index);
                          const itemArt = artForItem(item.canonical_name || item.name, item.category);
                          const localizedName = getLocalizedItemName(item.canonical_name, language);
                          const localizedUnit = getLocalizedUnit(item.unit, language);

                          return (
                            <motion.li
                              key={`${item.canonical_name}-${index}`}
                              initial={{ opacity: 0, y: 14 }}
                              animate={{ opacity: isRemoved ? 0.45 : 1, y: 0 }}
                              transition={{ duration: 0.5, delay: 0.2 + index * 0.12, ease: [0.2, 0.8, 0.2, 1] }}
                              className="h-16 pl-2 pr-1.5 rounded-[22px] bg-white/60 dark:bg-white/10 border border-[var(--glass-border)] flex items-center gap-3"
                            >
                              <GlassTile art={itemArt} size={48} radius={16} fill={0.8} />
                              <div className="flex-1 min-w-0 flex flex-col">
                                <span className={`text-base font-medium truncate ${isRemoved ? 'line-through text-muted-foreground' : 'text-foreground'}`}>
                                  {localizedName}
                                </span>
                                <span className="text-[13px] text-muted-foreground flex items-center">
                                  {item.quantity} {localizedUnit}
                                  <span className="mx-1.5">&middot;</span>
                                  <GlassArt art={CATEGORY_ART[item.category] ?? 'box'} size={14} className="mr-1 inline-block" /> {item.category}
                                </span>
                              </div>
                              <button
                                onClick={() => toggleRemoveItem(index)}
                                aria-label={(isRemoved ? t('voice.restore_aria', language) : t('voice.remove_aria', language)).replace('{name}', localizedName)}
                                className={`w-11 h-11 flex-shrink-0 rounded-full flex items-center justify-center transition-colors ${
                                  isRemoved
                                    ? 'bg-highlight text-highlight-foreground hover:opacity-90'
                                    : 'bg-foreground/[0.06] text-foreground hover:bg-destructive/10 hover:text-destructive'
                                }`}
                              >
                                {isRemoved ? <RotateCcw className="w-4 h-4" /> : <X className="w-4 h-4" />}
                              </button>
                            </motion.li>
                          );
                        })}
                      </ul>
                    </>
                  ) : (
                    <p className="text-center py-4 text-sm text-muted-foreground">{t('voice.no_items_found', language)}</p>
                  )
                )}
              </div>

              {/* Actions */}
              <div className="pt-3.5 flex gap-2.5">
                <button
                  onClick={closeSheet}
                  className="w-[116px] flex-shrink-0 h-14 rounded-full bg-white/75 dark:bg-white/10 border border-foreground/[0.12] text-foreground text-base font-medium hover:opacity-90"
                >
                  {t('common.cancel', language)}
                </button>
                <button
                  onClick={confirmAdd}
                  disabled={!showPreview || isListening || activeItemCount === 0 || isProcessing}
                  className="flex-1 min-w-0 h-14 pl-5 pr-1.5 rounded-full bg-[#1C1C1E] text-white dark:ring-1 dark:ring-white/15 flex items-center justify-between gap-2 text-base font-medium hover:opacity-90 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <span className="truncate">{t('voice.add_all', language)} ({activeItemCount})</span>
                  <span className="w-11 h-11 flex-shrink-0 rounded-full bg-[#DCF24A] text-[#1C1C1E] flex items-center justify-center">
                    {isProcessing ? <Loader2 className="w-5 h-5 animate-spin" /> : <Plus className="w-5 h-5" strokeWidth={2.2} />}
                  </span>
                </button>
              </div>
            </motion.section>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </>
  );
}
