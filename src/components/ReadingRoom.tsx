import React, { useState } from 'react';
import { Compass, RefreshCw, Sparkles, Copy, AlertCircle, Info } from 'lucide-react';
import { SPREADS, TAROT_CARDS } from '../data/tarotCards';
import { SpreadConfig, DrawnCard, ReadingResponse, User, ReadingHistoryEntry } from '../types';
import { TarotCardArtwork } from './TarotCardArtwork';

interface ReadingRoomProps {
  cardBackImage: string;
  user: User | null;
  onRequireLogin: (reason: string) => void;
  onSaveReading?: (entry: ReadingHistoryEntry) => void;
  onUpdateReading?: (readingId: string, readingResponse: ReadingResponse) => void;
}

export const ReadingRoom: React.FC<ReadingRoomProps> = ({
  cardBackImage,
  user,
  onRequireLogin,
  onSaveReading,
  onUpdateReading,
}) => {
  const [selectedSpread, setSelectedSpread] = useState<SpreadConfig>(SPREADS[1]); // Default to 3-Card
  const [question, setQuestion] = useState<string>('');
  const [drawnCards, setDrawnCards] = useState<DrawnCard[]>([]);
  const [currentReadingId, setCurrentReadingId] = useState<string | null>(null);
  const [isShuffling, setIsShuffling] = useState<boolean>(false);
  const [isLoadingReading, setIsLoadingReading] = useState<boolean>(false);
  const [readingResponse, setReadingResponse] = useState<ReadingResponse | null>(null);
  const [copiedNotice, setCopiedNotice] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Handle deck shuffle and random draw
  const handleStartDraw = () => {
    setIsShuffling(true);
    setReadingResponse(null);
    setDrawnCards([]);
    setErrorMessage(null);

    setTimeout(() => {
      const shuffled = [...TAROT_CARDS].sort(() => Math.random() - 0.5);
      const drawn: DrawnCard[] = [];

      for (let i = 0; i < selectedSpread.cardCount; i++) {
        const card = shuffled[i];
        const isReversed = Math.random() < 0.25; // 25% chance reversed
        const pos = selectedSpread.positions[i];

        drawn.push({
          card,
          isReversed,
          positionTitle: pos.title,
          positionDescription: pos.description,
        });
      }

      setDrawnCards(drawn);
      setIsShuffling(false);

      const newReadingId = `rd_${Date.now()}`;
      setCurrentReadingId(newReadingId);
      if (onSaveReading) {
        onSaveReading({
          id: newReadingId,
          timestamp: new Date().toISOString(),
          spreadType: selectedSpread.id,
          spreadName: selectedSpread.name,
          question: question.trim() || undefined,
          drawnCards: drawn.map((d) => ({
            cardId: d.card.id,
            cardName: d.card.name,
            isReversed: d.isReversed,
            positionTitle: d.positionTitle,
            image: d.card.image,
            arcana: d.card.arcana,
            suit: d.card.suit,
            element: d.card.element,
          })),
        });
      }
    }, 1200);
  };

  // Request AI Reading from backend Express server calling Gemini
  const handleFetchAiReading = async () => {
    if (drawnCards.length === 0) return;

    setIsLoadingReading(true);
    setErrorMessage(null);

    try {
      const payload = {
        spreadType: selectedSpread.name,
        question: question.trim() || undefined,
        drawnCards: drawnCards.map((d) => ({
          cardId: d.card.id,
          cardName: d.card.name,
          isReversed: d.isReversed,
          positionTitle: d.positionTitle,
        })),
      };

      const res = await fetch('/api/tarot-reading', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        throw new Error(`Server returned HTTP ${res.status}`);
      }

      const data: ReadingResponse = await res.json();
      setReadingResponse(data);
      if (currentReadingId && onUpdateReading) {
        onUpdateReading(currentReadingId, data);
      }
    } catch (err: any) {
      console.error('Error fetching tarot reading:', err);
      setErrorMessage(
        'Unable to connect to Ankita Swami AI Reading endpoint. Please verify server connection and GEMINI_API_KEY setting.'
      );
    } finally {
      setIsLoadingReading(false);
    }
  };

  const handleCopyReading = () => {
    if (!readingResponse) return;
    const text = `ANKITA SWAMI TAROT READING\nSpread: ${selectedSpread.name}\nQuestion: ${question || 'General Guidance'}\n\nReading:\n${readingResponse.reading}\n\nBlessing: ${readingResponse.ankitaBlessing}`;
    navigator.clipboard.writeText(text);
    setCopiedNotice(true);
    setTimeout(() => setCopiedNotice(false), 2500);
  };

  return (
    <div className="max-w-6xl mx-auto py-12 px-4 sm:px-6 lg:px-8 space-y-12 text-amber-50">
      {/* Header */}
      <div className="text-center max-w-2xl mx-auto space-y-3">
        <div className="inline-flex items-center space-x-2 px-3 py-1 rounded-full bg-amber-500/10 border border-amber-500/30 text-amber-300 text-xs font-mono uppercase tracking-widest">
          <Compass className="w-3.5 h-3.5" />
          <span>Interactive Altar & AI Oracle</span>
        </div>
        <h2 className="font-serif text-3xl sm:text-4xl font-normal tracking-wide text-amber-100">
          Virtual Tarot Reading Room
        </h2>
        <p className="text-stone-300 text-sm font-light">
          Set an intention, select your spread, and shuffle the Ankita Swami Tarot Deck. Receive a personalized reading synthesized by Ankita's AI voice.
        </p>
      </div>

      {/* Step 1: Spread & Intention Config */}
      <div className="p-6 sm:p-8 rounded-3xl bg-stone-900/80 border border-amber-500/20 space-y-6">
        <div className="space-y-3">
          <label className="block text-xs uppercase font-mono tracking-widest text-amber-300">
            1. Select Your Spread:
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {SPREADS.map((s) => {
              const isSelected = selectedSpread.id === s.id;
              return (
                <button
                  key={s.id}
                  onClick={() => {
                    setSelectedSpread(s);
                    setDrawnCards([]);
                    setReadingResponse(null);
                  }}
                  className={`p-4 rounded-2xl border text-left transition-all ${
                    isSelected
                      ? 'bg-amber-500/10 border-amber-400 text-amber-100 shadow-lg'
                      : 'bg-stone-950/60 border-amber-500/20 text-stone-400 hover:text-amber-200 hover:bg-stone-900'
                  }`}
                >
                  <span className="block font-serif text-sm font-medium text-amber-100">{s.name}</span>
                  <span className="block text-[11px] font-mono text-amber-400/80 mt-0.5">{s.cardCount} Card Spread</span>
                  <p className="text-[11px] text-stone-400 font-light mt-1.5 line-clamp-2">{s.description}</p>
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-2">
          <label className="block text-xs uppercase font-mono tracking-widest text-amber-300">
            2. Enter Your Intention or Question (Optional):
          </label>
          <input
            type="text"
            placeholder="e.g. What guidance do I need regarding my creative direction?"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            className="w-full px-5 py-3 rounded-full bg-stone-950 border border-amber-500/30 text-xs text-amber-100 placeholder-stone-500 focus:outline-none focus:border-amber-400"
          />
        </div>

        <div className="flex justify-center pt-2">
          <button
            onClick={handleStartDraw}
            disabled={isShuffling}
            className="px-8 py-4 rounded-full bg-gradient-to-r from-amber-500 via-amber-400 to-amber-500 text-stone-950 font-medium text-xs tracking-widest uppercase shadow-xl shadow-amber-500/20 hover:brightness-110 active:scale-95 transition-all flex items-center space-x-2 disabled:opacity-50"
          >
            <RefreshCw className={`w-4 h-4 ${isShuffling ? 'animate-spin' : ''}`} />
            <span>{isShuffling ? 'Shuffling Deck...' : 'Shuffle & Draw Cards'}</span>
          </button>
        </div>
      </div>

      {/* Step 2: Drawn Spread Layout */}
      {drawnCards.length > 0 && (
        <div className="space-y-8 animate-fadeIn">
          <div className="text-center space-y-1">
            <h3 className="font-serif text-2xl font-normal text-amber-100">Drawn Spread: {selectedSpread.name}</h3>
            <p className="text-xs font-mono text-amber-400">Click any card to flip or inspect details</p>
          </div>

          <div
            className={`grid gap-6 justify-center ${
              drawnCards.length === 1
                ? 'grid-cols-1 max-w-xs mx-auto'
                : drawnCards.length === 3
                ? 'grid-cols-1 sm:grid-cols-3'
                : 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-5'
            }`}
          >
            {drawnCards.map((drawn, index) => (
              <div
                key={index}
                className="p-4 rounded-2xl bg-stone-900 border border-amber-500/30 flex flex-col items-center space-y-3 shadow-xl"
              >
                <span className="text-[10px] font-mono uppercase text-amber-300 bg-stone-950 px-2.5 py-1 rounded-full border border-amber-500/20 text-center">
                  {drawn.positionTitle}
                </span>

                <div className="relative w-full aspect-[3/5] rounded-xl overflow-hidden border-2 border-amber-400/80 shadow-2xl group">
                  <TarotCardArtwork
                    src={drawn.card.image}
                    alt={drawn.card.name}
                    cardName={drawn.card.name}
                    arcana={drawn.card.arcana}
                    suit={drawn.card.suit}
                    element={drawn.card.element}
                    isReversed={drawn.isReversed}
                    className="transition-transform duration-500"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-stone-950/80 via-transparent to-transparent" />

                  {drawn.isReversed && (
                    <span className="absolute top-2 left-2 px-2 py-0.5 rounded bg-rose-950/90 text-rose-200 text-[10px] font-mono border border-rose-500/30">
                      Reversed
                    </span>
                  )}
                </div>

                <div className="text-center space-y-0.5">
                  <h4 className="font-serif text-xs font-medium text-amber-100">{drawn.card.name}</h4>
                  <p className="text-[10px] text-stone-400 font-light line-clamp-2">{drawn.card.uprightMeaning}</p>
                </div>
              </div>
            ))}
          </div>

          {/* AI Synthesis Request */}
          <div className="flex flex-col items-center justify-center space-y-4 pt-4">
            <button
              onClick={handleFetchAiReading}
              disabled={isLoadingReading}
              className="px-8 py-4 rounded-full bg-gradient-to-r from-amber-500 via-amber-400 to-amber-500 text-stone-950 font-medium text-xs tracking-widest uppercase shadow-xl shadow-amber-500/20 hover:brightness-110 active:scale-95 transition-all flex items-center space-x-2 disabled:opacity-50"
            >
              <Sparkles className={`w-4 h-4 ${isLoadingReading ? 'animate-bounce' : ''}`} />
              <span>{isLoadingReading ? 'Ankita Swami Reading Cards...' : 'Synthesize AI Reading'}</span>
            </button>

            {errorMessage && (
              <div className="p-3 rounded-xl bg-rose-950/80 border border-rose-500/30 text-rose-200 text-xs font-mono max-w-md text-center flex items-center space-x-2">
                <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
                <span>{errorMessage}</span>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Step 3: AI Reading Output */}
      {readingResponse && (
        <div className="p-8 sm:p-12 rounded-3xl bg-stone-900 border border-amber-500/40 space-y-8 shadow-2xl animate-fadeIn relative">
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 pb-6 border-b border-amber-500/20">
            <div>
              <span className="text-amber-400 font-mono text-xs uppercase tracking-widest block">Intuitive Guidance</span>
              <h3 className="font-serif text-2xl font-normal text-amber-100">Ankita Swami's Reading Synthesis</h3>
            </div>

            <div className="flex items-center space-x-2">
              <button
                onClick={handleCopyReading}
                className="px-3.5 py-1.5 rounded-full bg-stone-950 border border-amber-500/30 text-amber-300 text-xs font-mono hover:bg-stone-800 flex items-center space-x-1.5"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>{copiedNotice ? 'Copied!' : 'Copy Reading'}</span>
              </button>
            </div>
          </div>

          {/* Key Themes */}
          <div className="flex flex-wrap gap-2">
            {readingResponse.keyThemes.map((theme, i) => (
              <span key={i} className="px-3 py-1 rounded-full bg-amber-500/10 border border-amber-500/30 text-amber-300 font-mono text-xs">
                ✦ {theme}
              </span>
            ))}
          </div>

          {/* Main Reading Body */}
          <div className="prose prose-invert prose-amber max-w-none text-stone-200 font-light leading-relaxed text-sm whitespace-pre-line">
            {readingResponse.reading}
          </div>

          {/* Closing Blessing */}
          <div className="p-5 rounded-2xl bg-amber-500/10 border border-amber-500/30 space-y-2">
            <h5 className="font-serif text-xs uppercase tracking-widest text-amber-300">Ankita Swami's Blessing:</h5>
            <p className="font-serif text-sm italic text-amber-100">"{readingResponse.ankitaBlessing}"</p>
          </div>
        </div>
      )}

      {/* Spiritual Guidance Disclaimer Note */}
      <div className="p-4 rounded-2xl bg-stone-900/60 border border-amber-500/15 text-[11px] text-stone-400 font-light flex items-center space-x-3">
        <Info className="w-4 h-4 text-amber-400 shrink-0" />
        <p>
          <strong className="text-amber-300 font-medium">Disclaimer:</strong> Readings synthesized in this virtual room are generated for self-reflection and personal insight. They do not constitute professional legal, medical, or financial advice.
        </p>
      </div>
    </div>
  );
};
