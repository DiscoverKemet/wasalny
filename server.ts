import 'dotenv/config';
import express from 'express';
import {GoogleGenAI, ThinkingLevel} from '@google/genai';
import path from 'path';
import {fileURLToPath} from 'url';
import {createServer as createViteServer} from 'vite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ALLOWED_VOICES = new Set(['Kore', 'Puck', 'Charon', 'Fenrir', 'Zephyr']);

const DIALECT_STYLES: Record<string, string> = {
  eg: 'Speak in natural, warm, expressive Egyptian Arabic (Cairene dialect). Sound genuinely human, helpful, and conversational—never robotic.',
  sa: 'Speak in natural, warm, polite Gulf Saudi Arabic (Khaleeji dialect). Sound genuinely human, clear, and conversational—never robotic.',
  lb: 'Speak in natural, warm, melodic Levantine Arabic (Shami dialect). Sound genuinely human, friendly, and conversational—never robotic.',
  ma: 'Speak in natural, warm, clear Moroccan Arabic (Darija). Sound genuinely human, clear, and conversational—never robotic.',
  msa: 'Speak in natural, warm Modern Standard Arabic. Sound genuinely human, articulate, and reassuring—never robotic.',
};

const FISH_DIALECT_QUERY: Record<string, string[]> = {
  eg: ['مصري', 'egyptian', 'مصرية'],
  sa: ['خليجي', 'سعودي', 'saudi', 'gulf'],
  lb: ['شامي', 'سوري', 'لبناني', 'levantine'],
  ma: ['مغربي', 'دارجة', 'moroccan'],
  msa: ['عربي', 'فصحى', 'arabic'],
};

const VOICE_GENDER_HINT: Record<string, 'female' | 'male'> = {
  Kore: 'female',
  Zephyr: 'female',
  Puck: 'male',
  Charon: 'male',
  Fenrir: 'male',
};

const fishModelCache = new Map<string, string[]>();

async function resolveFishVoiceIds(
  apiKey: string,
  dialect: string,
): Promise<string[]> {
  const envOverride =
    dialect === 'eg'
      ? process.env.FISH_VOICE_EG
      : dialect === 'sa'
        ? process.env.FISH_VOICE_SA
        : dialect === 'lb'
          ? process.env.FISH_VOICE_LB
          : dialect === 'ma'
            ? process.env.FISH_VOICE_MA
            : process.env.FISH_VOICE_MSA;

  if (envOverride && envOverride.trim()) {
    return [envOverride.trim()];
  }

  const cached = fishModelCache.get(dialect);
  if (cached && cached.length > 0) return cached;

  const keywords = FISH_DIALECT_QUERY[dialect] ?? FISH_DIALECT_QUERY.eg;
  const ids: string[] = [];

  for (const kw of keywords) {
    try {
      const url = `https://api.fish.audio/model?page_number=1&page_size=10&language=ar&title=${encodeURIComponent(kw)}`;
      const res = await fetch(url, {
        headers: {Authorization: `Bearer ${apiKey}`},
      });
      if (!res.ok) continue;
      const json = (await res.json()) as {items?: Array<{_id?: string}>};
      for (const item of json.items ?? []) {
        if (item._id && !ids.includes(item._id)) {
          ids.push(item._id);
        }
      }
      if (ids.length >= 5) break;
    } catch {
      // try next query
    }
  }

  if (ids.length === 0) {
    try {
      const res = await fetch('https://api.fish.audio/model?page_number=1&page_size=10&language=ar', {
        headers: {Authorization: `Bearer ${apiKey}`},
      });
      if (res.ok) {
        const json = (await res.json()) as {items?: Array<{_id?: string}>};
        for (const item of json.items ?? []) {
          if (item._id && !ids.includes(item._id)) {
            ids.push(item._id);
          }
        }
      }
    } catch {
      // ignore
    }
  }

  if (ids.length > 0) {
    fishModelCache.set(dialect, ids);
  }
  return ids;
}

