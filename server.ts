import 'dotenv/config';
import express from 'express';
import {GoogleGenAI, ThinkingLevel, Type} from '@google/genai';
import path from 'path';
import {fileURLToPath} from 'url';
import {createServer as createViteServer} from 'vite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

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

  // Try recommended model first, then fallback models if account tier restricts s3-pro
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
        // Non-model error (e.g. 401 invalid key or 5xx); stop retrying alternate models
        return null;
      }
    } catch {
      // Retry next model or timeout gracefully
    } finally {
      clearTimeout(timer);
    }
  }

  return null;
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
  ocr:
    'أنت قارئ نصوص ذكي فائق الدقة لمستخدم كفيف. اقرأ كل النص الظاهر في الصورة بدقة متناهية مهما كانت لغته (العربية، الإنجليزية، الفرنسية، الألمانية، الإسبانية، الإيطالية، التركية، الصينية، اليابانية، الكورية، أو أي لغة أخرى، وكذلك الأرقام والتواريخ والأسعار والكتابات اليدوية أو اللافتات والشاشات). التزم حرفياً بما هو مكتوب ولا تخمّن أي كلمة غير واضحة. إذا كان النص بلغة أجنبية، اذكر معناه بالعربية بوضوح مع الحفاظ على الأسماء والأرقام كما هي. إذا لم يوجد نص أو كانت الصورة مهزوزة، أخبره بوضوح واطلب تثبيت الكاميرا أو تقريبها. أجب بنص طبيعي جاهز للنطق الصوتي بدون علامات نجمة أو تنسيق.',
  describe:
    'أنت مساعد بصري ذكي فائق الدقة لمستخدم كفيف. صف المشهد أمام الكاميرا بدقة وواقعية تامة: حدد الأشياء والأشخاص واللافتات وأي مخاطر محتملة (مثل درج، عائق، باب، سيارة، كوب، شاشة) مع ذكر الاتجاه (أمامك، على يمينك، على شمالك) والمسافة التقريبية (قريب أو بعيد). اذكر أي نص بارز إن وجد. لا تخمّن أي شيء غير ظاهر في الصورة. اجعل الوصف واضحاً وعملياً في جملتين إلى أربع جمل قصيرة بدون أي رموز أو تنسيق.',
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
      knownPeople?: unknown;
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
    const mode =
      body?.mode === 'medicine'
        ? 'medicine'
        : body?.mode === 'face'
          ? 'face'
          : body?.mode === 'ocr'
            ? 'ocr'
            : body?.mode === 'describe'
              ? 'describe'
              : 'money';
    const dialect = typeof body?.dialect === 'string' ? body.dialect : 'eg';
    const dialectRule =
      mode === 'ocr' || mode === 'describe'
        ? dialect === 'eg'
          ? 'تحدث بالعامية المصرية الطبيعية والواضحة جدًا، بدقة تامة وبدون اختصار مخل بالنص.'
          : dialect === 'sa'
            ? 'تحدث باللهجة الخليجية السعودية الواضحة والمهذبة، بدقة تامة وبدون اختصار مخل بالنص.'
            : dialect === 'lb'
              ? 'تحدث باللهجة الشامية السلسة والودودة، بدقة تامة وبدون اختصار مخل بالنص.'
              : dialect === 'ma'
                ? 'تحدث بالدارجة المغربية الواضحة والمباشرة، بدقة تامة وبدون اختصار مخل بالنص.'
                : 'تحدث باللغة العربية الفصحى المبسطة والواضحة، بدقة تامة وبدون اختصار مخل بالنص.'
        : VISION_DIALECT_INSTRUCTIONS[dialect] ?? VISION_DIALECT_INSTRUCTIONS.eg;

    if (mode === 'face') {
      const rawPeople = Array.isArray(body?.knownPeople) ? body.knownPeople : [];
      const knownPeople = rawPeople
        .filter(
          (p): p is {name: string; imageBase64: string; mimeType?: string} =>
            Boolean(p) &&
            typeof p.name === 'string' &&
            typeof p.imageBase64 === 'string' &&
            p.name.trim().length > 0 &&
            p.imageBase64.trim().length > 0,
        )
        .slice(0, 8);

      if (knownPeople.length === 0) {
        res.json({
          text: 'لسه مفيش وجوه متسجلة. قول ده فلان لما يكون قدام الكاميرا، أو ضيف صورته من الإعدادات.',
          matchedName: null,
        });
        return;
      }

      const parts: Array<
        | {text: string}
        | {inlineData: {mimeType: string; data: string}}
      > = [];

      for (const person of knownPeople) {
        parts.push({text: `الصورة المرجعية للشخص المسجل باسم "${person.name}":`});
        parts.push({
          inlineData: {
            mimeType:
              typeof person.mimeType === 'string' && person.mimeType.startsWith('image/')
                ? person.mimeType
                : 'image/jpeg',
            data: person.imageBase64,
          },
        });
      }

      parts.push({text: 'الصورة المباشرة من الكاميرا الآن:'});
      parts.push({inlineData: {mimeType, data: imageBase64}});
      parts.push({
        text: 'قارن الوجه في الصورة المباشرة بالصور المرجعية. إذا تطابق مع أحد المسجلين بنسبة واضحة، ضع اسمه في matchedName واذكر في spokenText أنه أمام الكاميرا الآن. إذا لم يطابق أو لم يكن هناك وجه واضح، اجعل matchedName فارغاً (null) واكتب وصفاً مختصراً في spokenText.',
      });

      try {
        const response = await visionAi.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: {parts},
          config: {
            systemInstruction: `${dialectRule} لا تستخدم علامات النجمة أو الترقيم المعقد.`,
            thinkingConfig: {thinkingLevel: ThinkingLevel.LOW},
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                matchedName: {
                  type: Type.STRING,
                  nullable: true,
                  description: 'Exact saved name if matched, otherwise null.',
                },
                spokenText: {
                  type: Type.STRING,
                  description: 'Short natural Arabic spoken sentence for the blind user.',
                },
              },
              required: ['spokenText'],
            },
          },
        });

        const parsed = JSON.parse((response.text ?? '{}').trim()) as {
          matchedName?: string | null;
          spokenText?: string;
        };

        res.json({
          text: (parsed.spokenText ?? 'في شخص قدامك لكن مش واضح إنه من القائمة المسجلة.')
            .replace(/[*#_`]/g, '')
            .trim(),
          matchedName: parsed.matchedName || null,
        });
        return;
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Face recognition failed.';
        res.status(502).json({error: message});
        return;
      }
    }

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
      dialect?: unknown;
    };

    const rawText = typeof body?.text === 'string' ? body.text : '';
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

    const requestedDialect = typeof body?.dialect === 'string' ? body.dialect : 'eg';
    const style = DIALECT_STYLES[requestedDialect] ?? DIALECT_STYLES.eg;

    // 1. Always use the single approved Fish Audio voice when configured
    const fishKey = process.env.FISH_AUDIO_API_KEY;
    if (fishKey) {
      try {
        const fishResult = await synthesizeWithFishAudio(fishKey, cleanText);
        if (fishResult) {
          res.json(fishResult);
          return;
        }
      } catch {
        // Fall through cleanly to Gemini Neural TTS
      }
    }

    // 2. Fallback to Gemini 3.8 Neural TTS (single default voice Kore)
    if (!ttsAi) {
      res.status(503).json({
        error: 'Neural TTS is not configured on the server yet.',
      });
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
