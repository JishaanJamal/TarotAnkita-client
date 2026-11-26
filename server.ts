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