async function synthesizeWithFishAudio(
  apiKey: string,
  text: string,
  dialect: string,
  voiceName: string,
): Promise<{audioBase64: string; mimeType: string; provider: 'fishaudio'} | null> {
  const candidates = await resolveFishVoiceIds(apiKey, dialect);
  const voiceOrder = ['Kore', 'Puck', 'Charon', 'Zephyr', 'Fenrir'];
  const slot = Math.max(0, voiceOrder.indexOf(voiceName));
  const referenceId =
    candidates.length > 0
      ? candidates[slot % candidates.length]
      : undefined;

  const payload: Record<string, unknown> = {
    text,
    format: 'mp3',
    mp3_bitrate: 128,
    normalize: true,
    language: 'ar',
  };
  if (referenceId) {
    payload.reference_id = referenceId;
  }

  const response = await fetch('https://api.fish.audio/v1/tts', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
      model: 's3-pro',
    },
    body: JSON.stringify(payload),
  });

  if (!response.ok) return null;
  const arrayBuffer = await response.arrayBuffer();
  if (!arrayBuffer || arrayBuffer.byteLength === 0) return null;

  return {
    audioBase64: Buffer.from(arrayBuffer).toString('base64'),
    mimeType: 'audio/mpeg',
    provider: 'fishaudio',
  };
}

const geminiKey = process.env.GEMINI_API_KEY;
const visionAi = geminiKey
  ? new GoogleGenAI({
      apiKey: geminiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    })
  : null;

const ttsAi = geminiKey
  ? new GoogleGenAI({
      apiKey: geminiKey,
      apiVersion: 'v1beta',
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    })
  : null;

const VISION_DIALECT_INSTRUCTIONS: Record<string, string> = {
  eg: 'تحدث بالعامية المصرية الطبيعية والواضحة جدًا، في جملة أو جملتين قصيرتين مناسبتين للنطق الصوتي لمستخدم كفيف.',
  sa: 'تحدث باللهجة الخليجية السعودية الواضحة والمهذبة، في جملة أو جملتين قصيرتين مناسبتين للنطق الصوتي لمستخدم كفيف.',
  lb: 'تحدث باللهجة الشامية السلسة والودودة، في جملة أو جملتين قصيرتين مناسبتين للنطق الصوتي لمستخدم كفيف.',
  ma: 'تحدث بالدارجة المغربية الواضحة والمباشرة، في جملة أو جملتين قصيرتين مناسبتين للنطق الصوتي لمستخدم كفيف.',
  msa: 'تحدث باللغة العربية الفصحى المبسطة والواضحة، في جملة أو جملتين قصيرتين مناسبتين للنطق الصوتي لمستخدم كفيف.',
};

const VISION_MODE_PROMPTS: Record<string, string> = {
  money:
    'أنت مساعد بصري لمستخدم كفيف. افحص الورقة أو العملات النقدية في الصورة بدقة واذكر الفئة والعملة (مثل جنيه مصري أو ريال أو دولار) وإجمالي المبلغ إن وُجدت أكثر من ورقة. إذا لم تظهر عملة واضحة، اطلب منه بلطف تقريب الورقة أو تحسين الإضاءة. أجب بنص عربي مباشر بدون رموز أو تنسيق.',
  medicine:
    'أنت مساعد بصري لمستخدم كفيف. اقرأ علبة الدواء أو المنتج أمامك بدقة واذكر: الاسم التجاري، المادة الفعالة أو الاستخدام إن ظهر، الجرعة، وتاريخ الانتهاء (Expiry) إن كان واضحًا. إذا كان الكلام غير واضح، اطلب تقريب العلبة أو تدويرها. أجب بنص عربي مباشر بدون رموز أو تنسيق.',
};

