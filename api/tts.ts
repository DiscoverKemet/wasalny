import {GoogleGenAI} from '@google/genai';

interface VercelRequestLike {
  method?: string;
  body?: unknown;
}

interface VercelResponseLike {
  status(code: number): VercelResponseLike;
  json(data: unknown): void;
}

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

const fishModelCache = new Map<string, string[]>();

async function resolveFishVoiceIds(apiKey: string, dialect: string): Promise<string[]> {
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
      // try next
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
  const referenceId = candidates.length > 0 ? candidates[slot % candidates.length] : undefined;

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

export default async function handler(req: VercelRequestLike, res: VercelResponseLike) {
  if (req.method !== 'POST') {
    res.status(405).json({error: 'Method not allowed'});
    return;
  }

  const body = (req.body ?? {}) as {
    text?: unknown;
    voiceName?: unknown;
    dialect?: unknown;
  };

  const rawText = typeof body.text === 'string' ? body.text : '';
  const cleanText = rawText.replace(/[\u0000-\u001F\u007F]/g, '').trim().slice(0, 600);
  if (!cleanText) {
    res.status(400).json({error: 'Missing text for speech synthesis.'});
    return;
  }

  const requestedVoice = typeof body.voiceName === 'string' ? body.voiceName : 'Kore';
  const voiceName = ALLOWED_VOICES.has(requestedVoice) ? requestedVoice : 'Kore';

  const requestedDialect = typeof body.dialect === 'string' ? body.dialect : 'eg';
  const style = DIALECT_STYLES[requestedDialect] ?? DIALECT_STYLES.eg;

  const fishKey = process.env.FISH_AUDIO_API_KEY;
  if (fishKey) {
    try {
      const fishResult = await synthesizeWithFishAudio(fishKey, cleanText, requestedDialect, voiceName);
      if (fishResult) {
        res.status(200).json(fishResult);
        return;
      }
    } catch {
      // Fallback to Gemini TTS
    }
  }

  if (!ttsAi) {
    res.status(503).json({error: 'Neural TTS is not configured on the server yet.'});
    return;
  }

  try {
    const response = await ttsAi.models.generateContent({
      model: 'gemini-3.8-flash-lite-tts',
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

    res.status(200).json({audioBase64: base64Audio, mimeType, provider: 'gemini'});
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Speech synthesis failed.';
    res.status(502).json({error: message});
  }
}
