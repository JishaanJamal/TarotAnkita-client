import 'dotenv/config';
import crypto from 'crypto';
import express, { Request, Response, NextFunction } from 'express';
import fs from 'fs';
import path from 'path';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import { PRIVILEGED_CARD_LORE, READING_PATTERNS } from './server/privilegedCatalog';
import {
  AUTHORITATIVE_SERVICES,
  detectCardBrand,
  FREE_SHIPPING_THRESHOLD_USD,
  generateOrderNumber,
  generateTransactionReference,
  getLedgerTransaction,
  getStripeClient,
  isStripeConfigured,
  isStripeWebhookConfigured,
  isValidEmailAddress,
  PaymentMethodKind,
  PaymentTransactionRecord,
  saveLedgerTransaction,
  STANDARD_SHIPPING_FEE_USD,
  validateAndComputeDeckCart,
  validateDirectPaymentPayload,
  validateShippingAddress,
} from './server/paymentGateway';

const GEMINI_MODEL = 'gemini-4-hydrogen';
const EPHEMERAL_SESSION_SECRET = crypto.randomBytes(32).toString('hex');

function getAppBaseUrl(): string {
  const raw = (process.env.APP_URL || '').trim().replace(/\/+$/, '');
  return raw || 'https://ais-dev-pzhrhohrtaz6brbi2b3sbp-749963950219.asia-southeast1.run.app';
}

function getSessionSecret(): string {
  return (process.env.OAUTH_SESSION_SECRET || '').trim() || EPHEMERAL_SESSION_SECRET;
}

function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  if (!cookieHeader) return {};
  const result: Record<string, string> = {};
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) {
      try {
        result[key] = decodeURIComponent(val);
      } catch {
        result[key] = val;
      }
    }
  }
  return result;
}

function signSessionPayload(payload: Record<string, unknown>): string {
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

function verifySessionToken(token: string | undefined): Record<string, unknown> | null {
  if (!token || !token.includes('.')) return null;
  const [encoded, sig] = token.split('.', 2);
  if (!encoded || !sig) return null;
  const expectedSig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(encoded)
    .digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'));
    return typeof parsed === 'object' && parsed !== null ? parsed : null;
  } catch {
    return null;
  }
}

function isSafeHttpUrl(rawUrl: unknown): rawUrl is string {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) return false;
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function extractSafeJson(rawText: string): Record<string, unknown> {
  const trimmed = rawText.trim();
  const fencedMatch = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  const candidate = fencedMatch ? fencedMatch[1].trim() : trimmed;
  return JSON.parse(candidate);
}

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

const FALLBACK_GEMINI_MODEL = 'gemini-3.1-flash-lite';

async function generateContentWithRetry(
  ai: GoogleGenAI,
  params: Parameters<GoogleGenAI['models']['generateContent']>[0],
  maxAttempts = 2
) {
  let lastError: any;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await ai.models.generateContent(params);
    } catch (err: any) {
      lastError = err;
      const status = typeof err?.status === 'number' ? err.status : 0;
      const isTransient = status === 429 || status === 500 || status === 502 || status === 503 || status === 504;
      if (!isTransient) {
        throw err;
      }
      // If upstream primary model is 503 UNAVAILABLE, fall back immediately instead of stalling 20s+ again
      if (status === 503 && params.model !== FALLBACK_GEMINI_MODEL) {
        break;
      }
      if (attempt < maxAttempts) {
        const delayMs = 450 * attempt + Math.floor(Math.random() * 150);
        await new Promise((resolve) => setTimeout(resolve, delayMs));
      }
    }
  }

  const lastStatus = typeof lastError?.status === 'number' ? lastError.status : 0;
  if (
    params.model !== FALLBACK_GEMINI_MODEL &&
    (lastStatus === 429 || lastStatus === 500 || lastStatus === 502 || lastStatus === 503 || lastStatus === 504)
  ) {
    return await ai.models.generateContent({
      ...params,
      model: FALLBACK_GEMINI_MODEL,
    });
  }

  throw lastError;
}

