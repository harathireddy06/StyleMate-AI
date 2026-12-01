import React, { useEffect, useRef, useState } from 'react';
import { ExternalLink, Send, Trash2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { auth } from '../lib/firebase';
import { apiFetch } from '../lib/apiClient';

interface ChatSuggestedProduct {
  id: string;
  name: string;
  brand: string;
  storeName: string;
  price: number;
  currency: string;
  productUrl: string;
  isDemoData: boolean;
}

const EXAMPLE_PROMPTS = [
  'What should I wear to college tomorrow?',
  'Suggest a casual outfit under ₹1,500.',
  'How can I style my black trousers?',
  'Suggest an outfit for a wedding.',
  'What footwear goes with an ivory silk kurta?',
];

function renderInlineBold(text: string): React.ReactNode {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-[#141413]">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

function renderFormattedReply(content: string): React.ReactNode {
  const lines = content.split(/\r?\n/);
  return (
    <div className="space-y-1.5 leading-relaxed">
      {lines.map((rawLine, idx) => {
        const line = rawLine.trim();
        if (!line) return <div key={idx} className="h-1" />;

        // Heading line like "**Outfit Idea**" or "### Outfit Idea"
        if (/^#{1,3}\s+/.test(line)) {
          return (
            <div key={idx} className="font-semibold text-[#141413] pt-1">
              {renderInlineBold(line.replace(/^#{1,3}\s+/, ''))}
            </div>
          );
        }
        if (/^\*\*[^*]+\*\*:?$/.test(line)) {
          return (
            <div key={idx} className="font-semibold text-[#141413] pt-1">
              {line.replace(/\*\*/g, '')}
            </div>
          );
        }

        // Bullet line
        if (/^[-*•]\s+/.test(line)) {
          return (
            <div key={idx} className="flex items-start gap-2 pl-1">
              <span className="text-[#6E5A44] mt-0.5">•</span>
              <span className="flex-1">{renderInlineBold(line.replace(/^[-*•]\s+/, ''))}</span>
            </div>
          );
        }

        // Numbered line
        const numMatch = line.match(/^(\d+\.)\s+(.*)$/);
        if (numMatch) {
          return (
            <div key={idx} className="flex items-start gap-2 pl-1">
              <span className="font-semibold text-[#6E5A44] shrink-0">{numMatch[1]}</span>
              <span className="flex-1">{renderInlineBold(numMatch[2])}</span>
            </div>
          );
        }

        return <p key={idx}>{renderInlineBold(line)}</p>;
      })}
    </div>
  );
}

export const FashionChatbotPage: React.FC = () => {
  const { profile, wardrobe, chatMessages, appendChatMessage, clearChatHistory } = useAuth();
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [pendingUserText, setPendingUserText] = useState<string | null>(null);
  const [pendingBaselineCount, setPendingBaselineCount] = useState<number>(0);
  const [streamingReply, setStreamingReply] = useState<string>('');
  const [streamingProducts, setStreamingProducts] = useState<ChatSuggestedProduct[]>([]);
  const [streamingIsDemo, setStreamingIsDemo] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chatMessages.length, pendingUserText, streamingReply, streamingProducts.length]);

  const buildCompactContext = () => {
    const compactProfile = profile
      ? {
          displayName: profile.displayName,
          genderPreference: profile.genderPreference,
          preferredStyles: profile.preferredStyles,
          preferredColors: profile.preferredColors,
          budgetMax: profile.budgetMax,
          comfortPreferences: profile.comfortPreferences,
          preferredFits: profile.preferredFits,
          colorProfile: profile.colorProfile
            ? {
                season: profile.colorProfile.season,
                undertone: profile.colorProfile.undertone,
                bestColors: profile.colorProfile.bestColors,
              }
            : undefined,
        }
      : undefined;

    // Omit large base64 imageUrl strings so chat requests stay fast and lightweight
    const compactWardrobe = wardrobe.slice(0, 20).map((w) => ({
      id: w.id,
      name: w.name,
      category: w.category,
      clothingType: w.clothingType,
      colors: w.colors,
      style: w.style,
      brand: w.brand,
      size: w.size,
    }));

    return { compactProfile, compactWardrobe };
  };

  const handleSend = async (promptText?: string) => {
    const message = (promptText ?? input).trim();
    if (!message || sending) return;

    setError(null);
    if (!promptText) setInput('');
    setSending(true);
    setPendingBaselineCount(chatMessages.length);
    setPendingUserText(message);
    setStreamingReply('');
    setStreamingProducts([]);
    setStreamingIsDemo(false);

    const history = chatMessages.slice(-8).map((m) => ({ role: m.role, content: m.content }));
    const { compactProfile, compactWardrobe } = buildCompactContext();

    // Persist user message in background without blocking the immediate AI response
    const persistUserPromise = appendChatMessage({
      role: 'user',
      content: message,
    }).catch((err) => {
      console.error('Failed to save user chat message:', err);
    });

    try {
      const token = auth.currentUser ? await auth.currentUser.getIdToken() : '';
      const response = await fetch('/api/ai/chat/stream', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          message,
          history,
          profile: compactProfile,
          wardrobe: compactWardrobe,
        }),
      });

      if (!response.ok || !response.body) {
        // Fallback to non-streaming JSON route if stream unavailable
        const fallback = await apiFetch<{
          reply: string;
          suggestedProducts: ChatSuggestedProduct[];
          isDemoMode: boolean;
        }>('/api/ai/chat', {
          method: 'POST',
          body: JSON.stringify({
            message,
            history,
            profile: compactProfile,
            wardrobe: compactWardrobe,
          }),
        });
        await persistUserPromise;
        setPendingUserText(null);
        await appendChatMessage({
          role: 'assistant',
          content: fallback.reply,
          suggestedProducts: fallback.suggestedProducts,
          isDemoMode: fallback.isDemoMode,
        });
        return;
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let finalReply = '';
      let finalProducts: ChatSuggestedProduct[] = [];
      let finalDemoMode = false;
      let streamError: string | null = null;

      const processSseEvent = (evt: string) => {
        const lines = evt.split('\n').filter((l) => l.startsWith('data:'));
        for (const line of lines) {
          const rawJson = line.slice(5).trim();
          if (!rawJson) continue;
          try {
            const parsed = JSON.parse(rawJson) as {
              type: string;
              text?: string;
              reply?: string;
              suggestedProducts?: ChatSuggestedProduct[];
              isDemoMode?: boolean;
              error?: string;
            };
            if (parsed.type === 'meta') {
              if (Array.isArray(parsed.suggestedProducts)) {
                finalProducts = parsed.suggestedProducts;
                setStreamingProducts(parsed.suggestedProducts);
              }
              if (typeof parsed.isDemoMode === 'boolean') {
                finalDemoMode = parsed.isDemoMode;
                setStreamingIsDemo(parsed.isDemoMode);
              }
            } else if (parsed.type === 'delta' && parsed.text) {
              finalReply += parsed.text;
              setStreamingReply(finalReply);
            } else if (parsed.type === 'done') {
              if (parsed.reply) finalReply = parsed.reply;
              if (Array.isArray(parsed.suggestedProducts)) finalProducts = parsed.suggestedProducts;
              if (typeof parsed.isDemoMode === 'boolean') finalDemoMode = parsed.isDemoMode;
            } else if (parsed.type === 'error') {
              streamError = parsed.error || 'Unable to reach the AI fashion assistant.';
            }
          } catch {
            // Ignore partial chunk JSON parse
          }
        }
      };

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const events = buffer.split('\n\n');
        buffer = events.pop() || '';
        for (const evt of events) {
          processSseEvent(evt);
        }
      }
      if (buffer.trim()) {
        processSseEvent(buffer);
      }

      if (streamError && !finalReply) {
        throw new Error(streamError);
      }

      await persistUserPromise;
      setPendingUserText(null);
      setStreamingReply('');
      setStreamingProducts([]);

      await appendChatMessage({
        role: 'assistant',
        content: finalReply.trim() || 'Here are curated styling suggestions tailored to your question.',
        suggestedProducts: finalProducts,
        isDemoMode: finalDemoMode,
      });
    } catch (err: unknown) {
      await persistUserPromise;
      setPendingUserText(null);
      setStreamingReply('');
      setStreamingProducts([]);
      setError(err instanceof Error ? err.message : 'Unable to send message.');
    } finally {
      setSending(false);
    }
  };

  const showPendingUserBubble =
    Boolean(pendingUserText) &&
    !chatMessages
      .slice(pendingBaselineCount)
      .some((m) => m.role === 'user' && m.content === pendingUserText);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <p className="text-xs font-medium text-[#6E5A44]">Feature 07 · Context-Aware Styling Assistant</p>
          <h1 className="font-editorial text-3xl font-semibold">AI Fashion Chatbot</h1>
          <p className="text-sm text-[#5C5852]">
            Ask styling questions tailored to your saved profile, color palette, digital wardrobe, and available catalogue items.
          </p>
        </div>
        {chatMessages.length > 0 && (
          <button
            type="button"
            onClick={clearChatHistory}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium border border-[#D9D3C9] rounded-lg text-[#5C5852] hover:text-[#991B1B] cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Clear History</span>
          </button>
        )}
      </div>

      {/* Example Quick Prompts */}
      <div className="flex flex-wrap gap-2">
        {EXAMPLE_PROMPTS.map((q) => (
          <button
            type="button"
            key={q}
            disabled={sending}
            onClick={() => handleSend(q)}
            className="px-3.5 py-1.5 bg-white border border-[#D9D3C9] rounded-lg text-xs text-[#3D3A36] hover:border-[#141413] transition-colors cursor-pointer disabled:opacity-50"
          >
            {q}
          </button>
        ))}
      </div>

      <div className="bg-white border border-[#E5E0D8] rounded-xl flex flex-col h-[540px]">
        <div className="flex-1 overflow-y-auto p-6 space-y-4">
          {chatMessages.length === 0 && !showPendingUserBubble && !sending ? (
            <div className="h-full flex flex-col items-center justify-center text-center max-w-md mx-auto space-y-2">
              <div className="font-editorial text-2xl font-semibold">Ask your personal stylist</div>
              <p className="text-xs text-[#5C5852] leading-relaxed">
                Your saved preferences ({profile?.preferredStyles?.join(', ') || 'open style'}) and {wardrobe.length} wardrobe items are available as context for advice.
              </p>
            </div>
          ) : (
            <>
              {chatMessages.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-[85%] rounded-xl px-4 py-3 text-sm space-y-3 ${
                      msg.role === 'user'
                        ? 'bg-[#141413] text-[#FAF9F6]'
                        : 'bg-[#FAF9F6] border border-[#E5E0D8] text-[#141413]'
                    }`}
                  >
                    {msg.isDemoMode && (
                      <div className="text-[11px] font-semibold text-[#6E5A44]">
                        Demo Mode (Gemini API key not configured)
                      </div>
                    )}
                    {msg.role === 'assistant' ? (
                      renderFormattedReply(msg.content)
                    ) : (
                      <div className="whitespace-pre-wrap leading-relaxed">{msg.content}</div>
                    )}

                    {msg.suggestedProducts && msg.suggestedProducts.length > 0 && (
                      <div className="pt-2 border-t border-[#E5E0D8] space-y-2">
                        <div className="text-[11px] font-semibold text-[#6E5A44]">
                          Matched Catalogue Items (Sample Data)
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {msg.suggestedProducts.map((sp) => (
                            <a
                              key={sp.id}
                              href={sp.productUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="p-2.5 bg-white border border-[#E5E0D8] rounded-lg hover:border-[#141413] transition-colors block"
                            >
                              <div className="text-xs font-semibold truncate text-[#141413]">{sp.name}</div>
                              <div className="text-[11px] text-[#5C5852] flex items-center justify-between mt-1">
                                <span className="font-mono-num">₹{sp.price.toLocaleString('en-IN')}</span>
                                <ExternalLink className="w-3 h-3" />
                              </div>
                            </a>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              ))}

              {showPendingUserBubble && (
                <div className="flex justify-end">
                  <div className="max-w-[85%] rounded-xl px-4 py-3 text-sm bg-[#141413] text-[#FAF9F6]">
                    <div className="whitespace-pre-wrap leading-relaxed">{pendingUserText}</div>
                  </div>
                </div>
              )}

              {sending && (
                <div className="flex justify-start">
                  <div className="max-w-[85%] rounded-xl px-4 py-3 text-sm space-y-3 bg-[#FAF9F6] border border-[#E5E0D8] text-[#141413]">
                    {streamingIsDemo && (
                      <div className="text-[11px] font-semibold text-[#6E5A44]">
                        Demo Mode (Gemini API key not configured)
                      </div>
                    )}
                    {streamingReply ? (
                      renderFormattedReply(streamingReply)
                    ) : (
                      <div className="leading-relaxed text-[#5C5852]">Styling reply incoming...</div>
                    )}
                    {streamingProducts.length > 0 && (
                      <div className="pt-2 border-t border-[#E5E0D8] space-y-2">
                        <div className="text-[11px] font-semibold text-[#6E5A44]">
                          Matched Catalogue Items (Sample Data)
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {streamingProducts.map((sp) => (
                            <a
                              key={sp.id}
                              href={sp.productUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="p-2.5 bg-white border border-[#E5E0D8] rounded-lg hover:border-[#141413] transition-colors block"
                            >
                              <div className="text-xs font-semibold truncate text-[#141413]">{sp.name}</div>
                              <div className="text-[11px] text-[#5C5852] flex items-center justify-between mt-1">
                                <span className="font-mono-num">₹{sp.price.toLocaleString('en-IN')}</span>
                                <ExternalLink className="w-3 h-3" />
                              </div>
                            </a>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}
              <div ref={messagesEndRef} />
            </>
          )}
        </div>

        {error && (
          <div className="px-6 py-2 bg-[#FDF2F2] border-t border-[#F5C2C2] text-xs text-[#991B1B]">{error}</div>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleSend();
          }}
          className="p-4 border-t border-[#E5E0D8] flex items-center gap-3"
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask a styling question..."
            className="flex-1 px-4 py-2.5 text-sm bg-[#FAF9F6] border border-[#D9D3C9] rounded-lg focus:outline-none focus:border-[#141413]"
          />
          <button
            type="submit"
            disabled={sending || !input.trim()}
            className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#141413] text-[#FAF9F6] text-xs font-medium rounded-lg hover:bg-[#2C2A28] disabled:opacity-50 cursor-pointer"
          >
            <Send className="w-3.5 h-3.5" />
            <span>{sending ? 'Replying...' : 'Send'}</span>
          </button>
        </form>
      </div>
    </div>
  );
};
