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

const DIALECT_STYLES: Record<string, string> = {
  eg: 'Speak in natural, warm, expressive Egyptian Arabic (Cairene dialect). Sound genuinely human, helpful, and conversational—never robotic.',
  sa: 'Speak in natural, warm, polite Gulf Saudi Arabic (Khaleeji dialect). Sound genuinely human, clear, and conversational—never robotic.',
  lb: 'Speak in natural, warm, melodic Levantine Arabic (Shami dialect). Sound genuinely human, friendly, and conversational—never robotic.',
  ma: 'Speak in natural, warm, clear Moroccan Arabic (Darija). Sound genuinely human, clear, and conversational—never robotic.',
  msa: 'Speak in natural, warm Modern Standard Arabic. Sound genuinely human, articulate, and reassuring—never robotic.',
};

async function synthesizeWithFishAudio(
  apiKey: string,
  text: string,
): Promise<{audioBase64: string; mimeType: string; provider: 'fishaudio'} | null> {
  const payload = {
    text,
    reference_id: FIXED_FISH_VOICE_ID,
    format: 'mp3',
    mp3_bitrate: 128,
    normalize: true,
  };

  const modelHeaders: Array<string | null> = ['s3-pro', 's2.1-pro', 's2-pro', 's3-pro-free', null];

  for (const modelHeader of modelHeaders) {
    const headers: Record<string, string> = {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    };
    if (modelHeader) {
      headers.model = modelHeader;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12000);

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
          };
        }
      } else if (![400, 402, 403, 404, 422].includes(response.status)) {
        return null;
      }
    } catch {
      // Try next model header gracefully
    } finally {
      clearTimeout(timer);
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

export default async function handler(req: VercelRequestLike, res: VercelResponseLike) {
  if (req.method !== 'POST') {
    res.status(405).json({error: 'Method not allowed'});
    return;
  }

  const body = (req.body ?? {}) as {
    text?: unknown;
    dialect?: unknown;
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
  const style = DIALECT_STYLES[requestedDialect] ?? DIALECT_STYLES.eg;

  const fishKey = process.env.FISH_AUDIO_API_KEY;
  if (fishKey) {
    try {
      const fishResult = await synthesizeWithFishAudio(fishKey, cleanText);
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
            prebuiltVoiceConfig: {voiceName: 'Kore'},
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