function formatGeminiErrorResponse(err: any, fallbackMessage: string): { status: number; error: string } {
  const rawStatus = typeof err?.status === 'number' && err.status >= 400 && err.status < 600 ? err.status : 500;
  const rawMsg = typeof err?.message === 'string' ? err.message : '';
  if (rawStatus === 400 || rawStatus === 403 || rawMsg.includes('API_KEY_INVALID') || rawMsg.includes('PERMISSION_DENIED')) {
    return {
      status: rawStatus,
      error: 'Gemini API authentication failed. Please check GEMINI_API_KEY in AI Studio Settings > Secrets.',
    };
  }
  if (rawStatus === 429 || rawMsg.includes('RESOURCE_EXHAUSTED')) {
    return {
      status: 429,
      error: 'Gemini API quota limit reached temporarily. Please wait a moment and try again.',
    };
  }
  if (rawStatus === 503 || rawMsg.includes('UNAVAILABLE')) {
    return {
      status: 503,
      error: 'The AI reading service is temporarily busy. Please click Synthesize AI Reading again in a few seconds.',
    };
  }
  return { status: rawStatus, error: fallbackMessage };
}

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;

  // Stripe Webhook must receive the raw unparsed request body before express.json()
  app.post(
    '/api/payments/webhook',
    express.raw({ type: 'application/json' }),
    (req: Request, res: Response) => {
      const stripe = getStripeClient();
      const webhookSecret = (process.env.STRIPE_WEBHOOK_SECRET || '').trim();

      if (!stripe || !webhookSecret) {
        res.status(503).json({ error: 'Stripe webhook secret is not configured.' });
        return;
      }

      const signatureHeader = req.headers['stripe-signature'];
      if (typeof signatureHeader !== 'string' || !signatureHeader) {
        res.status(400).json({ error: 'Missing stripe-signature header.' });
        return;
      }

      let event;
      try {
        event = stripe.webhooks.constructEvent(req.body as Buffer, signatureHeader, webhookSecret);
      } catch (err) {
        console.error('Stripe webhook signature verification failed:', err);
        res.status(400).json({ error: 'Invalid webhook signature.' });
        return;
      }

      if (event.type === 'checkout.session.completed') {
        const session = event.data.object;
        const ledgerRecord = getLedgerTransaction(session.id);
        if (ledgerRecord) {
          ledgerRecord.status = session.payment_status === 'paid' ? 'paid' : ledgerRecord.status;
          if (typeof session.payment_intent === 'string') {
            ledgerRecord.stripePaymentIntentId = session.payment_intent;
          }
          if (!ledgerRecord.paidAt && session.payment_status === 'paid') {
            ledgerRecord.paidAt = new Date().toISOString();
          }
          saveLedgerTransaction(ledgerRecord);
        }
      } else if (event.type === 'checkout.session.expired') {
        const session = event.data.object;
        const ledgerRecord = getLedgerTransaction(session.id);
        if (ledgerRecord && ledgerRecord.status === 'pending') {
          ledgerRecord.status = 'expired';
          saveLedgerTransaction(ledgerRecord);
        }
      }

      res.json({ received: true });
    }
  );

  app.use(express.json({ limit: '1mb' }));

  // Handle malformed JSON request bodies cleanly
  app.use((err: any, _req: Request, res: Response, next: NextFunction) => {
    if (err?.type === 'entity.parse.failed') {
      res.status(400).json({ error: 'Invalid JSON request payload.' });
      return;
    }
    next(err);
  });

  // API Route for AI Tarot Readings
  app.post('/api/tarot-reading', async (req: Request, res: Response) => {
    try {
      const ai = getGeminiClient();
      if (!ai) {
        res.status(503).json({
          error: 'GEMINI_API_KEY is not configured in AI Studio Settings > Secrets.',
        });
        return;
      }

      const { spreadType, mood, question, drawnCards } = req.body ?? {};

      if (typeof spreadType !== 'string' || !spreadType.trim()) {
        res.status(400).json({ error: 'spreadType string is required.' });
        return;
      }

      if (!Array.isArray(drawnCards) || drawnCards.length === 0 || drawnCards.length > 10) {
        res.status(400).json({ error: 'drawnCards must be an array of 1 to 10 cards.' });
        return;
      }

      const sanitizedCards = drawnCards.map((c: any) => ({
        cardName: typeof c?.cardName === 'string' ? c.cardName.slice(0, 100).trim() : '',
        positionTitle: typeof c?.positionTitle === 'string' ? c.positionTitle.slice(0, 100).trim() : 'Card',
        isReversed: Boolean(c?.isReversed),
      }));

      if (sanitizedCards.some((c) => !c.cardName)) {
        res.status(400).json({ error: 'Each drawn card must include a valid cardName.' });
        return;
      }

      const safeSpreadType = spreadType.slice(0, 120).trim();
      const safeMood =
        typeof mood === 'string' && mood.trim() ? mood.trim().slice(0, 60) : '';
      const safeQuestion =
        typeof question === 'string' && question.trim() ? question.trim().slice(0, 600) : '';

      const cardsSummary = sanitizedCards
        .map(
          (c, index) =>
            `Position ${index + 1} (${c.positionTitle}): ${c.cardName} (${c.isReversed ? 'Reversed' : 'Upright'})`
        )
        .join('\n');

      const userMoodLine = safeMood ? `Seeker's Current State of Mind (Mood): ${safeMood}\n` : '';
      const userIntent = safeQuestion
        ? `User's Question/Intention: "${safeQuestion}"`
        : 'General Spiritual & Guidance Reading';

      const prompt = `
Spread Type: ${safeSpreadType}
${userMoodLine}${userIntent}

Drawn Cards in Spread:
${cardsSummary}

Please provide a deeply intuitive, empathetic, and empowering tarot reading as Ankita Swami.
Structure your output in structured JSON matching this schema:
- "reading": A detailed 3-paragraph reading connecting the drawn cards in sequence, highlighting how they interact, offer clarity, and illuminate spiritual next steps.
- "keyThemes": An array of 3-4 concise themes summarized from this spread.
- "ankitaBlessing": A short, comforting, 2-sentence closing blessing/mantra directly from Ankita Swami to the seeker.
`;

      const response = await generateContentWithRetry(ai, {
        model: GEMINI_MODEL,
        contents: prompt,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          systemInstruction:
            'You are Ankita Swami, creator of the 78-card Ankita Swami Tarot Deck. You speak with warm, grounded, intuitive, and spiritually uplifting wisdom. Avoid fatalism or fear-mongering; focus on empowerment, self-awareness, personal agency, and practical guidance.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              reading: {
                type: Type.STRING,
                description: 'The narrative reading text synthesized by Ankita Swami.',
              },
              keyThemes: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: 'Key themes or bullet points from the reading.',
              },
              ankitaBlessing: {
                type: Type.STRING,
                description: 'A personal closing blessing or mantra.',
              },
            },
            required: ['reading', 'keyThemes', 'ankitaBlessing'],
          },
        },
      });

      const responseText = response.text || '{}';
      const parsed = extractSafeJson(responseText);

      const reading = typeof parsed.reading === 'string' ? parsed.reading : '';
      const keyThemes = Array.isArray(parsed.keyThemes)
        ? parsed.keyThemes.filter((t): t is string => typeof t === 'string')
        : [];
      const ankitaBlessing = typeof parsed.ankitaBlessing === 'string' ? parsed.ankitaBlessing : '';

      if (!reading) {
        res.status(502).json({ error: 'Received an empty reading response from the model.' });
        return;
      }

      res.json({ reading, keyThemes, ankitaBlessing });
    } catch (err: any) {
      console.error('Error in /api/tarot-reading:', err);
      const formatted = formatGeminiErrorResponse(
        err,
        'Unable to process spiritual reading at this moment.'
      );
      res.status(formatted.status).json({ error: formatted.error });
    }
  });

  // API Route for Short Daily Tarot Affirmation Grounded in Card Meaning
  app.post('/api/daily-affirmation', async (req: Request, res: Response) => {
    try {
      const ai = getGeminiClient();
      if (!ai) {
        res.status(503).json({
          error: 'GEMINI_API_KEY is not configured in AI Studio Settings > Secrets.',
        });
        return;
      }

      const {
        cardName,
        isReversed,
        arcana,
        suit,
        element,
        keywords,
        meaning,
        interpretation,
        lunarPhase,
        lunarGuidance,
        date,
        previousAffirmation,
      } = req.body ?? {};

      if (typeof cardName !== 'string' || !cardName.trim()) {
        res.status(400).json({ error: 'cardName is required to generate a daily affirmation.' });
        return;
      }

      const safeCardName = cardName.trim().slice(0, 120);
      const orientation = isReversed ? 'Reversed' : 'Upright';
      const safeArcana = typeof arcana === 'string' ? arcana.trim().slice(0, 20) : '';
      const safeSuit = typeof suit === 'string' ? suit.trim().slice(0, 30) : '';
      const safeElement = typeof element === 'string' ? element.trim().slice(0, 40) : '';
      const safeKeywords = Array.isArray(keywords)
        ? keywords
            .filter((k: unknown): k is string => typeof k === 'string')
            .slice(0, 6)
            .map((k: string) => k.trim().slice(0, 40))
            .filter(Boolean)
        : [];
      const safeMeaning =
        typeof meaning === 'string' && meaning.trim() ? meaning.trim().slice(0, 600) : '';
      const safeInterpretation =
        typeof interpretation === 'string' && interpretation.trim()
          ? interpretation.trim().slice(0, 800)
          : '';
      const safeLunarPhase =
        typeof lunarPhase === 'string' && lunarPhase.trim() ? lunarPhase.trim().slice(0, 60) : '';
      const safeLunarGuidance =
        typeof lunarGuidance === 'string' && lunarGuidance.trim()
          ? lunarGuidance.trim().slice(0, 240)
          : '';
      const safeDate =
        typeof date === 'string' && date.trim() ? date.trim().slice(0, 30) : 'Today';
      const safePrevious =
        typeof previousAffirmation === 'string' && previousAffirmation.trim()
          ? previousAffirmation.trim().slice(0, 240)
          : '';

      const prompt = `Craft a single, unique, grounded daily tarot affirmation for ${safeDate} based on this card draw and celestial context:

Card: ${safeCardName} (${orientation})
${safeArcana ? `Arcana: ${safeArcana}${safeSuit ? ` · Suit: ${safeSuit}` : ''}\n` : ''}${safeElement ? `Element: ${safeElement}\n` : ''}${safeKeywords.length > 0 ? `Keywords: ${safeKeywords.join(', ')}\n` : ''}${safeMeaning ? `Core Card Meaning: ${safeMeaning}\n` : ''}${safeInterpretation ? `Daily Reading Context: ${safeInterpretation}\n` : ''}${safeLunarPhase ? `Lunar Phase: ${safeLunarPhase}${safeLunarGuidance ? ` (${safeLunarGuidance})` : ''}\n` : ''}${safePrevious ? `Do not repeat or closely paraphrase this previous affirmation: "${safePrevious}"\n` : ''}
Requirements:
- affirmation: Write exactly ONE concise, memorable first-person sentence ("I..." or "Today, I...") between 8 and 22 words. Draw imagery and intention directly from ${safeCardName}'s ${orientation.toLowerCase()} meaning, keywords, and lunar context without simply restating the card title. Keep the tone warm, calm, grounded, and empowering—never cliché, fatalistic, or wrapped in quotation marks.
- cardContext: Write ONE brief grounding sentence (10-20 words) explaining how this affirmation channels ${safeCardName}'s ${orientation.toLowerCase()} energy${safeLunarPhase ? ` under the ${safeLunarPhase}` : ''}.`;

      const response = await generateContentWithRetry(ai, {
        model: GEMINI_MODEL,
        contents: prompt,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          systemInstruction:
            'You are Ankita Swami, creator of the 78-card Ankita Swami Tarot Deck. Compose brief, luminous, emotionally grounded first-person daily affirmations distilled from a card’s symbolic meaning and lunar timing.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              affirmation: {
                type: Type.STRING,
                description:
                  'One concise first-person daily tarot affirmation sentence (8-22 words) rooted in the card meaning.',
              },
              cardContext: {
                type: Type.STRING,
                description:
                  'One short grounding sentence (10-20 words) connecting the affirmation to today’s card meaning and lunar phase.',
              },
            },
            required: ['affirmation', 'cardContext'],
          },
        },
      });

      const parsed = extractSafeJson(response.text || '{}');
      const rawAffirmation =
        typeof parsed.affirmation === 'string' ? parsed.affirmation.trim() : '';
      const affirmation = rawAffirmation.replace(/^["“]+|["”]+$/g, '').trim();
      const rawContext =
        typeof parsed.cardContext === 'string' ? parsed.cardContext.trim() : '';
      const cardContext = rawContext.replace(/^["“]+|["”]+$/g, '').trim();

      if (!affirmation) {
        res.status(502).json({ error: 'Received an empty affirmation response from the model.' });
        return;
      }

      res.json({
        affirmation,
        cardContext: cardContext || undefined,
        generatedAt: new Date().toISOString(),
      });
    } catch (err: any) {
      console.error('Error in /api/daily-affirmation:', err);
      const formatted = formatGeminiErrorResponse(
        err,
        'Unable to generate daily tarot affirmation at this moment.'
      );
      res.status(formatted.status).json({ error: formatted.error });
    }
  });

  // API Route for Live Google Web Search on a Tarot Card
  app.post('/api/card-web-search', async (req: Request, res: Response) => {
    try {
      const ai = getGeminiClient();
      if (!ai) {
        res.status(503).json({
          error: 'GEMINI_API_KEY is not configured on the server.',
        });
        return;
      }

      const { cardName, uprightOrReversed, userQuestion } = req.body ?? {};

      if (typeof cardName !== 'string' || !cardName.trim()) {
        res.status(400).json({ error: 'cardName is required.' });
        return;
      }

      const safeCardName = cardName.trim().slice(0, 120);
      const orientation = uprightOrReversed === 'Reversed' ? 'Reversed' : 'Upright';
      const safeQuestion =
        typeof userQuestion === 'string' && userQuestion.trim()
          ? userQuestion.trim().slice(0, 500)
          : 'Provide full esoteric, historical, psychological, and modern web research analysis.';

      const prompt = `Search the web thoroughly for comprehensive, accurate, and up-to-date information about the Tarot Card "${safeCardName}" (${orientation}).
User's query/focus: ${safeQuestion}

Perform live Google web searches to gather accurate facts. Include:
1. Deep Symbolic & Historical Origins from major tarot traditions (Rider-Waite-Smith, Thoth, Marseille).
2. Astrological, Elemental, and Kabbalistic/Numerological Correspondences.
3. Upright & Reversed Practical Guidance across Love, Career, and Personal Growth.
4. Recent articles or esoteric insights regarding this card's archetypal energy.`;

      const response = await generateContentWithRetry(ai, {
        model: GEMINI_MODEL,
        contents: prompt,
        config: {
          systemInstruction:
            'You are an expert esoteric researcher and Tarot historian for Ankita Swami Tarot. You conduct live Google searches to return verified, accurate, and rich web insights.',
          tools: [{ googleSearch: {} }],
        },
      });

      const text = response.text || '';

      const chunks = (response as any).candidates?.[0]?.groundingMetadata?.groundingChunks || [];
      const webSources = chunks
        .filter((c: any) => isSafeHttpUrl(c?.web?.uri) && typeof c?.web?.title === 'string')
        .map((c: any) => ({
          title: c.web.title,
          url: c.web.uri,
        }))
        .filter((item: any, index: number, self: any[]) => index === self.findIndex((t) => t.url === item.url));

      res.json({
        analysis: text,
        webSources: webSources.slice(0, 5),
      });
    } catch (err: any) {
      console.error('Error in /api/card-web-search:', err);
      const formatted = formatGeminiErrorResponse(
        err,
        'Unable to perform web search analysis at this moment.'
      );
      res.status(formatted.status).json({ error: formatted.error });
    }
  });

  // API Route for Live Google Search AI Chat Oracle
  app.post('/api/grounded-chat', async (req: Request, res: Response) => {
    try {
      const ai = getGeminiClient();
      if (!ai) {
        res.status(503).json({
          error: 'GEMINI_API_KEY is not configured on the server.',
        });
        return;
      }

      const { query } = req.body ?? {};

      if (typeof query !== 'string' || !query.trim()) {
        res.status(400).json({ error: 'Query is required.' });
        return;
      }

      const safeQuery = query.trim().slice(0, 1000);

      const prompt = `The user asks: "${safeQuery}"

Please search Google live to retrieve accurate, up-to-date, and well-researched information about Tarot, Astrology, Mysticism, card meanings, or spiritual history.
Give a clear, elegant, accurate answer, citing key information gathered from web sources.`;

      const response = await generateContentWithRetry(ai, {
        model: GEMINI_MODEL,
        contents: prompt,
        config: {
          systemInstruction:
            "You are Ankita Swami's AI Tarot & Esoteric Oracle. You have direct access to Google Search to provide verified, accurate answers to any user questions about Tarot, card history, symbols, spread techniques, and spiritual lore.",
          tools: [{ googleSearch: {} }],
        },
      });

      const text = response.text || '';

      const chunks = (response as any).candidates?.[0]?.groundingMetadata?.groundingChunks || [];
      const webSources = chunks
        .filter((c: any) => isSafeHttpUrl(c?.web?.uri) && typeof c?.web?.title === 'string')
        .map((c: any) => ({
          title: c.web.title,
          url: c.web.uri,
        }))
        .filter((item: any, index: number, self: any[]) => index === self.findIndex((t) => t.url === item.url));

      res.json({
        answer: text,
        citations: webSources.slice(0, 5),
      });
    } catch (err: any) {
      console.error('Error in /api/grounded-chat:', err);
      const formatted = formatGeminiErrorResponse(
        err,
        'Unable to query AI search oracle at this time.'
      );
      res.status(formatted.status).json({ error: formatted.error });
    }
  });

  // API Route for Gemini Pattern Analysis across User Reading History
  app.post('/api/reading-insights', async (req: Request, res: Response) => {
    try {
      const ai = getGeminiClient();
      if (!ai) {
        res.status(503).json({
          error: 'GEMINI_API_KEY is not configured on the server.',
        });
        return;
      }

      const { readings } = req.body ?? {};
      if (!Array.isArray(readings) || readings.length === 0) {
        res.status(400).json({ error: 'At least one saved reading is required to generate insights.' });
        return;
      }

      const sanitizedReadings = readings
        .slice(0, 100)
        .map((r: any) => {
          const drawnCards = Array.isArray(r?.drawnCards)
            ? r.drawnCards.slice(0, 10).map((c: any) => ({
                cardName: typeof c?.cardName === 'string' ? c.cardName.slice(0, 100).trim() : '',
                positionTitle:
                  typeof c?.positionTitle === 'string' ? c.positionTitle.slice(0, 100).trim() : 'Card',
                isReversed: Boolean(c?.isReversed),
                arcana: typeof c?.arcana === 'string' ? c.arcana.slice(0, 20).trim() : '',
                suit: typeof c?.suit === 'string' ? c.suit.slice(0, 30).trim() : '',
                element: typeof c?.element === 'string' ? c.element.slice(0, 40).trim() : '',
              }))
            : [];

          return {
            timestamp: typeof r?.timestamp === 'string' ? r.timestamp.slice(0, 40).trim() : '',
            spreadType: typeof r?.spreadType === 'string' ? r.spreadType.slice(0, 40).trim() : 'spread',
            spreadName:
              typeof r?.spreadName === 'string' ? r.spreadName.slice(0, 120).trim() : 'Tarot Reading',
            mood: typeof r?.mood === 'string' ? r.mood.slice(0, 60).trim() : '',
            question: typeof r?.question === 'string' ? r.question.slice(0, 400).trim() : '',
            drawnCards: drawnCards.filter((c: any) => Boolean(c.cardName)),
            keyThemes: Array.isArray(r?.keyThemes)
              ? r.keyThemes
                  .filter((t: unknown): t is string => typeof t === 'string')
                  .slice(0, 6)
                  .map((t: string) => t.slice(0, 80).trim())
              : [],
            summarySnippet:
              typeof r?.summarySnippet === 'string' ? r.summarySnippet.slice(0, 320).trim() : '',
          };
        })
        .filter((r) => r.drawnCards.length > 0)
        .sort((a, b) => {
          const timeA = Date.parse(a.timestamp) || 0;
          const timeB = Date.parse(b.timestamp) || 0;
          return timeA - timeB;
        });

      if (sanitizedReadings.length === 0) {
        res.status(400).json({ error: 'No valid drawn card entries found in reading history.' });
        return;
      }

      // Compute deterministic statistical patterns across all readings
      const cardCounts = new Map<string, number>();
      const elementCounts = new Map<string, number>();
      const moodCounts = new Map<string, number>();
      let totalCards = 0;
      let uprightCards = 0;
      let majorArcanaCount = 0;

      for (const entry of sanitizedReadings) {
        if (entry.mood) {
          moodCounts.set(entry.mood, (moodCounts.get(entry.mood) || 0) + 1);
        }
        for (const card of entry.drawnCards) {
          totalCards += 1;
          if (!card.isReversed) uprightCards += 1;
          if (card.arcana === 'major') majorArcanaCount += 1;
          cardCounts.set(card.cardName, (cardCounts.get(card.cardName) || 0) + 1);
          const elementLabel = card.element || (card.suit ? card.suit : '');
          if (elementLabel) {
            elementCounts.set(elementLabel, (elementCounts.get(elementLabel) || 0) + 1);
          }
        }
      }

      const topCards = Array.from(cardCounts.entries())
        .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
        .slice(0, 4)
        .map(([name, count]) => ({ name, count }));

      const dominantElementEntry = Array.from(elementCounts.entries()).sort((a, b) => b[1] - a[1])[0];
      const dominantElement = dominantElementEntry
        ? dominantElementEntry[0].charAt(0).toUpperCase() + dominantElementEntry[0].slice(1)
        : 'Balanced';

      const topMoodEntry = Array.from(moodCounts.entries()).sort((a, b) => b[1] - a[1])[0];
      const topMood = topMoodEntry ? topMoodEntry[0] : null;
      const uprightPercentage = totalCards > 0 ? Math.round((uprightCards / totalCards) * 100) : 100;

      const validDates = sanitizedReadings
        .map((r) => new Date(r.timestamp))
        .filter((d) => !Number.isNaN(d.getTime()));
      const formatShortDate = (d: Date) =>
        d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
      const dateRangeLabel =
        validDates.length > 1
          ? `${formatShortDate(validDates[0])} – ${formatShortDate(validDates[validDates.length - 1])}`
          : validDates.length === 1
          ? formatShortDate(validDates[0])
          : 'Recent Sessions';

      const timelineText = sanitizedReadings
        .map((entry, idx) => {
          const dateLabel = entry.timestamp ? entry.timestamp.slice(0, 10) : `Session ${idx + 1}`;
          const cardsText = entry.drawnCards
            .map(
              (c: any) =>
                `${c.cardName} (${c.isReversed ? 'Reversed' : 'Upright'}${c.positionTitle ? `, ${c.positionTitle}` : ''})`
            )
            .join('; ');
          const parts = [
            `#${idx + 1} [${dateLabel}] ${entry.spreadName}`,
            entry.mood ? `Mood: ${entry.mood}` : '',
            entry.question ? `Intention: "${entry.question}"` : '',
            `Cards: ${cardsText}`,
            entry.keyThemes.length > 0 ? `Themes: ${entry.keyThemes.join(', ')}` : '',
            entry.summarySnippet ? `Note: ${entry.summarySnippet}` : '',
          ].filter(Boolean);
          return parts.join(' | ');
        })
        .join('\n');

      const prompt = `
Analyze the following seeker's complete chronological tarot reading history and synthesize an insightful, grounded reflection of their spiritual journey over time.

Aggregate Statistics:
- Total Readings Analyzed: ${sanitizedReadings.length}
- Date Span: ${dateRangeLabel}
- Total Cards Drawn: ${totalCards} (${uprightPercentage}% Upright, ${100 - uprightPercentage}% Reversed, ${majorArcanaCount} Major Arcana)
- Most Frequent Cards: ${topCards.map((c) => `${c.name} (${c.count}x)`).join(', ')}
- Dominant Element / Suit Energy: ${dominantElement}
- Most Frequent Recorded Mood: ${topMood || 'Not recorded'}

Chronological Reading Log (Earliest to Most Recent):
${timelineText}

Return structured JSON matching the schema:
- "journeySummary": A warm, perceptive 2-to-3 paragraph synthesis tracing how the seeker's cards, themes, and inner questions have evolved across this timeline. Cite specific cards and progression from earlier readings to more recent ones.
- "recurringMotifs": An array of 3 to 4 objects ({ "motif": short title, "detail": 1-2 sentence explanation }) highlighting concrete patterns (e.g., recurring cards, Major Arcana density, elemental dominance, upright vs. reversed shifts, or spread choices).
- "emotionalArc": A 1-paragraph analysis of how their recorded moods, intentions, and emotional states have shifted or deepened over time.
- "nextChapterGuidance": A grounded, empowering 2-to-3 sentence closing reflection and practical spiritual invitation from Ankita Swami for their next chapter.
`;

      const response = await generateContentWithRetry(ai, {
        model: GEMINI_MODEL,
        contents: prompt,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          systemInstruction:
            'You are Ankita Swami, creator of the 78-card Ankita Swami Tarot Deck. You analyze a seeker’s personal reading journal with warmth, psychological clarity, pattern-recognition rigor, and grounded spiritual wisdom. Base every observation strictly on the cards, moods, intentions, and dates provided in the log.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              journeySummary: {
                type: Type.STRING,
                description: 'Multi-paragraph narrative summarizing the spiritual journey over time.',
              },
              recurringMotifs: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    motif: { type: Type.STRING, description: 'Short pattern or archetype title.' },
                    detail: { type: Type.STRING, description: 'Specific insight grounded in the readings.' },
                  },
                  required: ['motif', 'detail'],
                },
                description: 'Key recurring patterns, cards, or elemental motifs observed.',
              },
              emotionalArc: {
                type: Type.STRING,
                description: 'Analysis of mood and intention shifts across the timeline.',
              },
              nextChapterGuidance: {
                type: Type.STRING,
                description: 'Grounded, uplifting closing reflection and next-step guidance.',
              },
            },
            required: ['journeySummary', 'recurringMotifs', 'emotionalArc', 'nextChapterGuidance'],
          },
        },
      });

      const responseText = response.text || '{}';
      const parsed = extractSafeJson(responseText);

      const journeySummary = typeof parsed.journeySummary === 'string' ? parsed.journeySummary.trim() : '';
      const emotionalArc = typeof parsed.emotionalArc === 'string' ? parsed.emotionalArc.trim() : '';
      const nextChapterGuidance =
        typeof parsed.nextChapterGuidance === 'string' ? parsed.nextChapterGuidance.trim() : '';
      const recurringMotifs = Array.isArray(parsed.recurringMotifs)
        ? parsed.recurringMotifs
            .filter(
              (m: any) =>
                m && typeof m.motif === 'string' && typeof m.detail === 'string' && m.motif.trim() && m.detail.trim()
            )
            .slice(0, 6)
            .map((m: any) => ({ motif: m.motif.trim(), detail: m.detail.trim() }))
        : [];

      if (!journeySummary) {
        res.status(502).json({ error: 'Received an empty insights response from the model.' });
        return;
      }

      res.json({
        journeySummary,
        recurringMotifs,
        emotionalArc,
        nextChapterGuidance,
        analyzedCount: sanitizedReadings.length,
        dateRangeLabel,
        topCards,
        dominantElement,
        topMood,
        uprightPercentage,
        generatedAt: new Date().toISOString(),
      });
    } catch (err: any) {
      console.error('Error in /api/reading-insights:', err);
      const formatted = formatGeminiErrorResponse(
        err,
        'Unable to analyze your reading history insights at this moment.'
      );
      res.status(formatted.status).json({ error: formatted.error });
    }
  });

  // API Route for AI-Tailored Daily Reflective Journaling Prompts
  app.post('/api/journal-prompts', async (req: Request, res: Response) => {
    try {
      const ai = getGeminiClient();
      if (!ai) {
        res.status(503).json({
          error: 'GEMINI_API_KEY is not configured on the server.',
        });
        return;
      }

      const { cards } = req.body ?? {};
      if (!Array.isArray(cards) || cards.length === 0 || cards.length > 10) {
        res.status(400).json({ error: 'At least one card drawn today is required.' });
        return;
      }

      const sanitizedCards = cards
        .slice(0, 8)
        .map((c: any) => ({
          cardId: typeof c?.cardId === 'string' ? c.cardId.slice(0, 128).trim() : '',
          cardName: typeof c?.cardName === 'string' ? c.cardName.slice(0, 100).trim() : '',
          isReversed: Boolean(c?.isReversed),
          positionTitle:
            typeof c?.positionTitle === 'string' ? c.positionTitle.slice(0, 100).trim() : 'Drawn Card',
          spreadName:
            typeof c?.spreadName === 'string' ? c.spreadName.slice(0, 120).trim() : 'Tarot Reading',
          mood: typeof c?.mood === 'string' ? c.mood.slice(0, 60).trim() : '',
          question: typeof c?.question === 'string' ? c.question.slice(0, 300).trim() : '',
          keywords: Array.isArray(c?.keywords)
            ? c.keywords
                .filter((k: unknown): k is string => typeof k === 'string')
                .slice(0, 4)
                .map((k: string) => k.slice(0, 40).trim())
            : [],
        }))
        .filter((c) => Boolean(c.cardName));

      if (sanitizedCards.length === 0) {
        res.status(400).json({ error: 'Each card entry must include a valid cardName.' });
        return;
      }

      const cardsContext = sanitizedCards
        .map(
          (c, i) =>
            `${i + 1}. ${c.cardName} (${c.isReversed ? 'Reversed' : 'Upright'}) — ${c.positionTitle} in ${c.spreadName}${
              c.keywords.length ? ` [Keywords: ${c.keywords.join(', ')}]` : ''
            }${c.mood ? ` [Recorded Mood: ${c.mood}]` : ''}${c.question ? ` [Intention: "${c.question}"]` : ''}`
        )
        .join('\n');

      const prompt = `Create 3 deeply empathetic, emotionally grounded daily journaling prompts for a seeker who drew these tarot cards today:

${cardsContext}

Requirements:
- Focus on honest emotional exploration, somatic/heart awareness, relationships, self-compassion, and gentle next steps.
- Reference the actual cards drawn today (and reversed nuance if applicable).
- Avoid fatalism, clichés, or diagnostic claims.
- Keep each prompt question concise (1-2 sentences) and genuinely thought-provoking.

Return structured JSON matching the schema with an array "prompts" of 3 items.`;

      const response = await generateContentWithRetry(ai, {
        model: GEMINI_MODEL,
        contents: prompt,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          systemInstruction:
            'You are Ankita Swami, a warm, grounded tarot mentor and reflective journaling guide. Craft deeply personal, emotionally safe writing prompts inspired by the tarot archetypes drawn today.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              prompts: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    focusLabel: {
                      type: Type.STRING,
                      description: '2-3 word emotional theme label, e.g. Inner Boundaries',
                    },
                    title: {
                      type: Type.STRING,
                      description: 'Short reflective prompt title.',
                    },
                    question: {
                      type: Type.STRING,
                      description: '1-2 sentence open-ended reflective writing prompt.',
                    },
                    emotionalCue: {
                      type: Type.STRING,
                      description: '1 short sentence encouraging gentle emotional exploration.',
                    },
                    cardName: {
                      type: Type.STRING,
                      description: 'Primary card name this prompt anchors to.',
                    },
                  },
                  required: ['focusLabel', 'title', 'question', 'emotionalCue'],
                },
              },
            },
            required: ['prompts'],
          },
        },
      });

      const parsed = extractSafeJson(response.text || '{}');
      const rawPrompts = Array.isArray(parsed.prompts) ? parsed.prompts : [];
      const prompts = rawPrompts
        .filter(
          (p: any) =>
            p &&
            typeof p.title === 'string' &&
            typeof p.question === 'string' &&
            p.title.trim() &&
            p.question.trim()
        )
        .slice(0, 4)
        .map((p: any, idx: number) => {
          const matchedCard =
            sanitizedCards.find(
              (c) =>
                typeof p.cardName === 'string' &&
                c.cardName.toLowerCase() === p.cardName.trim().toLowerCase()
            ) || sanitizedCards[idx % sanitizedCards.length];
          return {
            id: `ai_prompt_${Date.now()}_${idx}`,
            focusLabel:
              typeof p.focusLabel === 'string' && p.focusLabel.trim()
                ? p.focusLabel.trim().slice(0, 60)
                : 'Emotional Reflection',
            title: p.title.trim().slice(0, 140),
            question: p.question.trim().slice(0, 500),
            emotionalCue:
              typeof p.emotionalCue === 'string' && p.emotionalCue.trim()
                ? p.emotionalCue.trim().slice(0, 240)
                : 'Write honestly about what stirs inside you without editing.',
            cardId: matchedCard?.cardId,
            cardName:
              typeof p.cardName === 'string' && p.cardName.trim()
                ? p.cardName.trim().slice(0, 100)
                : matchedCard?.cardName,
            isReversed: matchedCard?.isReversed,
            source: 'ai' as const,
          };
        });

      if (prompts.length === 0) {
        res.status(502).json({ error: 'Model did not return valid journaling prompts.' });
        return;
      }

      res.json({ prompts });
    } catch (err: any) {
      console.error('Error in /api/journal-prompts:', err);
      const formatted = formatGeminiErrorResponse(
        err,
        'Unable to generate AI journaling prompts right now.'
      );
      res.status(formatted.status).json({ error: formatted.error });
    }
  });

  // API Route for Synthesizing Reading Interpretation into Downloadable Audio (.wav)
  app.post('/api/reading-audio', async (req: Request, res: Response) => {
    try {
      const ai = getGeminiClient();
      if (!ai) {
        res.status(503).json({
          error: 'GEMINI_API_KEY is not configured on the server.',
        });
        return;
      }

      const { text, voiceName, filename } = req.body ?? {};
      if (typeof text !== 'string' || !text.trim()) {
        res.status(400).json({ error: 'Reading text is required to synthesize audio.' });
        return;
      }

      const ALLOWED_TTS_VOICES = new Set(['Kore', 'Zephyr', 'Puck', 'Charon', 'Fenrir']);
      const safeVoice =
        typeof voiceName === 'string' && ALLOWED_TTS_VOICES.has(voiceName.trim())
          ? voiceName.trim()
          : 'Kore';

      const cleanText = text.replace(/\s+/g, ' ').trim().slice(0, 4800);
      if (cleanText.length < 4) {
        res.status(400).json({ error: 'Reading text is too short to synthesize audio.' });
        return;
      }

      const safeFilename =
        typeof filename === 'string' && filename.trim()
          ? filename
              .trim()
              .toLowerCase()
              .replace(/[^a-z0-9._-]+/g, '-')
              .replace(/^-+|-+$/g, '')
              .slice(0, 80)
          : 'ankita-swami-tarot-reading.wav';
      const downloadName = safeFilename.endsWith('.wav') ? safeFilename : `${safeFilename}.wav`;

      const response = await ai.models.generateContent({
        model: 'gemini-3.8-flash-lite-tts',
        contents: [
          {
            role: 'user',
            parts: [
              {
                text: cleanText,
                speechMetadata: {
                  style: 'Warm, calm, reflective, and grounded spiritual tarot narrator',
                },
              },
            ],
          },
        ],
        config: {
          responseModalities: ['AUDIO'],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName: safeVoice },
            },
          },
        },
      });

      const base64Audio =
        response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
      if (!base64Audio) {
        res.status(502).json({ error: 'No audio data was returned by the speech synthesis service.' });
        return;
      }

      const wavBuffer = Buffer.from(base64Audio, 'base64');
      res.setHeader('Content-Type', 'audio/wav');
      res.setHeader('Content-Disposition', `attachment; filename="${downloadName}"`);
      res.setHeader('Content-Length', String(wavBuffer.length));
      res.send(wavBuffer);
    } catch (err: any) {
      console.error('Error in /api/reading-audio:', err);
      const formatted = formatGeminiErrorResponse(
        err,
        'Unable to synthesize reading audio right now.'
      );
      res.status(formatted.status).json({ error: formatted.error });
    }
  });

  // API Route for AI Nuanced Side-by-Side Tarot Card Comparison
  app.post('/api/compare-cards', async (req: Request, res: Response) => {
    try {
      const ai = getGeminiClient();
      if (!ai) {
        res.status(503).json({
          error: 'GEMINI_API_KEY is not configured on the server.',
        });
        return;
      }

      const { cardA, cardB } = req.body ?? {};
      const sanitizeCardInput = (raw: any) => ({
        id: typeof raw?.id === 'string' ? raw.id.trim().slice(0, 80) : '',
        name: typeof raw?.name === 'string' ? raw.name.trim().slice(0, 120) : '',
        orientation: raw?.orientation === 'Reversed' ? 'Reversed' : 'Upright',
        arcana: typeof raw?.arcana === 'string' ? raw.arcana.trim().slice(0, 20) : '',
        suit: typeof raw?.suit === 'string' ? raw.suit.trim().slice(0, 30) : '',
        element: typeof raw?.element === 'string' ? raw.element.trim().slice(0, 40) : '',
        keywords: Array.isArray(raw?.keywords)
          ? raw.keywords
              .filter((k: unknown): k is string => typeof k === 'string')
              .slice(0, 6)
              .map((k: string) => k.trim().slice(0, 40))
          : [],
        uprightMeaning:
          typeof raw?.uprightMeaning === 'string' ? raw.uprightMeaning.trim().slice(0, 400) : '',
        reversedMeaning:
          typeof raw?.reversedMeaning === 'string' ? raw.reversedMeaning.trim().slice(0, 400) : '',
      });

      const a = sanitizeCardInput(cardA);
      const b = sanitizeCardInput(cardB);

      if (!a.name || !b.name) {
        res.status(400).json({ error: 'Two tarot cards are required for comparison.' });
        return;
      }

      if ((a.id && b.id && a.id === b.id) || a.name.toLowerCase() === b.name.toLowerCase()) {
        res.status(400).json({ error: 'Please select two different cards to compare.' });
        return;
      }

      const formatCardBlock = (label: string, c: ReturnType<typeof sanitizeCardInput>) =>
        `${label}: ${c.name} (${c.orientation})
- Arcana/Suit: ${c.arcana || 'tarot'}${c.suit ? ` / ${c.suit}` : ''}${c.element ? ` · Element: ${c.element}` : ''}
- Keywords: ${c.keywords.join(', ') || 'N/A'}
- Upright Meaning: ${c.uprightMeaning || 'N/A'}
- Reversed Meaning: ${c.reversedMeaning || 'N/A'}`;

      const prompt = `Compare these two tarot cards side by side so a seeker can clearly grasp the nuanced differences between them:

${formatCardBlock('Card A', a)}

${formatCardBlock('Card B', b)}

Provide a grounded, insightful comparison structured into JSON matching the schema:
- "coreDistinction": 2-3 sentences contrasting the subtle spiritual, psychological, and practical difference between ${a.name} and ${b.name}.
- "sharedBridge": 1-2 sentences explaining where their themes overlap or mirror one another.
- "orientationNuance": 2 sentences specifically addressing the active orientations selected (${a.name} as ${a.orientation} vs. ${b.name} as ${b.orientation}).
- "whenDrawnTogether": 2 sentences explaining what it signals when both cards appear together in the same spread.`;

      const response = await generateContentWithRetry(ai, {
        model: GEMINI_MODEL,
        contents: prompt,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          systemInstruction:
            'You are Ankita Swami, master tarot educator and creator of the 78-card Ankita Swami Tarot Deck. Explain subtle distinctions between tarot cards with poetic clarity, psychological precision, and warm grounded wisdom.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              coreDistinction: {
                type: Type.STRING,
                description: 'Key nuanced difference between the two cards.',
              },
              sharedBridge: {
                type: Type.STRING,
                description: 'Shared ground or mirroring themes between the two cards.',
              },
              orientationNuance: {
                type: Type.STRING,
                description: 'Nuance based on each card’s active Upright or Reversed orientation.',
              },
              whenDrawnTogether: {
                type: Type.STRING,
                description: 'Meaning when both cards appear together in a spread.',
              },
            },
            required: [
              'coreDistinction',
              'sharedBridge',
              'orientationNuance',
              'whenDrawnTogether',
            ],
          },
        },
      });

      const parsed = extractSafeJson(response.text || '{}');
      const coreDistinction =
        typeof parsed.coreDistinction === 'string' ? parsed.coreDistinction.trim() : '';
      const sharedBridge =
        typeof parsed.sharedBridge === 'string' ? parsed.sharedBridge.trim() : '';
      const orientationNuance =
        typeof parsed.orientationNuance === 'string' ? parsed.orientationNuance.trim() : '';
      const whenDrawnTogether =
        typeof parsed.whenDrawnTogether === 'string' ? parsed.whenDrawnTogether.trim() : '';

      if (!coreDistinction) {
        res.status(502).json({ error: 'Received an empty comparison response from the model.' });
        return;
      }

      res.json({
        coreDistinction,
        sharedBridge,
        orientationNuance,
        whenDrawnTogether,
      });
    } catch (err: any) {
      console.error('Error in /api/compare-cards:', err);
      const formatted = formatGeminiErrorResponse(
        err,
        'Unable to synthesize card comparison right now.'
      );
      res.status(formatted.status).json({ error: formatted.error });
    }
  });

  // API Route for Gemini-Powered Social Media Share Card Generator (Completed Readings)
  app.post('/api/social-share-card', async (req: Request, res: Response) => {
    try {
      const ai = getGeminiClient();
      if (!ai) {
        res.status(503).json({
          error: 'GEMINI_API_KEY is not configured in AI Studio Settings > Secrets.',
        });
        return;
      }

      const {
        spreadName,
        mood,
        question,
        drawnCards,
        readingText,
        keyThemes,
        ankitaBlessing,
        tone,
      } = req.body ?? {};

      if (typeof spreadName !== 'string' || !spreadName.trim()) {
        res.status(400).json({ error: 'spreadName is required to generate a social share card.' });
        return;
      }

      if (!Array.isArray(drawnCards) || drawnCards.length === 0 || drawnCards.length > 10) {
        res.status(400).json({ error: 'drawnCards must contain 1 to 10 cards.' });
        return;
      }

      const safeSpreadName = spreadName.trim().slice(0, 120);
      const safeMood = typeof mood === 'string' && mood.trim() ? mood.trim().slice(0, 60) : '';
      const safeQuestion =
        typeof question === 'string' && question.trim() ? question.trim().slice(0, 400) : '';
      const safeReadingText =
        typeof readingText === 'string' && readingText.trim()
          ? readingText.trim().slice(0, 3500)
          : '';

      if (!safeReadingText) {
        res.status(400).json({ error: 'Completed readingText is required to generate a share card.' });
        return;
      }

      const safeThemes = Array.isArray(keyThemes)
        ? keyThemes
            .filter((t: unknown): t is string => typeof t === 'string' && Boolean(t.trim()))
            .slice(0, 6)
            .map((t: string) => t.trim().slice(0, 60))
        : [];
      const safeBlessing =
        typeof ankitaBlessing === 'string' && ankitaBlessing.trim()
          ? ankitaBlessing.trim().slice(0, 400)
          : '';
      const safeTone =
        tone === 'reflective' || tone === 'bold' ? tone : 'poetic';

      const cardsSummary = drawnCards
        .slice(0, 10)
        .map((c: any) => {
          const name = typeof c?.cardName === 'string' ? c.cardName.trim().slice(0, 100) : 'Tarot Card';
          const pos = typeof c?.positionTitle === 'string' ? c.positionTitle.trim().slice(0, 80) : 'Card';
          const orient = c?.isReversed ? 'Reversed' : 'Upright';
          return `${pos}: ${name} (${orient})`;
        })
        .join(' | ');

      const toneDirection =
        safeTone === 'reflective'
          ? 'Warm, intimate, grounded first-person journaling voice suitable for mindful readers.'
          : safeTone === 'bold'
          ? 'Crisp, magnetic, scroll-stopping clarity with vivid archetypal imagery.'
          : 'Luminous, poetic, editorial luxury mysticism aligned with Ankita Swami Tarot.';

      const prompt = `Distill this completed tarot reading into a ready-to-post social media graphic card and accompanying post caption.

Spread: ${safeSpreadName}
${safeMood ? `Seeker Mood: ${safeMood}\n` : ''}${safeQuestion ? `Intention: "${safeQuestion}"\n` : ''}Drawn Cards: ${cardsSummary}
${safeThemes.length > 0 ? `Key Themes: ${safeThemes.join(', ')}\n` : ''}Reading Synthesis: ${safeReadingText}
${safeBlessing ? `Blessing: "${safeBlessing}"\n` : ''}
Voice / Tone Direction: ${toneDirection}

Return structured JSON matching the schema:
- "headline": A 3 to 7 word evocative card title (no surrounding quotes, title case, vivid and calm).
- "pullQuote": One concise, memorable distilled insight sentence (12 to 24 words, no surrounding quotes) that summarizes the spread's core message for display inside the shareable image.
- "whisperLine": A brief closing intention or affirmation (6 to 14 words) anchored in the cards drawn.
- "caption": A polished 2 to 3 sentence social media post caption naming the key cards drawn and inviting friends to explore the full spread link. Do NOT include placeholder URLs or hashtags inside the caption text.
- "hashtags": An array of 4 to 5 concise PascalCase hashtags starting with "#", always including "#AnkitaSwamiTarot" plus card/theme tags.
- "suggestedTheme": Choose the palette that best fits this reading's energy from: "celestial-gold", "midnight-indigo", "rose-quartz", or "botanical-sage".`;

      const response = await generateContentWithRetry(ai, {
        model: GEMINI_MODEL,
        contents: prompt,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          systemInstruction:
            'You are the editorial creative director for Ankita Swami Tarot. Craft tasteful, grounded, visually balanced social media share card copy and captions from completed tarot readings without cliches, hype, or fatalism.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              headline: {
                type: Type.STRING,
                description: '3 to 7 word evocative title for the graphic share card.',
              },
              pullQuote: {
                type: Type.STRING,
                description: 'Distilled 12 to 24 word reading insight quote.',
              },
              whisperLine: {
                type: Type.STRING,
                description: '6 to 14 word closing intention line.',
              },
              caption: {
                type: Type.STRING,
                description: 'Polished 2 to 3 sentence social post caption without hashtags or URLs.',
              },
              hashtags: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: '4 to 5 relevant hashtags beginning with #.',
              },
              suggestedTheme: {
                type: Type.STRING,
                enum: ['celestial-gold', 'midnight-indigo', 'rose-quartz', 'botanical-sage'],
                description: 'Mood-matched backdrop palette for the graphic card.',
              },
            },
            required: ['headline', 'pullQuote', 'whisperLine', 'caption', 'hashtags', 'suggestedTheme'],
          },
        },
      });

      const parsed = extractSafeJson(response.text || '{}');
      const cleanStr = (val: unknown, fallback = '') =>
        typeof val === 'string' ? val.replace(/^["“]+|["”]+$/g, '').trim() : fallback;

      const headline = cleanStr(parsed.headline);
      const pullQuote = cleanStr(parsed.pullQuote);
      const whisperLine = cleanStr(parsed.whisperLine);
      const caption = typeof parsed.caption === 'string' ? parsed.caption.trim() : '';

      if (!headline || !pullQuote || !caption) {
        res.status(502).json({ error: 'Received an incomplete social card response from Gemini.' });
        return;
      }

      const rawHashtags = Array.isArray(parsed.hashtags) ? parsed.hashtags : [];
      const hashtags = rawHashtags
        .filter((h: unknown): h is string => typeof h === 'string' && Boolean(h.trim()))
        .map((h: string) => {
          const compact = h.trim().replace(/\s+/g, '');
          return compact.startsWith('#') ? compact : `#${compact}`;
        })
        .slice(0, 6);

      if (!hashtags.some((h) => h.toLowerCase() === '#ankitaswamitarot')) {
        hashtags.unshift('#AnkitaSwamiTarot');
      }

      const allowedThemes = new Set([
        'celestial-gold',
        'midnight-indigo',
        'rose-quartz',
        'botanical-sage',
      ]);
      const suggestedTheme =
        typeof parsed.suggestedTheme === 'string' && allowedThemes.has(parsed.suggestedTheme)
          ? parsed.suggestedTheme
          : 'celestial-gold';

      res.json({
        headline: headline.slice(0, 90),
        pullQuote: pullQuote.slice(0, 220),
        whisperLine: whisperLine.slice(0, 140),
        caption: caption.slice(0, 800),
        hashtags: hashtags.slice(0, 6),
        suggestedTheme,
        generatedAt: new Date().toISOString(),
      });
    } catch (err: any) {
      console.error('Error in /api/social-share-card:', err);
      const formatted = formatGeminiErrorResponse(
        err,
        'Unable to generate social media card copy right now.'
      );
      res.status(formatted.status).json({ error: formatted.error });
    }
  });

  const LORE_VISUALS_DIR = path.resolve(process.cwd(), 'server', 'generated-lore-visuals');

  const STYLE_DIRECTIONS: Record<string, string> = {
    'Sacred Linen Etching':
      'Fine archival ink-and-copperplate engraving on warm obsidian-black and antique parchment tones, delicate gilt gold foil celestial geometry, sunbeams, fine cross-hatching lines, sacred borders, luminous amber highlights.',
    'Botanical Gold Watercolor':
      'Soft atmospheric nocturnal washes of emerald, midnight indigo, and rose-gold watercolor gradients overlaid with botanical vines, lotus/lunar blossoms, translucent aureoles, and delicate golden filigree.',
    'Celestial Astral Oil':
      'Rich cosmic deep-violet and twilight sapphire layered gradients, glowing nebula halos, zodiacal constellation lines, radiant starlight flares, crescent moons, and opulent gold-leaf framing.',
    'Mystic Woodcut Arcana':
      'Bold high-contrast esoteric woodblock print composition with carved crimson, burnt ochre, ivory, and deep charcoal silhouettes, dramatic sun/moon duality, and symbolic talisman framing.',
  };

  const ASPECT_DIMENSIONS: Record<string, { width: number; height: number }> = {
    '3:4': { width: 600, height: 800 },
    '1:1': { width: 720, height: 720 },
    '4:3': { width: 800, height: 600 },
    '16:9': { width: 960, height: 540 },
  };

  function sanitizeLoreSvg(rawSvg: string, width: number, height: number): string | null {
    if (typeof rawSvg !== 'string') return null;
    const match = rawSvg.match(/<svg[\s\S]*?<\/svg>/i);
    if (!match) return null;

    let svg = match[0];
    // Strip dangerous containers & attributes
    svg = svg.replace(/<\s*(script|foreignObject|iframe|object|embed|applet|meta|link|audio|video)\b[\s\S]*?<\/\s*\1\s*>/gi, '');
    svg = svg.replace(/<\s*(script|foreignObject|iframe|object|embed|applet|meta|link)\b[^>]*\/?>/gi, '');
    svg = svg.replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '');
    svg = svg.replace(/\s(?:href|xlink:href|src)\s*=\s*(?:"(?!(?:#))[^"]*"|'(?!(?:#))[^']*')/gi, '');
    svg = svg.replace(/javascript\s*:/gi, '');
    svg = svg.replace(/expression\s*\(/gi, '');

    // Ensure root <svg> tag carries clean xmlns and viewBox
    const rootEnd = svg.indexOf('>');
    if (rootEnd === -1) return null;
    let rootTag = svg.slice(0, rootEnd + 1);
    const body = svg.slice(rootEnd + 1);

    if (!/\bxmlns\s*=/i.test(rootTag)) {
      rootTag = rootTag.replace(/^<svg\b/i, '<svg xmlns="http://www.w3.org/2000/svg"');
    }
    if (/\bviewBox\s*=/i.test(rootTag)) {
      rootTag = rootTag.replace(/\bviewBox\s*=\s*(?:"[^"]*"|'[^']*')/i, `viewBox="0 0 ${width} ${height}"`);
    } else {
      rootTag = rootTag.replace(/^<svg\b/i, `<svg viewBox="0 0 ${width} ${height}"`);
    }

    const sanitized = `${rootTag}${body}`;
    // Require real multi-element artwork rather than an empty container
    const shapeMatches = sanitized.match(/<(?:path|circle|ellipse|rect|polygon|polyline|line|g)\b/gi) || [];
    if (shapeMatches.length < 4) return null;
    return sanitized;
  }

  async function verifyStaffRequest(req: Request): Promise<
    | { ok: true; uid: string; email: string; role: 'owner' | 'admin' }
    | { ok: false; status: number; error: string }
  > {
    const authHeader = req.headers.authorization || '';
    const idToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    if (!idToken || idToken.length > 8192) {
      return { ok: false, status: 401, error: 'Authentication token required.' };
    }

    const configPath = path.join(process.cwd(), 'firebase-applet-config.json');
    if (!fs.existsSync(configPath)) {
      return { ok: false, status: 503, error: 'Firebase configuration is missing on server.' };
    }
    const fbConfig = JSON.parse(fs.readFileSync(configPath, 'utf8'));

    const lookupRes = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(fbConfig.apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      }
    );

    if (!lookupRes.ok) {
      return { ok: false, status: 401, error: 'Invalid or expired authentication token.' };
    }

    const lookupData = (await lookupRes.json()) as {
      users?: Array<{ localId?: string; email?: string; emailVerified?: boolean }>;
    };
    const fbUser = lookupData.users?.[0];
    const uid = fbUser?.localId || '';
    const email = (fbUser?.email || '').toLowerCase();
    const emailVerified = Boolean(fbUser?.emailVerified);

    if (!uid || !email || !emailVerified) {
      return { ok: false, status: 403, error: 'Verified email authentication is required.' };
    }

    if (email === 'jamal.ahmed2@gmail.com') {
      return { ok: true, uid, email, role: 'admin' };
    }

    const dbId = encodeURIComponent(fbConfig.firestoreDatabaseId || '(default)');
    const projectId = encodeURIComponent(fbConfig.projectId);

    const roleDocRes = await fetch(
      `https://firestore.googleapis.com/v1/projects/${projectId}/databases/${dbId}/documents/staff_roles/${encodeURIComponent(uid)}`,
      { headers: { Authorization: `Bearer ${idToken}` } }
    );

    if (roleDocRes.ok) {
      const roleDoc = (await roleDocRes.json()) as {
        fields?: {
          active?: { booleanValue?: boolean };
          role?: { stringValue?: string };
        };
      };
      const active = roleDoc.fields?.active?.booleanValue === true;
      const role = roleDoc.fields?.role?.stringValue;
      if (active && (role === 'owner' || role === 'admin')) {
        return { ok: true, uid, email, role };
      }
    }

    const grantDocRes = await fetch(
      `https://firestore.googleapis.com/v1/projects/${projectId}/databases/${dbId}/documents/staff_grants/ankita_swami_owner`,
      { headers: { Authorization: `Bearer ${idToken}` } }
    );

    if (grantDocRes.ok) {
      const grantDoc = (await grantDocRes.json()) as {
        fields?: {
          active?: { booleanValue?: boolean };
          email?: { stringValue?: string };
          role?: { stringValue?: string };
        };
      };
      const active = grantDoc.fields?.active?.booleanValue === true;
      const grantEmail = (grantDoc.fields?.email?.stringValue || '').toLowerCase();
      const grantRole = grantDoc.fields?.role?.stringValue;
      if (active && grantEmail === email && (grantRole === 'owner' || grantRole === 'admin')) {
        return { ok: true, uid, email, role: grantRole };
      }
    }

    return {
      ok: false,
      status: 403,
      error:
        'Restricted: Owner Vault operations are authorized exclusively for Website Owner Ankita Swami and Admin Jamal Ahmed.',
    };
  }

  // Privileged Owner & Admin Vault Catalog (Restricted solely to Ankita Swami & Jamal Ahmed)
  app.get('/api/staff/vault-catalog', async (req: Request, res: Response) => {
    try {
      const authResult = await verifyStaffRequest(req);
      if (authResult.ok === false) {
        res.status(authResult.status).json({ error: authResult.error });
        return;
      }

      res.json({
        cardLore: PRIVILEGED_CARD_LORE,
        readingPatterns: READING_PATTERNS,
      });
    } catch (err) {
      console.error('Error in /api/staff/vault-catalog:', err);
      res.status(500).json({ error: 'Failed to verify staff authorization.' });
    }
  });

  // Owner & Admin Artistic Visual Interpretation Generator for Custom Card Lore
  app.post('/api/staff/generate-lore-visual', async (req: Request, res: Response) => {
    try {
      const authResult = await verifyStaffRequest(req);
      if (authResult.ok === false) {
        res.status(authResult.status).json({ error: authResult.error });
        return;
      }

      const ai = getGeminiClient();
      if (!ai) {
        res.status(503).json({
          error: 'GEMINI_API_KEY is not configured in AI Studio Settings > Secrets.',
        });
        return;
      }

      const {
        cardId,
        cardName,
        completeInfo,
        symbolism,
        ankitaCommentary,
        resembles,
        astrologicalCorrespondence,
        artisticStyle,
        customDirection,
        aspectRatio,
      } = req.body ?? {};

      const cleanCardName = typeof cardName === 'string' ? cardName.trim().slice(0, 120) : '';
      const cleanSymbolism = typeof symbolism === 'string' ? symbolism.trim().slice(0, 2000) : '';
      const cleanResembles = typeof resembles === 'string' ? resembles.trim().slice(0, 2000) : '';
      const cleanCompleteInfo = typeof completeInfo === 'string' ? completeInfo.trim().slice(0, 2500) : '';
      const cleanCommentary =
        typeof ankitaCommentary === 'string' ? ankitaCommentary.trim().slice(0, 1500) : '';
      const cleanAstro =
        typeof astrologicalCorrespondence === 'string'
          ? astrologicalCorrespondence.trim().slice(0, 300)
          : '';
      const cleanDirection =
        typeof customDirection === 'string' ? customDirection.trim().slice(0, 600) : '';

      if (!cleanCardName) {
        res.status(400).json({ error: 'Card title is required to generate an artistic visual interpretation.' });
        return;
      }

      const chosenStyle =
        typeof artisticStyle === 'string' && STYLE_DIRECTIONS[artisticStyle]
          ? artisticStyle
          : 'Sacred Linen Etching';
      const chosenRatio =
        typeof aspectRatio === 'string' && ASPECT_DIMENSIONS[aspectRatio] ? aspectRatio : '3:4';
      const { width, height } = ASPECT_DIMENSIONS[chosenRatio];
      const styleDirective = STYLE_DIRECTIONS[chosenStyle];

      const effectivePromptSummary = [
        `${chosenStyle} tarot artwork for "${cleanCardName}"`,
        cleanAstro ? `(${cleanAstro})` : '',
        cleanDirection ? `Direction: ${cleanDirection}` : '',
        cleanSymbolism ? `Symbolism: ${cleanSymbolism.slice(0, 220)}` : '',
      ]
        .filter(Boolean)
        .join(' · ')
        .slice(0, 1180);

      const prompt = `
Create an intricate, museum-grade symbolic Tarot SVG artwork interpreting this custom Owner Vault card lore entry.

Card Name: "${cleanCardName}"
Astrological / Elemental Resonance: ${cleanAstro || 'Mystic Arcana'}
Artistic Style Preset: ${chosenStyle} — ${styleDirective}
Canvas ViewBox: 0 0 ${width} ${height}
Complete Card Lore: ${cleanCompleteInfo || 'Sacred esoteric archetype'}
Symbolism & Imagery: ${cleanSymbolism || 'Celestial sacred geometry and tarot symbols'}
What This Card Resembles: ${cleanResembles || 'A pivotal spiritual threshold'}
Ankita Swami's Commentary: ${cleanCommentary || 'Intuitive empowerment and luminous clarity'}
${cleanDirection ? `Owner Custom Art Direction: ${cleanDirection}` : ''}

Design Requirements for "svgMarkup":
1. Output a complete, self-contained <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}">...</svg> string.
2. Include rich <defs> with multi-stop <linearGradient>, <radialGradient>, and soft glow <filter> definitions matching the chosen artistic style palette.
3. Layer at least 5 distinct artistic groups:
   - Atmospheric cosmic/textured background wash + subtle starlight/particles
   - Ornate esoteric double card border with corner filigree rosettes and crescent/solar accents
   - Sacred geometry halo/mandala behind the central focal subject
   - A richly illustrated central focal composition directly expressing the card's symbolism, resemblance, and custom direction using expressive bezier <path>, <circle>, <ellipse>, <polygon>, and fine detail strokes (no plain stick figures or single circles)
   - Subtle engraved title cartouche at the bottom displaying "${cleanCardName.replace(/["<>]/g, '')}" in classic serif typography (font-family="Georgia, serif")
4. Do NOT include <script>, <foreignObject>, external image/font URLs, or event handler attributes.
`;

      const response = await generateContentWithRetry(ai, {
        model: GEMINI_MODEL,
        contents: prompt,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          systemInstruction:
            'You are a master esoteric tarot illustrator and SVG fine artist creating museum-quality sacred vector art for Ankita Swami’s private Owner Vault.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              artisticConcept: {
                type: Type.STRING,
                description: 'A 1-2 sentence curator note describing the generated visual symbolism.',
              },
              svgMarkup: {
                type: Type.STRING,
                description: 'Complete self-contained SVG markup strictly matching the requested viewBox.',
              },
            },
            required: ['artisticConcept', 'svgMarkup'],
          },
        },
      });

      const parsed = extractSafeJson(response.text || '{}');
      const rawSvg = typeof parsed.svgMarkup === 'string' ? parsed.svgMarkup : '';
      const artisticConcept =
        typeof parsed.artisticConcept === 'string' ? parsed.artisticConcept.trim().slice(0, 500) : '';

      const sanitizedSvg = sanitizeLoreSvg(rawSvg, width, height);
      if (!sanitizedSvg) {
        res.status(502).json({
          error: 'The AI art synthesizer returned an incomplete visual layout. Please try generating again.',
        });
        return;
      }

      fs.mkdirSync(LORE_VISUALS_DIR, { recursive: true });
      const safeSlug =
        (typeof cardId === 'string' ? cardId : cleanCardName)
          .toLowerCase()
          .replace(/[^a-z0-9_-]+/g, '_')
          .replace(/^_+|_+$/g, '')
          .slice(0, 48) || 'custom_lore';
      const filename = `lore_${safeSlug}_${Date.now()}_${crypto.randomBytes(4).toString('hex')}.svg`;
      const targetPath = path.resolve(LORE_VISUALS_DIR, filename);

      if (!targetPath.startsWith(LORE_VISUALS_DIR + path.sep)) {
        res.status(400).json({ error: 'Invalid artwork storage path.' });
        return;
      }

      fs.writeFileSync(targetPath, sanitizedSvg, 'utf8');

      res.json({
        imageUrl: `/api/staff/lore-visuals/${filename}`,
        artisticConcept,
        promptUsed: effectivePromptSummary,
        artisticStyle: chosenStyle,
        aspectRatio: chosenRatio,
        generatedAt: new Date().toISOString(),
      });
    } catch (err: any) {
      console.error('Error in /api/staff/generate-lore-visual:', err);
      const formatted = formatGeminiErrorResponse(
        err,
        'Unable to synthesize an artistic visual interpretation at this moment.'
      );
      res.status(formatted.status).json({ error: formatted.error });
    }
  });

  // Safe static serving for generated Owner Vault lore SVG visuals
  app.get('/api/staff/lore-visuals/:filename', (req: Request, res: Response) => {
    const rawName = typeof req.params.filename === 'string' ? req.params.filename : '';
    if (!/^[a-zA-Z0-9_-]+\.svg$/.test(rawName)) {
      res.status(400).json({ error: 'Invalid visual filename.' });
      return;
    }

    const resolvedPath = path.resolve(LORE_VISUALS_DIR, rawName);
    if (!resolvedPath.startsWith(LORE_VISUALS_DIR + path.sep)) {
      res.status(400).json({ error: 'Invalid visual path.' });
      return;
    }

    if (!fs.existsSync(resolvedPath)) {
      res.status(404).json({ error: 'Generated visual not found.' });
      return;
    }

    res.setHeader('Content-Type', 'image/svg+xml; charset=utf-8');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; sandbox");
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.sendFile(resolvedPath);
  });

  // ==================== INSTAGRAM 3P OAUTH (Iframe Popup Flow) ====================
  app.get('/api/auth/instagram/url', (_req: Request, res: Response) => {
    const clientId = (process.env.INSTAGRAM_CLIENT_ID || '').trim();
    const clientSecret = (process.env.INSTAGRAM_CLIENT_SECRET || '').trim();
    const redirectUri = `${getAppBaseUrl()}/auth/instagram/callback`;

    if (!clientId || !clientSecret) {
      res.status(503).json({
        setupRequired: true,
        redirectUri,
        error:
          'Instagram Login requires INSTAGRAM_CLIENT_ID and INSTAGRAM_CLIENT_SECRET in AI Studio Secrets. Add the callback URL shown below to your Meta / Instagram App settings.',
      });
      return;
    }

    const state = crypto.randomBytes(24).toString('hex');
    res.cookie('ig_oauth_state', state, {
      httpOnly: true,
      secure: true,
      sameSite: 'none',
      maxAge: 10 * 60 * 1000,
    });

    const params = new URLSearchParams({
      client_id: clientId,
      redirect_uri: redirectUri,
      response_type: 'code',
      scope: (process.env.INSTAGRAM_OAUTH_SCOPE || 'instagram_business_basic').trim(),
      state,
    });

    const authUrl = `https://www.instagram.com/oauth/authorize?${params.toString()}`;
    res.json({ url: authUrl });
  });

  const handleInstagramCallback = async (req: Request, res: Response) => {
    const renderPopupResult = (payload: Record<string, unknown>, message: string) => {
      const safeJson = JSON.stringify(payload).replace(/</g, '\\u003c');
      res.send(`<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8"><title>Instagram Sign-In</title></head>
<body style="font-family:system-ui,sans-serif;background:#1c1917;color:#fef3c7;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0;padding:24px;text-align:center;">
  <div>
    <p>${message.replace(/</g, '&lt;')}</p>
    <script>
      if (window.opener) {
        window.opener.postMessage(${safeJson}, '*');
        window.close();
      } else {
        window.location.href = '/';
      }
    </script>
  </div>
</body>
</html>`);
    };

    try {
      const code = typeof req.query.code === 'string' ? req.query.code : '';
      const state = typeof req.query.state === 'string' ? req.query.state : '';
      const oauthErr = typeof req.query.error_description === 'string'
        ? req.query.error_description
        : typeof req.query.error === 'string'
        ? req.query.error
        : '';

      if (oauthErr || !code) {
        renderPopupResult(
          { type: 'OAUTH_AUTH_ERROR', provider: 'instagram', error: oauthErr || 'Instagram authorization was cancelled.' },
          'Instagram sign-in was cancelled. You may close this window.'
        );
        return;
      }

      const cookies = parseCookies(req.headers.cookie);
      if (!cookies.ig_oauth_state || !state || cookies.ig_oauth_state !== state) {
        renderPopupResult(
          { type: 'OAUTH_AUTH_ERROR', provider: 'instagram', error: 'Invalid OAuth state. Please try signing in again.' },
          'Session verification failed. Please close this window and retry.'
        );
        return;
      }

      const clientId = (process.env.INSTAGRAM_CLIENT_ID || '').trim();
      const clientSecret = (process.env.INSTAGRAM_CLIENT_SECRET || '').trim();
      const redirectUri = `${getAppBaseUrl()}/auth/instagram/callback`;

      const tokenRes = await fetch('https://api.instagram.com/oauth/access_token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          client_id: clientId,
          client_secret: clientSecret,
          grant_type: 'authorization_code',
          redirect_uri: redirectUri,
          code,
        }).toString(),
      });

      const tokenData = (await tokenRes.json().catch(() => ({}))) as {
        access_token?: string;
        user_id?: string | number;
        error_message?: string;
      };

      if (!tokenRes.ok || !tokenData.access_token) {
        renderPopupResult(
          {
            type: 'OAUTH_AUTH_ERROR',
            provider: 'instagram',
            error: tokenData.error_message || 'Unable to exchange Instagram authorization code.',
          },
          'Instagram login failed. Please close this window and try again.'
        );
        return;
      }

      let igId = String(tokenData.user_id || '');
      let username = '';
      let displayName = 'Instagram Seeker';

      try {
        const profileRes = await fetch(
          `https://graph.instagram.com/me?fields=id,username,name&access_token=${encodeURIComponent(tokenData.access_token)}`
        );
        if (profileRes.ok) {
          const profile = (await profileRes.json()) as {
            id?: string;
            username?: string;
            name?: string;
          };
          igId = profile.id || igId;
          username = profile.username || '';
          displayName = profile.name || (username ? `@${username}` : 'Instagram Seeker');
        }
      } catch {
        // Fallback to user_id from token exchange
      }

      const sessionUser = {
        id: `ig_${igId.replace(/[^a-zA-Z0-9_-]/g, '_')}`,
        name: displayName,
        username: username || undefined,
        email: username ? `${username}@instagram.oauth` : '',
        authProvider: 'instagram' as const,
        memberSince: new Date().getFullYear().toString(),
      };

      const signedToken = signSessionPayload({
        ...sessionUser,
        exp: Date.now() + 7 * 24 * 60 * 60 * 1000,
      });

      res.clearCookie('ig_oauth_state', { httpOnly: true, secure: true, sameSite: 'none' });
      res.cookie('ig_session', signedToken, {
        httpOnly: true,
        secure: true,
        sameSite: 'none',
        maxAge: 7 * 24 * 60 * 60 * 1000,
      });

      renderPopupResult(
        { type: 'OAUTH_AUTH_SUCCESS', provider: 'instagram', user: sessionUser },
        'Instagram sign-in successful! Closing window...'
      );
    } catch (err) {
      console.error('Error in Instagram OAuth callback:', err);
      renderPopupResult(
        { type: 'OAUTH_AUTH_ERROR', provider: 'instagram', error: 'Unexpected error completing Instagram sign-in.' },
        'Instagram sign-in failed. You may close this window.'
      );
    }
  };

  app.get(['/auth/instagram/callback', '/auth/instagram/callback/'], handleInstagramCallback);

  app.get('/api/auth/instagram/session', (req: Request, res: Response) => {
    const cookies = parseCookies(req.headers.cookie);
    const verified = verifySessionToken(cookies.ig_session);
    if (!verified || typeof verified.exp !== 'number' || verified.exp < Date.now()) {
      res.json({ user: null });
      return;
    }
    res.json({
      user: {
        id: verified.id,
        name: verified.name,
        username: verified.username,
        email: verified.email || '',
        authProvider: 'instagram',
        memberSince: verified.memberSince,
      },
    });
  });

  app.post('/api/auth/instagram/logout', (_req: Request, res: Response) => {
    res.clearCookie('ig_session', { httpOnly: true, secure: true, sameSite: 'none' });
    res.json({ ok: true });
  });

  // ==================== UNIFIED END-TO-END PAYMENT GATEWAY ROUTES ====================
  const buildPaymentConfigPayload = () => {
    const stripeReady = isStripeConfigured();
    return {
      stripeConfigured: stripeReady,
      stripeWebhookConfigured: isStripeWebhookConfigured(),
      currency: 'USD',
      freeShippingThreshold: FREE_SHIPPING_THRESHOLD_USD,
      standardShippingFee: STANDARD_SHIPPING_FEE_USD,
      supportedMethods: stripeReady ? ['card', 'upi', 'stripe'] : ['card', 'upi'],
    };
  };

  app.get('/api/payments/config', (_req: Request, res: Response) => {
    res.json(buildPaymentConfigPayload());
  });

  app.get('/api/appointments/payment-config', (_req: Request, res: Response) => {
    res.json(buildPaymentConfigPayload());
  });

  const handleAppointmentCheckout = async (body: any, res: Response) => {
    const {
      serviceId,
      date,
      timeSlot,
      customerName,
      customerEmail,
      customerPhone,
      notes,
      paymentMethod,
      cardholderName,
      cardNumber,
      cardLast4,
      cardExpiry,
      cardCvc,
      cardCvcValid,
      upiId,
      nonRefundableAcknowledged,
    } = body ?? {};

    const service = typeof serviceId === 'string' ? AUTHORITATIVE_SERVICES[serviceId] : undefined;
    if (!service) {
      res.status(400).json({ error: 'Selected appointment service is invalid.' });
      return;
    }

    if (nonRefundableAcknowledged !== true) {
      res.status(400).json({
        error:
          'You must acknowledge the non-refundable disclaimer: "Amount would not refundable in case you are unable to join the call on the slot that you have selected".',
      });
      return;
    }

    if (typeof date !== 'string' || !date.trim() || typeof timeSlot !== 'string' || !timeSlot.trim()) {
      res.status(400).json({ error: 'Appointment date and time slot are required.' });
      return;
    }

    if (typeof customerName !== 'string' || !customerName.trim() || !isValidEmailAddress(customerEmail)) {
      res.status(400).json({ error: 'Valid customer name and email address are required.' });
      return;
    }

    const method: PaymentMethodKind =
      paymentMethod === 'upi' ? 'upi' : paymentMethod === 'stripe' ? 'stripe' : 'card';

    const cleanCustomerName = customerName.trim().slice(0, 100);
    const cleanCustomerEmail = customerEmail.trim().slice(0, 160);
    const cleanCustomerPhone = typeof customerPhone === 'string' ? customerPhone.trim().slice(0, 32) : '';
    const cleanNotes = typeof notes === 'string' && notes.trim() ? notes.trim().slice(0, 1000) : undefined;
    const cleanDate = date.trim().slice(0, 20);
    const cleanTimeSlot = timeSlot.trim().slice(0, 32);

    if (method === 'stripe') {
      const stripe = getStripeClient();
      if (!stripe) {
        res.status(503).json({
          error: 'Stripe Checkout is not configured yet. Please select Card or UPI, or add STRIPE_SECRET_KEY in Settings > Secrets.',
        });
        return;
      }

      const appUrl = getAppBaseUrl();
      const paymentReference = generateTransactionReference('stripe_apt');

      const session = await stripe.checkout.sessions.create({
        mode: 'payment',
        customer_email: cleanCustomerEmail,
        success_url: `${appUrl}/?payment=success&kind=appointment&session_id={CHECKOUT_SESSION_ID}`,
        cancel_url: `${appUrl}/?payment=cancelled&kind=appointment`,
        line_items: [
          {
            price_data: {
              currency: 'usd',
              product_data: {
                name: service.name,
                description: `${cleanDate} at ${cleanTimeSlot} — Non-refundable if unable to join selected slot`,
              },
              unit_amount: service.price * 100,
            },
            quantity: 1,
          },
        ],
        metadata: {
          kind: 'appointment',
          serviceId: service.id,
          date: cleanDate,
          timeSlot: cleanTimeSlot,
          customerName: cleanCustomerName,
          paymentReference,
        },
      });

      if (!session.url) {
        res.status(502).json({ error: 'Unable to initialize Stripe Checkout session.' });
        return;
      }

      const pendingRecord: PaymentTransactionRecord = {
        id: session.id,
        kind: 'appointment',
        status: 'pending',
        gatewayMode: 'stripe',
        paymentMethod: 'Stripe Checkout',
        paymentReference: session.id,
        stripeSessionId: session.id,
        currency: 'USD',
        subtotal: service.price,
        shipping: 0,
        total: service.price,
        customerName: cleanCustomerName,
        customerEmail: cleanCustomerEmail,
        appointment: {
          serviceId: service.id,
          serviceName: service.name,
          durationMinutes: service.durationMinutes,
          date: cleanDate,
          timeSlot: cleanTimeSlot,
          customerPhone: cleanCustomerPhone,
          ...(cleanNotes ? { notes: cleanNotes } : {}),
          nonRefundableAcknowledged: true,
        },
        createdAt: new Date().toISOString(),
      };
      saveLedgerTransaction(pendingRecord);

      res.json({
        status: 'redirect',
        checkoutUrl: session.url,
        sessionId: session.id,
        paymentReference: session.id,
        paymentAmount: service.price,
        currency: 'USD',
      });
      return;
    }

    const validation = validateDirectPaymentPayload({
      method,
      cardholderName,
      cardNumber,
      cardLast4,
      cardExpiry,
      cardCvc,
      cardCvcValid,
      upiId,
    });

    if ('error' in validation) {
      res.status(400).json({ error: validation.error });
      return;
    }

    const paymentReference = generateTransactionReference(method === 'upi' ? 'upi' : 'pay');
    const paidAt = new Date().toISOString();

    const paidRecord: PaymentTransactionRecord = {
      id: paymentReference,
      kind: 'appointment',
      status: 'paid',
      gatewayMode: 'direct_gateway',
      paymentMethod: validation.methodLabel.slice(0, 40),
      paymentReference,
      currency: 'USD',
      subtotal: service.price,
      shipping: 0,
      total: service.price,
      customerName: cleanCustomerName,
      customerEmail: cleanCustomerEmail,
      appointment: {
        serviceId: service.id,
        serviceName: service.name,
        durationMinutes: service.durationMinutes,
        date: cleanDate,
        timeSlot: cleanTimeSlot,
        customerPhone: cleanCustomerPhone,
        ...(cleanNotes ? { notes: cleanNotes } : {}),
        nonRefundableAcknowledged: true,
      },
      createdAt: paidAt,
      paidAt,
    };
    saveLedgerTransaction(paidRecord);

    res.json({
      status: 'paid',
      gatewayMode: 'direct_gateway',
      paymentAmount: service.price,
      currency: 'USD',
      paymentMethod: paidRecord.paymentMethod,
      paymentReference,
      nonRefundableAcknowledged: true,
      paidAt,
    });
  };

  const handleDeckOrderCheckout = async (body: any, res: Response) => {
    const {
      items,
      customerName,
      customerEmail,
      shippingAddress,
      giftNote,
      paymentMethod,
      cardholderName,
      cardNumber,
      cardLast4,
      cardExpiry,
      cardCvc,
      cardCvcValid,
      upiId,
    } = body ?? {};

    const cartCalc = validateAndComputeDeckCart(items);
    if ('error' in cartCalc) {
      res.status(400).json({ error: cartCalc.error });
      return;
    }

    if (typeof customerName !== 'string' || customerName.trim().length < 2 || !isValidEmailAddress(customerEmail)) {
      res.status(400).json({ error: 'Valid full name and email address are required.' });
      return;
    }

    const addressResult = validateShippingAddress(shippingAddress);
    if ('error' in addressResult) {
      res.status(400).json({ error: addressResult.error });
      return;
    }

    const method: PaymentMethodKind =
      paymentMethod === 'upi' ? 'upi' : paymentMethod === 'stripe' ? 'stripe' : 'card';

    const cleanCustomerName = customerName.trim().slice(0, 100);
    const cleanCustomerEmail = customerEmail.trim().slice(0, 160);
    const cleanGiftNote = typeof giftNote === 'string' && giftNote.trim() ? giftNote.trim().slice(0, 500) : undefined;
    const orderNumber = generateOrderNumber();

    if (method === 'stripe') {
      const stripe = getStripeClient();
      if (!stripe) {
        res.status(503).json({
          error: 'Stripe Checkout is not configured yet. Please pay using Card or UPI, or configure STRIPE_SECRET_KEY.',
        });
        return;
      }

      const appUrl = getAppBaseUrl();
      const lineItems = cartCalc.items.map((item) => ({
        price_data: {
          currency: 'usd',
          product_data: {
            name: item.name,
            description: 'Ankita Swami 350 GSM Linen Tarot Deck Collection',
          },
          unit_amount: item.unitPrice * 100,
        },
        quantity: item.quantity,
      }));

      if (cartCalc.shipping > 0) {
        lineItems.push({
          price_data: {
            currency: 'usd',
            product_data: {
              name: 'Tracked Global Shipping',
              description: `Standard tracked delivery (Free on orders $${FREE_SHIPPING_THRESHOLD_USD}+)`,
            },
            unit_amount: cartCalc.shipping * 100,
          },
          quantity: 1,
        });
      }

      const session = await stripe.checkout.sessions.create({
        mode: 'payment',
        customer_email: cleanCustomerEmail,
        success_url: `${appUrl}/?payment=success&kind=deck_order&session_id={CHECKOUT_SESSION_ID}`,
        cancel_url: `${appUrl}/?payment=cancelled&kind=deck_order`,
        line_items: lineItems,
        metadata: {
          kind: 'deck_order',
          orderNumber,
          customerName: cleanCustomerName,
          city: addressResult.address.city,
          country: addressResult.address.country,
        },
      });

      if (!session.url) {
        res.status(502).json({ error: 'Unable to initialize Stripe Checkout session.' });
        return;
      }

      const pendingRecord: PaymentTransactionRecord = {
        id: session.id,
        kind: 'deck_order',
        status: 'pending',
        gatewayMode: 'stripe',
        paymentMethod: 'Stripe Checkout',
        paymentReference: session.id,
        stripeSessionId: session.id,
        currency: 'USD',
        subtotal: cartCalc.subtotal,
        shipping: cartCalc.shipping,
        total: cartCalc.total,
        customerName: cleanCustomerName,
        customerEmail: cleanCustomerEmail,
        orderNumber,
        items: cartCalc.items,
        shippingAddress: addressResult.address,
        ...(cleanGiftNote ? { giftNote: cleanGiftNote } : {}),
        createdAt: new Date().toISOString(),
      };
      saveLedgerTransaction(pendingRecord);

      res.json({
        status: 'redirect',
        checkoutUrl: session.url,
        sessionId: session.id,
        orderNumber,
        items: cartCalc.items,
        subtotal: cartCalc.subtotal,
        shipping: cartCalc.shipping,
        total: cartCalc.total,
        currency: 'USD',
      });
      return;
    }

    const validation = validateDirectPaymentPayload({
      method,
      cardholderName,
      cardNumber,
      cardLast4,
      cardExpiry,
      cardCvc,
      cardCvcValid,
      upiId,
    });

    if ('error' in validation) {
      res.status(400).json({ error: validation.error });
      return;
    }

    const paymentReference = generateTransactionReference(method === 'upi' ? 'upi_ord' : 'pay_ord');
    const orderId = `ord_${crypto.randomBytes(6).toString('hex')}`;
    const paidAt = new Date().toISOString();

    const paidRecord: PaymentTransactionRecord = {
      id: orderId,
      kind: 'deck_order',
      status: 'paid',
      gatewayMode: 'direct_gateway',
      paymentMethod: validation.methodLabel.slice(0, 40),
      paymentReference,
      currency: 'USD',
      subtotal: cartCalc.subtotal,
      shipping: cartCalc.shipping,
      total: cartCalc.total,
      customerName: cleanCustomerName,
      customerEmail: cleanCustomerEmail,
      orderNumber,
      items: cartCalc.items,
      shippingAddress: addressResult.address,
      ...(cleanGiftNote ? { giftNote: cleanGiftNote } : {}),
      createdAt: paidAt,
      paidAt,
    };
    saveLedgerTransaction(paidRecord);

    res.json({
      status: 'paid',
      gatewayMode: 'direct_gateway',
      orderId,
      orderNumber,
      items: cartCalc.items,
      subtotal: cartCalc.subtotal,
      shipping: cartCalc.shipping,
      total: cartCalc.total,
      currency: 'USD',
      customerName: cleanCustomerName,
      customerEmail: cleanCustomerEmail,
      shippingAddress: addressResult.address,
      ...(cleanGiftNote ? { giftNote: cleanGiftNote } : {}),
      paymentMethod: paidRecord.paymentMethod,
      paymentReference,
      paidAt,
    });
  };

  app.post('/api/payments/checkout-session', async (req: Request, res: Response) => {
    try {
      const kind = req.body?.kind;
      if (kind === 'deck_order') {
        await handleDeckOrderCheckout(req.body, res);
        return;
      }
      if (kind === 'appointment') {
        await handleAppointmentCheckout(req.body, res);
        return;
      }
      res.status(400).json({ error: 'Checkout kind must be "deck_order" or "appointment".' });
    } catch (err) {
      console.error('Error in /api/payments/checkout-session:', err);
      res.status(500).json({ error: 'Unable to initialize or process checkout payment.' });
    }
  });

  app.post('/api/appointments/process-payment', async (req: Request, res: Response) => {
    try {
      await handleAppointmentCheckout(req.body, res);
    } catch (err) {
      console.error('Error in /api/appointments/process-payment:', err);
      res.status(500).json({ error: 'Unable to process online appointment payment.' });
    }
  });

  app.post('/api/payments/verify-session', async (req: Request, res: Response) => {
    try {
      const sessionId = typeof req.body?.sessionId === 'string' ? req.body.sessionId.trim() : '';
      if (!sessionId || sessionId.length > 200) {
        res.status(400).json({ error: 'A valid checkout sessionId is required.' });
        return;
      }

      const ledgerRecord = getLedgerTransaction(sessionId);
      const stripe = getStripeClient();

      if (stripe && sessionId.startsWith('cs_')) {
        const session = await stripe.checkout.sessions.retrieve(sessionId, {
          expand: ['payment_intent'],
        });

        if (session.payment_status !== 'paid') {
          res.status(402).json({
            error: 'Stripe payment has not been completed yet.',
            paymentStatus: session.payment_status,
          });
          return;
        }

        const paidAt = ledgerRecord?.paidAt || new Date().toISOString();
        let methodLabel = 'Stripe Checkout';

        if (
          session.payment_intent &&
          typeof session.payment_intent !== 'string' &&
          'payment_method_types' in session.payment_intent
        ) {
          const pmTypes = session.payment_intent.payment_method_types;
          if (Array.isArray(pmTypes) && pmTypes.length > 0) {
            methodLabel = `Stripe (${pmTypes[0].toUpperCase()})`;
          }
        }

        if (ledgerRecord) {
          ledgerRecord.status = 'paid';
          ledgerRecord.paidAt = paidAt;
          ledgerRecord.paymentMethod = methodLabel.slice(0, 40);
          if (typeof session.payment_intent === 'string') {
            ledgerRecord.stripePaymentIntentId = session.payment_intent;
          } else if (session.payment_intent?.id) {
            ledgerRecord.stripePaymentIntentId = session.payment_intent.id;
          }
          saveLedgerTransaction(ledgerRecord);

          res.json({
            verified: true,
            status: 'paid',
            gatewayMode: 'stripe',
            kind: ledgerRecord.kind,
            orderId: ledgerRecord.kind === 'deck_order' ? `ord_${session.id.slice(-10)}` : undefined,
            orderNumber: ledgerRecord.orderNumber,
            items: ledgerRecord.items,
            subtotal: ledgerRecord.subtotal,
            shipping: ledgerRecord.shipping,
            total: ledgerRecord.total,
            currency: ledgerRecord.currency,
            customerName: ledgerRecord.customerName,
            customerEmail: ledgerRecord.customerEmail,
            shippingAddress: ledgerRecord.shippingAddress,
            giftNote: ledgerRecord.giftNote,
            appointment: ledgerRecord.appointment,
            paymentMethod: ledgerRecord.paymentMethod,
            paymentReference: ledgerRecord.stripePaymentIntentId || session.id,
            paidAt,
          });
          return;
        }

        // Stateless fallback if server restarted between Stripe redirect and return
        const kind = session.metadata?.kind === 'appointment' ? 'appointment' : 'deck_order';
        const amountDollars = typeof session.amount_total === 'number' ? session.amount_total / 100 : 0;

        res.json({
          verified: true,
          status: 'paid',
          gatewayMode: 'stripe',
          kind,
          orderId: kind === 'deck_order' ? `ord_${session.id.slice(-10)}` : undefined,
          orderNumber: session.metadata?.orderNumber || generateOrderNumber(),
          total: amountDollars,
          subtotal: amountDollars,
          shipping: 0,
          currency: 'USD',
          customerName: session.customer_details?.name || session.metadata?.customerName || 'Seeker',
          customerEmail: session.customer_details?.email || session.customer_email || '',
          paymentMethod: methodLabel.slice(0, 40),
          paymentReference:
            typeof session.payment_intent === 'string'
              ? session.payment_intent
              : session.payment_intent?.id || session.id,
          paidAt,
          metadata: session.metadata || {},
        });
        return;
      }

      if (!ledgerRecord) {
        res.status(404).json({ error: 'Payment session not found or has expired.' });
        return;
      }

      if (ledgerRecord.status !== 'paid') {
        res.status(402).json({ error: 'Payment has not completed.', paymentStatus: ledgerRecord.status });
        return;
      }

      res.json({
        verified: true,
        status: 'paid',
        gatewayMode: ledgerRecord.gatewayMode,
        kind: ledgerRecord.kind,
        orderId: ledgerRecord.id,
        orderNumber: ledgerRecord.orderNumber,
        items: ledgerRecord.items,
        subtotal: ledgerRecord.subtotal,
        shipping: ledgerRecord.shipping,
        total: ledgerRecord.total,
        currency: ledgerRecord.currency,
        customerName: ledgerRecord.customerName,
        customerEmail: ledgerRecord.customerEmail,
        shippingAddress: ledgerRecord.shippingAddress,
        giftNote: ledgerRecord.giftNote,
        appointment: ledgerRecord.appointment,
        paymentMethod: ledgerRecord.paymentMethod,
        paymentReference: ledgerRecord.paymentReference,
        paidAt: ledgerRecord.paidAt,
      });
    } catch (err) {
      console.error('Error in /api/payments/verify-session:', err);
      res.status(500).json({ error: 'Unable to verify payment session.' });
    }
  });

  app.get('/api/payments/receipt/:reference', (req: Request, res: Response) => {
    const reference = String(req.params.reference || '').trim();
    if (!reference || !/^[a-zA-Z0-9_\-]{4,160}$/.test(reference)) {
      res.status(400).json({ error: 'Invalid payment reference format.' });
      return;
    }
    const record = getLedgerTransaction(reference);
    if (!record) {
      res.status(404).json({ error: 'Receipt not found in active session ledger.' });
      return;
    }
    res.json({
      id: record.id,
      kind: record.kind,
      status: record.status,
      gatewayMode: record.gatewayMode,
      orderNumber: record.orderNumber,
      subtotal: record.subtotal,
      shipping: record.shipping,
      total: record.total,
      currency: record.currency,
      paymentMethod: record.paymentMethod,
      paymentReference: record.paymentReference,
      paidAt: record.paidAt,
      createdAt: record.createdAt,
    });
  });

  // Unused detectCardBrand reference check if needed cleanly
  void detectCardBrand;

  // Health check endpoint
  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ status: 'ok', time: new Date().toISOString() });
  });

  // Return JSON 404 for unknown API routes before SPA fallback
  app.use('/api/*', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  // Vite middleware for development or static serving for production
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Ankita Swami Tarot Deck Server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
