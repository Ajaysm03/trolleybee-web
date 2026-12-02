import React, { useState, useRef, useEffect } from 'react';
import { Sparkles, X, Send } from 'lucide-react';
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

export function ShoppingCoach() {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<Message[]>([INITIAL_MESSAGE]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // Auto-scroll to bottom when messages change
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, loading]);

  // Focus input when opened
  useEffect(() => {
    if (open) {
      setTimeout(() => inputRef.current?.focus(), 100);
    }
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

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  return (
    <>
      {/* Floating button */}
      {!open && (
        <button
          onClick={() => setOpen(true)}
          aria-label="Open AI Shopping Coach"
          // z-40 so dialogs and bottom sheets (z-50) cover it; sits above the floating nav bar on mobile
          className="fixed bottom-[calc(6.5rem+env(safe-area-inset-bottom))] right-4 z-40 w-12 h-12 sm:w-14 sm:h-14 rounded-full flex items-center justify-center shadow-lg transition-all hover:scale-105 active:scale-95 xl:bottom-6"
          style={{
            background: 'linear-gradient(135deg, #2E7D32, #43A047)',
            boxShadow: '0 4px 20px rgba(46,125,50,0.45)',
          }}
        >
          <Sparkles className="w-6 h-6 text-white" />
        </button>
      )}

      {/* Chat panel */}
      {open && (
        <div
          // Fits small phones: never wider than the screen minus margins, never taller than the space above the nav bar.
          className="fixed bottom-[calc(6.5rem+env(safe-area-inset-bottom))] right-3 sm:right-4 z-50 flex flex-col rounded-2xl overflow-hidden xl:bottom-6"
          style={{
            width: 'min(380px, calc(100vw - 24px))',
            height: 'min(520px, calc(100dvh - 9rem - env(safe-area-inset-bottom)))',
            background: 'rgba(255,255,255,0.08)',
            backdropFilter: 'blur(24px) saturate(180%)',
            WebkitBackdropFilter: 'blur(24px) saturate(180%)',
            border: '1px solid rgba(255,255,255,0.15)',
            boxShadow: '0 8px 40px rgba(0,0,0,0.35)',
          }}
        >
          {/* Header */}
          <div
            className="flex items-center justify-between px-4 py-3 flex-shrink-0"
            style={{ borderBottom: '1px solid rgba(255,255,255,0.12)' }}
          >
            <div className="flex items-center gap-2">
              <div
                className="w-7 h-7 rounded-full flex items-center justify-center"
                style={{ background: 'linear-gradient(135deg, #2E7D32, #43A047)' }}
              >
                <Sparkles className="w-3.5 h-3.5 text-white" />
              </div>
              <span className="font-semibold text-sm text-white">AI Shopping Coach</span>
            </div>
            <button
              onClick={() => setOpen(false)}
              aria-label="Close AI Shopping Coach"
              className="p-1 rounded-lg text-white/60 hover:text-white hover:bg-white/10 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Messages */}
          <div
            ref={scrollRef}
            className="flex-1 overflow-y-auto px-3 py-3 space-y-2"
            style={{ scrollBehavior: 'smooth' }}
          >
            {messages.map((msg, i) => (
              <div
                key={i}
                className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className="max-w-[85%] px-3 py-2 rounded-2xl text-sm leading-relaxed"
                  style={
                    msg.role === 'user'
                      ? {
                          background: 'linear-gradient(135deg, #2E7D32, #43A047)',
                          color: '#fff',
                          borderBottomRightRadius: 4,
                        }
                      : {
                          background: 'rgba(255,255,255,0.10)',
                          color: 'rgba(255,255,255,0.92)',
                          border: '1px solid rgba(255,255,255,0.12)',
                          borderBottomLeftRadius: 4,
                        }
                  }
                >
                  {msg.content}
                </div>
              </div>
            ))}

            {/* Typing indicator */}
            {loading && (
              <div className="flex justify-start">
                <div
                  className="px-3 py-2 rounded-2xl"
                  style={{
                    background: 'rgba(255,255,255,0.10)',
                    border: '1px solid rgba(255,255,255,0.12)',
                    borderBottomLeftRadius: 4,
                  }}
                >
                  <div className="flex items-center gap-1">
                    {[0, 1, 2].map(i => (
                      <div
                        key={i}
                        className="w-1.5 h-1.5 rounded-full bg-white/50 animate-bounce"
                        style={{ animationDelay: `${i * 0.15}s` }}
                      />
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Input */}
          <div
            className="flex items-center gap-2 px-3 py-3 flex-shrink-0"
            style={{ borderTop: '1px solid rgba(255,255,255,0.12)' }}
          >
            <input
              ref={inputRef}
              type="text"
              value={input}
              onChange={e => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Ask your shopping coach..."
              aria-label="Message to your shopping coach"
              disabled={loading}
              className="flex-1 px-3 py-2 rounded-xl text-sm text-white placeholder-white/40 outline-none disabled:opacity-60"
              style={{
                background: 'rgba(255,255,255,0.08)',
                border: '1px solid rgba(255,255,255,0.15)',
              }}
            />
            <button
              onClick={handleSend}
              disabled={!input.trim() || loading}
              className="w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0 transition-all hover:scale-105 active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed"
              style={{ background: 'linear-gradient(135deg, #2E7D32, #43A047)' }}
              aria-label="Send message"
            >
              <Send className="w-4 h-4 text-white" />
            </button>
          </div>
        </div>
      )}
    </>
  );
}
