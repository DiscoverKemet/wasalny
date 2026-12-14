import {GoogleGenAI} from '@google/genai';

interface VercelRequestLike {
  method?: string;
  body?: unknown;
}

interface VercelResponseLike {
  status(code: number): VercelResponseLike;
  json(data: unknown): void;
}

const FIXED_FISH_VOICE_ID = 'ac679f7d875a465c9343c92e3b77ea7b';
const VALID_GEMINI_VOICES = new Set(['Zephyr', 'Kore', 'Charon', 'Puck', 'Fenrir']);

const DIALECT_STYLES: Record<string, string> = {
  eg: 'Speak in natural, warm, expressive Egyptian Arabic (Cairene dialect). Sound genuinely human, helpful, and conversational—never robotic.',
  sa: 'Speak in natural, warm, polite Gulf Saudi Arabic (Khaleeji dialect). Sound genuinely human, clear, and conversational—never robotic.',
  lb: 'Speak in natural, warm, melodic Levantine Arabic (Shami dialect). Sound genuinely human, friendly, and conversational—never robotic.',
  ma: 'Speak in natural, warm, clear Moroccan Arabic (Darija). Sound genuinely human, clear, and conversational—never robotic.',
  msa: 'Speak in natural, warm Modern Standard Arabic. Sound genuinely human, articulate, and reassuring—never robotic.',
};

const FISH_MODEL_CANDIDATES: Array<string | null> = [
  's3-pro-free',
  's3-pro',
  's2.1-pro',
  's2-pro',
  's1',
  null,
];
let cachedFishModel: string | null | undefined = undefined;

async function callFishAudioModel(
  apiKey: string,
  text: string,
  modelHeader: string | null,
  timeoutMs: number,
): Promise<{audioBase64: string; mimeType: string; provider: 'fishaudio'; model: string} | null> {
  const payload = {
    text,
    reference_id: FIXED_FISH_VOICE_ID,
    format: 'mp3',
    mp3_bitrate: 128,
    normalize: true,
    latency: 'balanced',
  };

  const headers: Record<string, string> = {
    Authorization: `Bearer ${apiKey}`,
    'Content-Type': 'application/json',
  };
  if (modelHeader) {
    headers.model = modelHeader;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch('https://api.fish.audio/v1/tts', {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
      signal: controller.signal,
    });

    if (response.ok) {
      const arrayBuffer = await response.arrayBuffer();
      if (arrayBuffer && arrayBuffer.byteLength > 0) {
        return {
          audioBase64: Buffer.from(arrayBuffer).toString('base64'),
          mimeType: 'audio/mpeg',
          provider: 'fishaudio',
          model: modelHeader ?? 'default',
        };
      }
      return null;
    }

    if (![400, 402, 403, 404, 422].includes(response.status)) {
      throw new Error(`FISH_FATAL_${response.status}`);
    }
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function synthesizeWithFishAudio(
  apiKey: string,
  text: string,
): Promise<{audioBase64: string; mimeType: string; provider: 'fishaudio'; model: string} | null> {
  if (cachedFishModel !== undefined) {
    try {
      const hit = await callFishAudioModel(apiKey, text, cachedFishModel, 12000);
      if (hit) return hit;
    } catch (err) {
      if (err instanceof Error && err.message.startsWith('FISH_FATAL_')) {
        return null;
      }
    }
    cachedFishModel = undefined;
  }

  for (const modelHeader of FISH_MODEL_CANDIDATES) {
    try {
      const result = await callFishAudioModel(apiKey, text, modelHeader, 7000);
      if (result) {
        cachedFishModel = modelHeader;
        return result;
      }
    } catch (err) {
      if (err instanceof Error && err.message.startsWith('FISH_FATAL_')) {
        return null;
      }
    }
  }

  return null;
}

const apiKey = process.env.GEMINI_API_KEY;
const ttsAi = apiKey
  ? new GoogleGenAI({
      apiKey,
      apiVersion: 'v1beta',
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    })
  : null;

async function synthesizeWithOpenAiTts(
  apiKey: string,
  text: string,
  voiceName: string,
  instructions: string,
): Promise<{audioBase64: string; mimeType: string; provider: 'openai'; model: string} | null> {
  const voiceMap: Record<string, string> = {
    Zephyr: 'coral',
    Kore: 'nova',
    Charon: 'onyx',
    Puck: 'echo',
    Fenrir: 'ash',
  };
  const openAiVoice = voiceMap[voiceName] ?? 'coral';
  const models = ['gpt-4o-mini-tts', 'tts-1'] as const;

  for (const model of models) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 14000);
    try {
      const payload: Record<string, unknown> = {
        model,
        input: text,
        voice: openAiVoice,
        response_format: 'mp3',
      };
      if (model === 'gpt-4o-mini-tts') {
        payload.instructions = instructions;
      }
      const res = await fetch('https://api.openai.com/v1/audio/speech', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });
      if (!res.ok) continue;
      const buf = await res.arrayBuffer();
      if (buf && buf.byteLength > 0) {
        return {
          audioBase64: Buffer.from(buf).toString('base64'),
          mimeType: 'audio/mpeg',
          provider: 'openai',
          model,
        };
      }
    } catch {
      // try fallback
    } finally {
      clearTimeout(timer);
    }
  }
  return null;
}

