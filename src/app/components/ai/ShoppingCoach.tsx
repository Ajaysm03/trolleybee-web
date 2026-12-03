import React, { useState, useRef, useEffect } from 'react';
import { useLocation } from 'react-router';
import { X, ArrowRight } from 'lucide-react';
import { useAuth } from '../../lib/AuthContext';
import { apiFetch, ApiError } from '../../lib/api';

interface Message {
  role: 'user' | 'assistant';
  content: string;
}

const INITIAL_MESSAGE: Message = {
  role: 'assistant',
  content: "Hi! I'm your TrolleyBee shopping coach. Ask me anything — budgeting, meal planning, or what to buy this week.",
};

/** Quick prompts shown before the first question (they only fill the message box). */
const SUGGESTIONS = ['Am I over budget?', 'Cheaper swaps'];

/** The four-point sparkle from the design (lucide's Sparkles is close but busier). */
function SparkleIcon({ size = 18, twinkle = false }: { size?: number; twinkle?: boolean }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      style={twinkle ? { animation: 'os-twinkle 3.2s ease-in-out infinite' } : undefined}
    >
      <path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z" />
      {twinkle && <path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z" />}
    </svg>
  );
}

export function ShoppingCoach() {
  const { user } = useAuth();
  const location = useLocation();
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<Message[]>([INITIAL_MESSAGE]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // As in the design, the coach is opened from the wide "Ask the coach" pill on
  // the Assistant page only; other tabs keep their content uncovered.
  const extended = location.pathname.startsWith('/ai');

  // Auto-scroll to bottom when messages change
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, loading]);

  // Focus input when opened; Escape closes the sheet
  useEffect(() => {
    if (!open) return;
    const timer = setTimeout(() => inputRef.current?.focus(), 100);
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    window.addEventListener('keydown', onKey);
    return () => { clearTimeout(timer); window.removeEventListener('keydown', onKey); };
  }, [open]);

  const handleSend = async () => {
    const message = input.trim();
    if (!message || loading) return;

    const userMsg: Message = { role: 'user', content: message };
    setMessages(prev => [...prev, userMsg]);
    setInput('');
    setLoading(true);

    try {
      // The coach replies with plain JSON: { reply: string } (no streaming).
      const data = await apiFetch<{ reply?: string }>('/ai/coach', {
        method: 'POST',
        body: JSON.stringify({
          message,
          history: messages,
          familyGroupId: user?.family_group_id,
        }),
      });

      const reply = typeof data?.reply === 'string' && data.reply.trim()
        ? data.reply
        : 'Sorry, I could not get a response right now.';
      setMessages(prev => [...prev, { role: 'assistant', content: reply }]);
    } catch (err) {
      const isQuota = err instanceof ApiError && err.status === 429;
      setMessages(prev => [...prev, {
        role: 'assistant',
        content: isQuota
          ? "Your family has used today's AI allowance. Please try again tomorrow."
          : 'Sorry, I ran into an issue. Please try again in a moment.',
      }]);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    handleSend();
  };

  const pickSuggestion = (text: string) => {
    setInput(text);
    inputRef.current?.focus();
  };

  const showSuggestions = messages.length === 1 && !loading;

  return (
    <>
      {/* Trigger — dark pill with a lime sparkle circle, above the floating nav */}
      {!open && extended && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label="Open AI Shopping Coach"
          // z-40 so dialogs and bottom sheets (z-50) cover it
          className={`fixed right-5 z-40 h-[52px] rounded-full bg-[#1C1C1E] text-white flex items-center gap-2 text-[15px] font-medium transition-transform hover:scale-[1.03] active:scale-95 bottom-[calc(7.25rem+env(safe-area-inset-bottom))] xl:bottom-6 dark:ring-1 dark:ring-white/10 ${
            extended ? 'pl-2 pr-5' : 'w-[52px] justify-center'
          }`}
          style={{ boxShadow: '0 14px 30px rgba(28,28,30,0.28)' }}
        >
          <span className="w-9 h-9 rounded-full bg-[#DCF24A] text-[#1C1C1E] flex items-center justify-center shrink-0">
            <SparkleIcon size={18} />
          </span>
          {extended && <span aria-hidden="true">Ask the coach</span>}
        </button>
      )}

      {/* Bottom sheet */}
      {open && (
        <div className="fixed inset-0 z-50">
          {/* Dim backdrop — tap to close */}
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-[rgba(60,40,48,0.16)] dark:bg-black/40"
            onClick={() => setOpen(false)}
          />

          <form
            role="dialog"
            aria-modal="true"
            aria-label="AI Shopping Coach"
            onSubmit={handleSubmit}
            className="absolute left-0 right-0 bottom-0 top-16 m-0 flex flex-col rounded-t-[36px] border border-[var(--glass-border)] sm:left-auto sm:right-4 sm:bottom-4 sm:top-auto sm:w-[420px] sm:h-[min(680px,calc(100dvh-2rem))] sm:rounded-[36px]"
            style={{
              background: 'var(--glass-strong)',
              backdropFilter: 'blur(40px) saturate(1.3)',
              WebkitBackdropFilter: 'blur(40px) saturate(1.3)',
              boxShadow: '0 -20px 60px rgba(120,70,80,0.14)',
              animation: 'gb-settle 500ms cubic-bezier(.2,.8,.2,1) both',
            }}
          >
            {/* Drag handle */}
            <div aria-hidden="true" className="self-center w-11 h-[5px] mt-2.5 rounded-full bg-foreground/20" />

            {/* Header */}
            <header className="pt-3 pb-3 pl-5 pr-4 flex items-center gap-3">
              <span aria-hidden="true" className="shrink-0 w-12 h-12 rounded-[18px] bg-[#DCF24A] text-[#1C1C1E] flex items-center justify-center">
                <SparkleIcon size={24} twinkle />
              </span>
              <span className="flex-1 min-w-0 font-display text-[22px] text-foreground">Shopping coach</span>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close AI Shopping Coach"
                className="shrink-0 w-11 h-11 rounded-full glass-tile bg-[var(--glass-tile)] text-foreground flex items-center justify-center transition-colors hover:bg-[var(--glass-strong)]"
              >
                <X className="w-[18px] h-[18px]" strokeWidth={2.2} />
              </button>
            </header>

            {/* Messages */}
            <div
              ref={scrollRef}
              role="log"
              aria-live="polite"
              className="flex-1 min-h-0 overflow-y-auto px-4 py-2 flex flex-col gap-2.5"
              style={{ scrollBehavior: 'smooth' }}
            >
              {messages.map((msg, i) => (
                <div
                  key={i}
                  className={
                    msg.role === 'user'
                      ? 'glass-rise self-end max-w-[78%] px-4 py-3 rounded-[22px_22px_6px_22px] bg-[#1C1C1E] text-white text-[15px] leading-[1.4] whitespace-pre-wrap break-words dark:ring-1 dark:ring-white/10'
                      : 'glass-rise self-start max-w-[88%] px-4 py-3.5 rounded-[22px_22px_22px_6px] bg-[var(--glass-strong)] border border-[var(--glass-border)] text-foreground text-[15px] leading-[1.45] whitespace-pre-wrap break-words shadow-[0_8px_20px_rgba(120,70,80,0.08)]'
                  }
                >
                  {msg.content}
                </div>
              ))}

              {/* Typing indicator */}
              {loading && (
                <div className="self-start px-4 py-3.5 rounded-[22px_22px_22px_6px] bg-[var(--glass-strong)] border border-[var(--glass-border)]">
                  <div className="flex items-center gap-1" aria-label="Coach is typing">
                    {[0, 1, 2].map(i => (
                      <span
                        key={i}
                        className="w-1.5 h-1.5 rounded-full bg-foreground/40 animate-bounce"
                        style={{ animationDelay: `${i * 0.15}s` }}
                      />
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Suggestion chips */}
            {showSuggestions && (
              <div className="px-4 pt-2 flex gap-2 flex-wrap">
                {SUGGESTIONS.map((label) => (
                  <button
                    key={label}
                    type="button"
                    onClick={() => pickSuggestion(label)}
                    className="h-11 px-4 rounded-full glass-tile bg-[var(--glass-strong)] text-sm font-medium text-foreground transition-colors hover:bg-[var(--glass-tile)]"
                  >
                    {label}
                  </button>
                ))}
              </div>
            )}

            {/* Input */}
            <div className="px-4 pt-2.5 pb-[max(2.125rem,calc(env(safe-area-inset-bottom)+1rem))] sm:pb-5 flex flex-col gap-1">
              <label htmlFor="coach-in" className="section-label pl-1.5">Message</label>
              <div className="h-14 pl-[18px] pr-1.5 rounded-full bg-[var(--glass-strong)] border border-[var(--glass-border)] flex items-center gap-2 shadow-[0_10px_24px_rgba(120,70,80,0.1)] focus-within:ring-2 focus-within:ring-ring/40">
                <input
                  id="coach-in"
                  ref={inputRef}
                  type="text"
                  value={input}
                  onChange={e => setInput(e.target.value)}
                  placeholder="Ask your shopping coach..."
                  aria-label="Message to your shopping coach"
                  disabled={loading}
                  autoComplete="off"
                  className="flex-1 min-w-0 h-11 bg-transparent border-0 text-[15px] text-foreground placeholder:text-muted-foreground outline-none disabled:opacity-60"
                />
                <button
                  type="submit"
                  disabled={!input.trim() || loading}
                  aria-label="Send message"
                  className="shrink-0 w-11 h-11 rounded-full bg-[#1C1C1E] text-[#DCF24A] flex items-center justify-center transition-transform active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed dark:ring-1 dark:ring-white/10"
                >
                  <ArrowRight className="w-[18px] h-[18px]" strokeWidth={2.2} />
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </>
  );
}