async function startServer() {
  const app = express();
  const port = Number(process.env.PORT) || 3000;
  const isProd = process.env.NODE_ENV === 'production';

  app.use(express.json({limit: '4mb'}));

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      fishAudioConfigured: Boolean(process.env.FISH_AUDIO_API_KEY),
      geminiTtsConfigured: Boolean(ttsAi),
      geminiVisionConfigured: Boolean(visionAi),
    });
  });

  app.post('/api/vision', async (req, res) => {
    if (!visionAi) {
      res.status(503).json({error: 'Gemini vision service is not configured yet.'});
      return;
    }

    const body = req.body as {
      imageBase64?: unknown;
      mimeType?: unknown;
      mode?: unknown;
      dialect?: unknown;
    };

    const imageBase64 = typeof body?.imageBase64 === 'string' ? body.imageBase64.trim() : '';
    if (!imageBase64 || imageBase64.length > 4_000_000) {
      res.status(400).json({error: 'Valid camera snapshot is required.'});
      return;
    }

    const mimeType =
      typeof body?.mimeType === 'string' && body.mimeType.startsWith('image/')
        ? body.mimeType
        : 'image/jpeg';
    const mode = body?.mode === 'medicine' ? 'medicine' : 'money';
    const dialect = typeof body?.dialect === 'string' ? body.dialect : 'eg';
    const dialectRule = VISION_DIALECT_INSTRUCTIONS[dialect] ?? VISION_DIALECT_INSTRUCTIONS.eg;
    const taskPrompt = VISION_MODE_PROMPTS[mode];

    try {
      const response = await visionAi.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: {
          parts: [
            {
              inlineData: {
                mimeType,
                data: imageBase64,
              },
            },
            {
              text: taskPrompt,
            },
          ],
        },
        config: {
          systemInstruction: `${dialectRule} لا تستخدم علامات النجمة أو الترقيم المعقد.`,
          thinkingConfig: {
            thinkingLevel: ThinkingLevel.LOW,
          },
        },
      });

      const text = response.text?.replace(/[*#_`]/g, '').trim() ?? '';
      if (!text) {
        res.status(502).json({error: 'No vision response returned.'});
        return;
      }

      res.json({text});
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Vision analysis failed.';
      res.status(502).json({error: message});
    }
  });

  app.post('/api/tts', async (req, res) => {
    const body = req.body as {
      text?: unknown;
      voiceName?: unknown;
      dialect?: unknown;
    };

    const rawText = typeof body?.text === 'string' ? body.text : '';
    const cleanText = rawText.replace(/[\u0000-\u001F\u007F]/g, '').trim().slice(0, 600);
    if (!cleanText) {
      res.status(400).json({error: 'Missing text for speech synthesis.'});
      return;
    }

    const requestedVoice = typeof body?.voiceName === 'string' ? body.voiceName : 'Kore';
    const voiceName = ALLOWED_VOICES.has(requestedVoice) ? requestedVoice : 'Kore';

    const requestedDialect = typeof body?.dialect === 'string' ? body.dialect : 'eg';
    const style = DIALECT_STYLES[requestedDialect] ?? DIALECT_STYLES.eg;

    // 1. Prefer Fish Audio for realistic Arabic dialect voices when configured
    const fishKey = process.env.FISH_AUDIO_API_KEY;
    if (fishKey) {
      try {
        const fishResult = await synthesizeWithFishAudio(
          fishKey,
          cleanText,
          requestedDialect,
          voiceName,
        );
        if (fishResult) {
          res.json(fishResult);
          return;
        }
      } catch {
        // Fall through cleanly to Gemini Neural TTS
      }
    }

    // 2. Fallback to Gemini 3.8 Neural TTS
    if (!ttsAi) {
      res.status(503).json({
        error: 'Neural TTS is not configured on the server yet.',
      });
      return;
    }

    try {
      const genderHint = VOICE_GENDER_HINT[voiceName] ?? 'female';
      const response = await ttsAi.models.generateContent({
        model: 'gemini-3.8-flash-lite-tts',
        contents: [
          {
            role: 'user',
            parts: [
              {
                text: cleanText,
                speechMetadata: {
                  style: `${style} Natural ${genderHint} voice.`,
                },
              },
            ],
          },
        ],
        config: {
          responseModalities: ['AUDIO'],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: {voiceName},
            },
          },
        },
      });

      const part = response.candidates?.[0]?.content?.parts?.[0];
      const base64Audio = part?.inlineData?.data;
      const mimeType = part?.inlineData?.mimeType ?? 'audio/wav';

      if (!base64Audio) {
        res.status(502).json({error: 'No audio returned from speech model.'});
        return;
      }

      res.json({audioBase64: base64Audio, mimeType, provider: 'gemini'});
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Speech synthesis failed.';
      res.status(502).json({error: message});
    }
  });

  if (!isProd) {
    const vite = await createViteServer({
      server: {middlewareMode: true},
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`Waslni server listening on http://0.0.0.0:${port}`);
  });
}

void startServer();