export default async function handler(req: VercelRequestLike, res: VercelResponseLike) {
  if (req.method !== 'POST') {
    res.status(405).json({error: 'Method not allowed'});
    return;
  }

  const body = (req.body ?? {}) as {
    text?: unknown;
    dialect?: unknown;
    voiceName?: unknown;
    preferGemini?: unknown;
  };

  const rawText = typeof body.text === 'string' ? body.text : '';
  const cleanText = rawText
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/[«»*#_~|`]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 1200);
  if (!cleanText) {
    res.status(400).json({error: 'Missing text for speech synthesis.'});
    return;
  }

  const requestedDialect = typeof body.dialect === 'string' ? body.dialect : 'eg';
  const baseStyle = DIALECT_STYLES[requestedDialect] ?? DIALECT_STYLES.eg;
  const style = `${baseStyle} Pronounce Arabic words fluently and naturally with accurate vowels, and pronounce any foreign words or numbers cleanly.`;
  const requestedVoice =
    typeof body.voiceName === 'string' && VALID_GEMINI_VOICES.has(body.voiceName)
      ? body.voiceName
      : 'Zephyr';

  const fishKey = process.env.FISH_AUDIO_API_KEY;
  const openAiKey = process.env.OPENAI_API_KEY;
  const preferGemini = body.preferGemini === true;

  if (fishKey && !preferGemini) {
    try {
      const fishResult = await synthesizeWithFishAudio(fishKey, cleanText);
      if (fishResult) {
        res.status(200).json(fishResult);
        return;
      }
    } catch {
      // Fallback to OpenAI / Gemini TTS
    }
  }

  if (openAiKey && !preferGemini) {
    const openAiTts = await synthesizeWithOpenAiTts(openAiKey, cleanText, requestedVoice, style);
    if (openAiTts) {
      res.status(200).json(openAiTts);
      return;
    }
  }

  let lastError = 'Neural TTS is not configured on the server yet.';
  if (ttsAi) {
    const geminiModels = ['gemini-3.8-flash-tts', 'gemini-3.8-flash-lite-tts'] as const;

    for (const model of geminiModels) {
      try {
        const response = await ttsAi.models.generateContent({
          model,
          contents: [
            {
              role: 'user',
              parts: [
                {
                  text: cleanText,
                  speechMetadata: {
                    style,
                  },
                },
              ],
            },
          ],
          config: {
            responseModalities: ['AUDIO'],
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: {voiceName: requestedVoice},
              },
            },
          },
        });

        const part = response.candidates?.[0]?.content?.parts?.[0];
        const base64Audio = part?.inlineData?.data;
        const mimeType = part?.inlineData?.mimeType ?? 'audio/wav';

        if (base64Audio) {
          res.status(200).json({audioBase64: base64Audio, mimeType, provider: 'gemini', model});
          return;
        }
      } catch (err) {
        lastError = err instanceof Error ? err.message : lastError;
      }
    }
  }

  if (openAiKey && preferGemini) {
    const openAiTts = await synthesizeWithOpenAiTts(openAiKey, cleanText, requestedVoice, style);
    if (openAiTts) {
      res.status(200).json(openAiTts);
      return;
    }
  }

  if (fishKey && preferGemini) {
    try {
      const fishResult = await synthesizeWithFishAudio(fishKey, cleanText);
      if (fishResult) {
        res.status(200).json(fishResult);
        return;
      }
    } catch {
      // ignore
    }
  }

  res.status(ttsAi || openAiKey ? 502 : 503).json({error: lastError});
}
