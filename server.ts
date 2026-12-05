import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 3000;
const ALLOWED_IMAGE_MIME = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/gif']);

const ai = process.env.GEMINI_API_KEY
  ? new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    })
  : null;

const app = express();
app.use(express.json({ limit: '8mb' }));

app.post('/api/music/compose', async (req, res) => {
  if (!ai || !process.env.GEMINI_API_KEY) {
    res.status(503).json({
      error: 'GEMINI_API_KEY is not configured. Please add your Gemini API key in Settings > Secrets.',
    });
    return;
  }

  const body = req.body as {
    prompt?: unknown;
    imageBase64?: unknown;
    imageMimeType?: unknown;
    style?: unknown;
    durationSeconds?: unknown;
  };

  const promptText = typeof body.prompt === 'string' ? body.prompt.trim().slice(0, 500) : '';
  const imageBase64 = typeof body.imageBase64 === 'string' ? body.imageBase64.trim() : '';
  const imageMimeType =
    typeof body.imageMimeType === 'string' && ALLOWED_IMAGE_MIME.has(body.imageMimeType)
      ? body.imageMimeType
      : 'image/jpeg';
  const style = typeof body.style === 'string' ? body.style.slice(0, 40) : 'soundtrack';
  const durationSeconds =
    typeof body.durationSeconds === 'number'
      ? Math.min(32, Math.max(8, Math.round(body.durationSeconds)))
      : 16;

  if (!promptText && !imageBase64) {
    res.status(400).json({ error: 'Please provide a text prompt or upload an image.' });
    return;
  }

  if (imageBase64.length > 6_000_000) {
    res.status(400).json({ error: 'Uploaded image is too large (max ~4MB).' });
    return;
  }

  const parts: Array<{ text: string } | { inlineData: { data: string; mimeType: string } }> = [];
  if (imageBase64) {
    parts.push({
      inlineData: {
        data: imageBase64,
        mimeType: imageMimeType,
      },
    });
  }

  const instruction = [
    `Compose an original ${style} musical arrangement (${durationSeconds}s loop) inspired by:`,
    promptText || 'The attached image mood, lighting, and atmosphere.',
    'Return a cohesive, musical, rhythmic composition with rich harmonic progression, expressive melody notes across 32 sixteenth-note steps (steps 0..31, looping cleanly), and a driving 16-step percussion pattern.',
  ].join('\n');

  parts.push({ text: instruction });

  try {
    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: { parts },
      config: {
        systemInstruction:
          'You are an award-winning film and video game composer. Design evocative, well-proportioned procedural synthesizer arrangements (inspired by desert sci-fi epics, electronic ambient, or triumphant jingles depending on prompt/image). Ensure bpm is between 68 and 156, rootMidi between 38 and 57, scaleIntervals is a valid 5-to-7 note musical scale starting at 0, chords has 4 chords, melody has 12 to 28 musical notes with steps 0..31, and drumPattern has exactly 16 entries.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING, description: 'Short evocative track title.' },
            mood: { type: Type.STRING, description: '2-5 word mood summary.' },
            bpm: { type: Type.INTEGER, description: 'Tempo in beats per minute (68-156).' },
            rootMidi: { type: Type.INTEGER, description: 'Root MIDI note (38-57).' },
            synthPreset: {
              type: Type.STRING,
              description: 'One of: dune_brass, desert_oud, ion_pulse, solar_pad, war_drums',
            },
            reverbMix: { type: Type.NUMBER, description: 'Atmosphere tail 0.15 to 0.75.' },
            scaleIntervals: {
              type: Type.ARRAY,
              items: { type: Type.INTEGER },
              description: 'Semitone offsets from 0, e.g. [0,1,4,5,7,8,10].',
            },
            chords: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  bassOffset: { type: Type.INTEGER },
                  intervals: {
                    type: Type.ARRAY,
                    items: { type: Type.INTEGER },
                  },
                },
              },
            },
            melody: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  step: { type: Type.INTEGER },
                  scaleIndex: { type: Type.INTEGER },
                  octaveOffset: { type: Type.INTEGER },
                  durationSteps: { type: Type.INTEGER },
                  velocity: { type: Type.NUMBER },
                },
              },
            },
            drumPattern: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: '16 entries, each one of: kick, snare, hihat, kick_hat, rest',
            },
          },
        },
      },
    });

    const rawText = (response.text ?? '{}').trim();
    const score = JSON.parse(rawText);
    res.json({ score, durationSeconds });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to generate music arrangement.';
    const statusMatch = message.match(/\b(400|401|403|404|429|500|503)\b/);
    const statusCode = statusMatch ? Number(statusMatch[1]) : 500;
    res.status(statusCode >= 400 && statusCode < 600 ? statusCode : 500).json({
      error: message,
    });
  }
});

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('/{*splat}', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
