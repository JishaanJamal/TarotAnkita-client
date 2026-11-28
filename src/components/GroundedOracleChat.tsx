import React, { useState, useRef, useEffect } from 'react';
import { Send, Sparkles, ExternalLink, User as UserIcon, RefreshCw, Globe, AlertCircle } from 'lucide-react';
import { ChatMessage } from '../types';
import { isSafeExternalUrl } from '../utils/tarotStorage';

export const GroundedOracleChat: React.FC = () => {
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      sender: 'bot',
      text: "Greetings! I am Ankita Swami's Live Google Search Oracle. I am directly connected to Google Search to provide verified, accurate, and up-to-date research on Tarot history, card symbolism, spread combinations, astrological correspondences, and spiritual lore.\n\nAsk me any question about Tarot!",
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      citations: [
        {
          title: 'Google Search: Tarot Card Lore & Symbolism',
          url: 'https://www.google.com/search?q=Tarot+card',
        },
      ],
    },
  ]);
  const [inputText, setInputText] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const messagesEndRef = useRef<HTMLDivElement>(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages, isLoading]);

  const handleSendMessage = async (queryText?: string) => {
    const textToSend = queryText || inputText;
    if (!textToSend.trim() || isLoading) return;

    const userMsg: ChatMessage = {
      id: `usr_${Date.now()}`,
      sender: 'user',
      text: textToSend,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };

    setMessages((prev) => [...prev, userMsg]);
    if (!queryText) setInputText('');
    setIsLoading(true);
    setErrorMessage(null);

    try {
      const res = await fetch('/api/grounded-chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: textToSend }),
      });

      const data = (await res.json().catch(() => ({}))) as {
        answer?: string;
        citations?: ChatMessage['citations'];
        error?: string;
      };

      if (!res.ok) {
        throw new Error(data.error || `HTTP Error ${res.status}`);
      }

      const botMsg: ChatMessage = {
        id: `bot_${Date.now()}`,
        sender: 'bot',
        text: data.answer || 'I have completed the web search.',
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        citations: data.citations || [],
      };

      setMessages((prev) => [...prev, botMsg]);
    } catch (err: unknown) {
      console.error('Error querying search oracle:', err);
      setErrorMessage(
        err instanceof Error && err.message
          ? err.message
          : 'Unable to complete Google Search query. Please try again.'
      );
    } finally {
      setIsLoading(false);
    }
  };

  const starterQuestions = [
    'What are the origins of the Rider-Waite-Smith Tarot deck?',
    'How do Tarot cards align with the 12 Astrological Zodiac signs?',
    'What is the meaning of the High Priestess card in modern readings?',
    'Explain the Celtic Cross spread layout and positions',
  ];

  return (
    <div className="max-w-5xl mx-auto py-12 px-4 sm:px-6 lg:px-8 space-y-8 text-stone-900 dark:text-amber-50">
      {/* Header */}
      <div className="text-center max-w-2xl mx-auto space-y-3">
        <div className="inline-flex items-center space-x-2 px-3.5 py-1 rounded-full bg-amber-500/10 border border-amber-700/25 dark:border-amber-500/30 text-amber-800 dark:text-amber-300 text-xs font-mono uppercase tracking-widest">
          <Globe className="w-3.5 h-3.5" />
          <span>Live Google Search Grounding</span>
        </div>
        <h2 className="font-serif text-3xl sm:text-4xl font-normal tracking-wide text-stone-900 dark:text-amber-100">
          Google-Powered AI Tarot Oracle
        </h2>
        <p className="text-stone-700 dark:text-stone-300 text-sm font-light">
          Ask any question regarding tarot cards, history, or symbolism. The AI searches Google live across the complete web to deliver verified answers and real source citations.
        </p>

        <a
          href="https://www.google.com/search?q=Tarot+card"
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center space-x-1.5 text-xs font-mono text-amber-700 dark:text-amber-400 hover:text-amber-900 dark:hover:text-amber-200 underline pt-1"
        >
          <span>Explore Google Search Index for Tarot Cards</span>
          <ExternalLink className="w-3.5 h-3.5" />
        </a>
      </div>

      {/* Starter Prompts */}
      <div className="flex flex-wrap gap-2 justify-center">
        {starterQuestions.map((q, index) => (
          <button
            key={index}
            onClick={() => handleSendMessage(q)}
            disabled={isLoading}
            className="px-3.5 py-1.5 rounded-full bg-white dark:bg-stone-900 border border-amber-800/15 dark:border-amber-500/20 text-stone-700 dark:text-stone-300 hover:text-stone-900 dark:hover:text-amber-100 hover:bg-amber-50 dark:hover:bg-stone-800 text-xs font-mono transition-all text-left shadow-sm dark:shadow-none disabled:opacity-50"
          >
            ✦ {q}
          </button>
        ))}
      </div>

      {/* Chat Container */}
      <div className="rounded-3xl bg-white/95 dark:bg-stone-900 border border-amber-800/20 dark:border-amber-500/30 shadow-xl dark:shadow-2xl overflow-hidden flex flex-col h-[520px]">
        {/* Chat Messages Log */}
        <div className="flex-1 p-6 overflow-y-auto space-y-6">
          {messages.map((msg) => {
            const isBot = msg.sender === 'bot';
            return (
              <div
                key={msg.id}
                className={`flex gap-3 ${isBot ? 'justify-start' : 'justify-end'}`}
              >
                {isBot && (
                  <div className="w-9 h-9 rounded-full bg-amber-500/15 dark:bg-amber-500/20 border border-amber-700/25 dark:border-amber-500/40 flex items-center justify-center shrink-0">
                    <Sparkles className="w-4 h-4 text-amber-700 dark:text-amber-300" />
                  </div>
                )}

                <div
                  className={`max-w-[82%] sm:max-w-[75%] rounded-2xl p-4 space-y-3 text-xs leading-relaxed ${
                    isBot
                      ? 'bg-[#f4efe4] dark:bg-stone-950 border border-amber-800/15 dark:border-amber-500/20 text-stone-800 dark:text-stone-200'
                      : 'bg-amber-500/15 dark:bg-amber-500/20 border border-amber-700/30 dark:border-amber-500/40 text-stone-900 dark:text-amber-100'
                  }`}
                >
                  <div className="flex justify-between items-center text-[10px] font-mono text-stone-500 dark:text-stone-400 pb-1 border-b border-amber-800/10 dark:border-amber-500/10">
                    <span>{isBot ? 'Google Search AI Oracle' : 'Seeker'}</span>
                    <span>{msg.timestamp}</span>
                  </div>

                  <p className="whitespace-pre-line font-light">{msg.text}</p>

                  {/* Citations & Web Sources */}
                  {msg.citations && msg.citations.filter((c) => isSafeExternalUrl(c.url)).length > 0 && (
                    <div className="pt-2 border-t border-amber-800/10 dark:border-amber-500/10 space-y-1.5">
                      <span className="block font-mono text-[10px] uppercase text-amber-800 dark:text-amber-400 tracking-wider flex items-center space-x-1">
                        <Globe className="w-3 h-3 text-amber-700 dark:text-amber-400" />
                        <span>Verified Google Search Sources:</span>
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {msg.citations
                          .filter((cite) => isSafeExternalUrl(cite.url))
                          .map((cite, i) => (
                            <a
                              key={i}
                              href={cite.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center space-x-1 px-2.5 py-1 rounded-md bg-white dark:bg-stone-900 border border-amber-800/20 dark:border-amber-500/30 text-amber-800 dark:text-amber-300 hover:text-amber-950 dark:hover:text-amber-100 text-[10px] font-mono transition-colors"
                            >
                              <span className="truncate max-w-[180px]">{cite.title}</span>
                              <ExternalLink className="w-3 h-3 text-amber-700 dark:text-amber-400 shrink-0" />
                            </a>
                          ))}
                      </div>
                    </div>
                  )}
                </div>

                {!isBot && (
                  <div className="w-9 h-9 rounded-full bg-[#efe8d8] dark:bg-stone-800 border border-amber-800/20 dark:border-amber-500/20 flex items-center justify-center shrink-0">
                    <UserIcon className="w-4 h-4 text-amber-800 dark:text-amber-300" />
                  </div>
                )}
              </div>
            );
          })}

          {isLoading && (
            <div className="flex gap-3 justify-start">
              <div className="w-9 h-9 rounded-full bg-amber-500/15 dark:bg-amber-500/20 border border-amber-700/25 dark:border-amber-500/40 flex items-center justify-center shrink-0">
                <RefreshCw className="w-4 h-4 text-amber-700 dark:text-amber-300 animate-spin" />
              </div>
              <div className="p-4 rounded-2xl bg-[#f4efe4] dark:bg-stone-950 border border-amber-800/15 dark:border-amber-500/20 text-xs font-mono text-amber-800 dark:text-amber-300 flex items-center space-x-2">
                <Globe className="w-4 h-4 text-amber-700 dark:text-amber-400" />
                <span>Searching Google web index for verified information...</span>
              </div>
            </div>
          )}

          {errorMessage && (
            <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/80 border border-rose-500/30 text-rose-900 dark:text-rose-200 text-xs font-mono flex items-center space-x-2">
              <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
              <span>{errorMessage}</span>
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>

        {/* Input Bar */}
        <div className="p-4 bg-[#f4efe4] dark:bg-stone-950 border-t border-amber-800/15 dark:border-amber-500/20">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSendMessage();
            }}
            className="flex items-center space-x-2"
          >
            <input
              type="text"
              placeholder="Ask anything about tarot cards, history, or card combinations..."
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              disabled={isLoading}
              className="flex-1 px-5 py-3 rounded-full bg-white dark:bg-stone-900 border border-amber-800/20 dark:border-amber-500/30 text-xs text-stone-900 dark:text-amber-100 placeholder-stone-500 focus:outline-none focus:border-amber-500 dark:focus:border-amber-400 disabled:opacity-50"
            />
            <button
              type="submit"
              disabled={isLoading || !inputText.trim()}
              className="p-3 rounded-full bg-gradient-to-r from-amber-500 via-amber-400 to-amber-500 text-stone-950 hover:brightness-110 active:scale-95 transition-all disabled:opacity-50"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
