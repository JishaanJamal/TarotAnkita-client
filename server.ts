import express from 'express';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI, Type } from '@google/genai';

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json());

  // Initialize Gemini client (server-side only)
  const ai = new GoogleGenAI({
    apiKey: process.env.GEMINI_API_KEY,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });

  // API Route for AI Tarot Readings
  app.post('/api/tarot-reading', async (req, res) => {
    try {
      const { spreadType, question, drawnCards } = req.body;

      if (!drawnCards || !Array.isArray(drawnCards) || drawnCards.length === 0) {
        res.status(400).json({ error: 'drawnCards array is required.' });
        return;
      }

      const cardsSummary = drawnCards
        .map(
          (c: any, index: number) =>
            `Position ${index + 1} (${c.positionTitle}): ${c.cardName} (${c.isReversed ? 'Reversed' : 'Upright'})`
        )
        .join('\n');

      const userIntent = question ? `User's Question/Intention: "${question}"` : `General Spiritual & Guidance Reading`;

      const prompt = `
Spread Type: ${spreadType}
${userIntent}

Drawn Cards in Spread:
${cardsSummary}

Please provide a deeply intuitive, empathetic, and empowering tarot reading as Ankita Swami.
Structure your output in structured JSON matching this schema:
- "reading": A detailed 3-paragraph reading connecting the drawn cards in sequence, highlighting how they interact, offer clarity, and illuminate spiritual next steps.
- "keyThemes": An array of 3-4 bullet-point keywords/themes summarized from this spread.
- "ankitaBlessing": A short, comforting, 2-sentence closing blessing/mantra directly from Ankita Swami to the seeker.
`;

      const response = await ai.models.generateContent({
        model: 'gemini-3.6-flash',
        contents: prompt,
        config: {
          systemInstruction:
            "You are Ankita Swami, creator of the 78-card Ankita Swami Tarot Deck. You speak with warm, grounded, intuitive, and spiritually uplifting wisdom. Avoid fatalism or fear-mongering; focus on empowerment, self-awareness, personal agency, and practical guidance.",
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
      const jsonResult = JSON.parse(responseText);

      res.json(jsonResult);
    } catch (err: any) {
      console.error('Error in /api/tarot-reading:', err);
      res.status(500).json({
        error: 'Unable to process spiritual reading at this moment.',
        details: err.message,
      });
    }
  });

  // API Route for Live Google Web Search on a Tarot Card
  app.post('/api/card-web-search', async (req, res) => {
    try {
      const { cardName, uprightOrReversed, userQuestion } = req.body;

      if (!cardName) {
        res.status(400).json({ error: 'cardName is required.' });
        return;
      }

      const prompt = `Search the web thoroughly for comprehensive, accurate, and up-to-date information about the Tarot Card "${cardName}" (${uprightOrReversed || 'Upright'}).
User's query/focus: ${userQuestion || 'Provide full esoteric, historical, psychological, and modern web research analysis.'}

Perform live Google web searches to gather accurate facts. Include:
1. Deep Symbolic & Historical Origins from major tarot traditions (Rider-Waite-Smith, Thoth, Marseille).
2. Astrological, Elemental, and Kabbalistic/Numerological Correspondences.
3. Upright & Reversed Practical Guidance across Love, Career, and Personal Growth.
4. Recent articles or esoteric insights regarding this card's archetypal energy.`;

      const response = await ai.models.generateContent({
        model: 'gemini-3.6-flash',
        contents: prompt,
        config: {
          systemInstruction:
            'You are an expert esoteric researcher and Tarot historian for Ankita Swami Tarot. You conduct live Google searches to return verified, accurate, and rich web insights.',
          tools: [{ googleSearch: {} }],
        },
      });

      const text = response.text || '';
      
      // Extract search citations from groundingMetadata if available
      const chunks = (response as any).candidates?.[0]?.groundingMetadata?.groundingChunks || [];
      const webSources = chunks
        .filter((c: any) => c.web?.uri && c.web?.title)
        .map((c: any) => ({
          title: c.web.title,
          url: c.web.uri,
        }))
        // Deduplicate
        .filter((item: any, index: number, self: any[]) => index === self.findIndex((t) => t.url === item.url));

      res.json({
        analysis: text,
        webSources: webSources.slice(0, 5),
      });
    } catch (err: any) {
      console.error('Error in /api/card-web-search:', err);
      res.status(500).json({
        error: 'Unable to perform web search analysis at this moment.',
        details: err.message,
      });
    }
  });

  // API Route for Live Google Search AI Chat Oracle
  app.post('/api/grounded-chat', async (req, res) => {
    try {
      const { query } = req.body;

      if (!query) {
        res.status(400).json({ error: 'Query is required.' });
        return;
      }

      const prompt = `The user asks: "${query}"

Please search Google live to retrieve accurate, up-to-date, and well-researched information about Tarot, Astrology, Mysticism, card meanings, or spiritual history.
Give a clear, elegant, accurate answer, citing key information gathered from web sources.`;

      const response = await ai.models.generateContent({
        model: 'gemini-3.6-flash',
        contents: prompt,
        config: {
          systemInstruction:
            'You are Ankita Swami\'s AI Tarot & Esoteric Oracle. You have direct access to Google Search to provide verified, accurate answers to any user questions about Tarot, card history, symbols, spread techniques, and spiritual lore.',
          tools: [{ googleSearch: {} }],
        },
      });

      const text = response.text || '';

      const chunks = (response as any).candidates?.[0]?.groundingMetadata?.groundingChunks || [];
      const webSources = chunks
        .filter((c: any) => c.web?.uri && c.web?.title)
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
      res.status(500).json({
        error: 'Unable to query AI search oracle at this time.',
        details: err.message,
      });
    }
  });

  // Health check endpoint
  app.get('/api/health', (req, res) => {
    res.json({ status: 'ok', time: new Date().toISOString() });
  });

  // Vite middleware for development or static serving for production
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Ankita Swami Tarot Deck Server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
