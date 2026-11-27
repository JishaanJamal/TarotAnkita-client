import 'dotenv/config';
import express, { Request, Response, NextFunction } from 'express';
import fs from 'fs';
import path from 'path';
import { GoogleGenAI, Type } from '@google/genai';
import { PRIVILEGED_CARD_LORE, READING_PATTERNS } from './server/privilegedCatalog';

const GEMINI_MODEL = 'gemini-4-hydrogen';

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

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;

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
          error: 'GEMINI_API_KEY is not configured on the server.',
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

      const response = await ai.models.generateContent({
        model: GEMINI_MODEL,
        contents: prompt,
        config: {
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
      const status = typeof err?.status === 'number' && err.status >= 400 && err.status < 600 ? err.status : 500;
      res.status(status).json({
        error: 'Unable to process spiritual reading at this moment.',
      });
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

      const response = await ai.models.generateContent({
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
      const status = typeof err?.status === 'number' && err.status >= 400 && err.status < 600 ? err.status : 500;
      res.status(status).json({
        error: 'Unable to perform web search analysis at this moment.',
      });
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

      const response = await ai.models.generateContent({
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
      const status = typeof err?.status === 'number' && err.status >= 400 && err.status < 600 ? err.status : 500;
      res.status(status).json({
        error: 'Unable to query AI search oracle at this time.',
      });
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

      const response = await ai.models.generateContent({
        model: GEMINI_MODEL,
        contents: prompt,
        config: {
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
      const status = typeof err?.status === 'number' && err.status >= 400 && err.status < 600 ? err.status : 500;
      res.status(status).json({
        error: 'Unable to analyze your reading history insights at this moment.',
      });
    }
  });

  // Privileged Owner & Admin Vault Catalog (Restricted solely to Ankita Swami & Jamal Ahmed)
  app.get('/api/staff/vault-catalog', async (req: Request, res: Response) => {
    try {
      const authHeader = req.headers.authorization || '';
      const idToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
      if (!idToken || idToken.length > 8192) {
        res.status(401).json({ error: 'Authentication token required.' });
        return;
      }

      const configPath = path.join(process.cwd(), 'firebase-applet-config.json');
      if (!fs.existsSync(configPath)) {
        res.status(503).json({ error: 'Firebase configuration is missing on server.' });
        return;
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
        res.status(401).json({ error: 'Invalid or expired authentication token.' });
        return;
      }

      const lookupData = (await lookupRes.json()) as {
        users?: Array<{ localId?: string; email?: string; emailVerified?: boolean }>;
      };
      const fbUser = lookupData.users?.[0];
      const uid = fbUser?.localId || '';
      const email = (fbUser?.email || '').toLowerCase();
      const emailVerified = Boolean(fbUser?.emailVerified);

      if (!uid || !email || !emailVerified) {
        res.status(403).json({ error: 'Verified email authentication is required.' });
        return;
      }

      let isAuthorizedStaff = email === 'jamal.ahmed2@gmail.com';

      if (!isAuthorizedStaff) {
        const dbId = encodeURIComponent(fbConfig.firestoreDatabaseId || '(default)');
        const projectId = encodeURIComponent(fbConfig.projectId);
        const roleDocRes = await fetch(
          `https://firestore.googleapis.com/v1/projects/${projectId}/databases/${dbId}/documents/staff_roles/${encodeURIComponent(uid)}`,
          {
            headers: { Authorization: `Bearer ${idToken}` },
          }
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
            isAuthorizedStaff = true;
          }
        }
      }

      if (!isAuthorizedStaff) {
        res.status(403).json({
          error:
            'Restricted: Complete card lore, reading patterns, and card resemblance records are visible exclusively to Website Owner Ankita Swami and Admin Jamal Ahmed.',
        });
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
