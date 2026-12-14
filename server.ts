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

async function generateMultimodalWithFallback(
  ai: GoogleGenAI,
  params: {
    contents: Parameters<GoogleGenAI['models']['generateContent']>[0]['contents'];
    systemInstruction: string;
    responseMimeType?: string;
    responseSchema?: NonNullable<Parameters<GoogleGenAI['models']['generateContent']>[0]['config']>['responseSchema'];
  },
) {
  const attempts: Array<{model: string; useLowThinking: boolean; delayBeforeMs: number}> = [
    {model: 'gemini-4-hydrogen', useLowThinking: true, delayBeforeMs: 0},
    {model: 'gemini-3.5-flash-lite', useLowThinking: false, delayBeforeMs: 350},
    {model: 'gemini-4-hydrogen', useLowThinking: true, delayBeforeMs: 750},
  ];

  let lastError: unknown = new Error('Model unavailable');
  for (const attempt of attempts) {
    if (attempt.delayBeforeMs > 0) {
      await new Promise((r) => setTimeout(r, attempt.delayBeforeMs));
    }
    try {
      return await ai.models.generateContent({
        model: attempt.model,
        contents: params.contents,
        config: {
          systemInstruction: params.systemInstruction,
          ...(attempt.useLowThinking ? {thinkingConfig: {thinkingLevel: ThinkingLevel.LOW}} : {}),
          ...(params.responseMimeType ? {responseMimeType: params.responseMimeType} : {}),
          ...(params.responseSchema ? {responseSchema: params.responseSchema} : {}),
        },
      });
    } catch (err) {
      lastError = err;
    }
  }
  throw lastError;
}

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

async function callOpenAiChat(
  apiKey: string,
  params: {
    systemInstruction: string;
    messages: Array<{
      role: 'user' | 'assistant';
      text: string;
      imageDataUrl?: string;
    }>;
    jsonSchema?: boolean;
  },
): Promise<string | null> {
  const models = ['gpt-4o-mini', 'gpt-4o'] as const;
  const openAiMessages: Array<{
    role: 'system' | 'user' | 'assistant';
    content:
      | string
      | Array<{type: 'text'; text: string} | {type: 'image_url'; image_url: {url: string}}>;
  }> = [{role: 'system', content: params.systemInstruction}];

  for (const m of params.messages) {
    if (m.role === 'user' && m.imageDataUrl) {
      openAiMessages.push({
        role: 'user',
        content: [
          {type: 'image_url', image_url: {url: m.imageDataUrl}},
          {type: 'text', text: m.text},
        ],
      });
    } else {
      openAiMessages.push({role: m.role, content: m.text});
    }
  }

  for (const model of models) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 16000);
    try {
      const res = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model,
          messages: openAiMessages,
          ...(params.jsonSchema ? {response_format: {type: 'json_object'}} : {}),
        }),
        signal: controller.signal,
      });
      if (!res.ok) continue;
      const data = (await res.json()) as {
        choices?: Array<{message?: {content?: string}}>;
      };
      const text = data.choices?.[0]?.message?.content?.trim();
      if (text) return text;
    } catch {
      // retry next model or fall back cleanly
    } finally {
      clearTimeout(timer);
    }
  }
  return null;
}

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

const VISION_DIALECT_INSTRUCTIONS: Record<string, string> = {
  eg: 'تحدث بالعامية المصرية الطبيعية والواضحة جدًا، في جملة أو جملتين قصيرتين مناسبتين للنطق الصوتي لمستخدم كفيف.',
  sa: 'تحدث باللهجة الخليجية السعودية الواضحة والمهذبة، في جملة أو جملتين قصيرتين مناسبتين للنطق الصوتي لمستخدم كفيف.',
  lb: 'تحدث باللهجة الشامية السلسة والودودة، في جملة أو جملتين قصيرتين مناسبتين للنطق الصوتي لمستخدم كفيف.',
  ma: 'تحدث بالدارجة المغربية الواضحة والمباشرة، في جملة أو جملتين قصيرتين مناسبتين للنطق الصوتي لمستخدم كفيف.',
  msa: 'تحدث باللغة العربية الفصحى المبسطة والواضحة، في جملة أو جملتين قصيرتين مناسبتين للنطق الصوتي لمستخدم كفيف.',
};

const VISION_MODE_PROMPTS: Record<string, string> = {
  money:
    'أنت مساعد بصري لمستخدم كفيف. أولاً تحقق بوضوح هل العملة حقيقية ممسوكة أو موضوعة على سطح حقيقي أم أنها مجرد صورة عملة معروضة على شاشة موبايل أو كمبيوتر أو ورقة مصورة؛ وإذا كانت على شاشة أو صورة اذكر ذلك فوراً بوضوح. افحص الورقة أو العملات النقدية بدقة واذكر الفئة والعملة (مثل جنيه مصري أو ريال أو دولار) وإجمالي المبلغ إن وُجدت أكثر من ورقة. إذا لم تظهر عملة واضحة، اطلب منه بلطف تقريب الورقة أو تحسين الإضاءة. أجب بنص عربي مباشر بدون رموز أو تنسيق.',
  medicine:
    'أنت مساعد بصري لمستخدم كفيف. اقرأ علبة الدواء أو المنتج أمامك بدقة، ووضح إذا كانت علبة حقيقية أم صورة معروضة على شاشة أو ورقة، واذكر: الاسم التجاري، المادة الفعالة أو الاستخدام إن ظهر، الجرعة، وتاريخ الانتهاء (Expiry) إن كان واضحًا. إذا كان الكلام غير واضح، اطلب تقريب العلبة أو تدويرها. أجب بنص عربي مباشر بدون رموز أو تنسيق.',
  ocr:
    'أنت قارئ نصوص ذكي فائق الدقة لمستخدم كفيف. اقرأ كل النص الظاهر في الصورة بدقة متناهية مهما كانت لغته (العربية، الإنجليزية، الفرنسية، الألمانية، الإسبانية، الإيطالية، التركية، الصينية، اليابانية، الكورية، أو أي لغة أخرى، وكذلك الأرقام والتواريخ والأسعار والكتابات اليدوية أو اللافتات والشاشات). التزم حرفياً بما هو مكتوب ولا تخمّن أي كلمة غير واضحة. اذكر باختصار إن كان النص على شاشة موبايل/كمبيوتر أو ورقة/كتاب/لافتة حقيقية. إذا كان النص بلغة أجنبية، اذكر معناه بالعربية بوضوح مع الحفاظ على الأسماء والأرقام كما هي. إذا لم يوجد نص أو كانت الصورة مهزوزة، أخبره بوضوح واطلب تثبيت الكاميرا أو تقريبها. أجب بنص طبيعي جاهز للنطق الصوتي بدون علامات نجمة أو تنسيق.',
  describe:
    'أنت مساعد بصري ذكي فائق الدقة لمستخدم كفيف. أهم قاعدة: فرّق بدقة تامة بين الأشياء/الأشخاص الحقيقيين الموجودين فعلاً في المكان وبين الصور المطبوعة أو البوسترات أو البراويز أو الرسومات أو أي مشهد معروض على شاشة موبايل أو تابلت أو كمبيوتر أو تلفزيون (انتبه لإطار الشاشة أو انعكاس الزجاج أو حواف الورقة أو البكسلات أو سطح الصورة). ابدأ بوضوح بذكر هل ما أمام الكاميرا مشهد حقيقي أم صورة/شاشة تعرض صورة، ثم صف الأشياء والأشخاص واللافتات وأي مخاطر محتملة (مثل درج، عائق، باب، سيارة، كوب) مع الاتجاه (أمامك، على يمينك، على شمالك) والمسافة التقريبية. لا تخمّن أي شيء غير ظاهر. اجعل الوصف واضحاً وعملياً في جملتين إلى أربع جمل قصيرة بدون أي رموز أو تنسيق.',
};

const CHAT_DIALECT_RULES: Record<string, string> = {
  eg: 'تحدث بالعامية المصرية الطبيعية والذكية والودودة جداً، كأنك صديق ومساعد شخصي بيفهم كل حاجة.',
  sa: 'تحدث باللهجة الخليجية السعودية الواضحة والمهذبة والودودة، كأنك مساعد شخصي ذكي يفهم كل شيء.',
  lb: 'تحدث باللهجة الشامية السلسة واللطيفة، كأنك مساعد شخصي ذكي يفهم كل شيء.',
  ma: 'تحدث بالدارجة المغربية الواضحة والودودة، كأنك مساعد شخصي ذكي يفهم كل شيء.',
  msa: 'تحدث باللغة العربية الفصحى المبسطة والسلسة، كأنك مساعد شخصي ذكي يفهم كل شيء.',
};

async function startServer() {
  const app = express();
  const port = Number(process.env.PORT) || 3000;
  const isProd = process.env.NODE_ENV === 'production';

  app.use(express.json({limit: '4mb'}));

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      openaiConfigured: Boolean(process.env.OPENAI_API_KEY),
      fishAudioConfigured: Boolean(process.env.FISH_AUDIO_API_KEY),
      geminiTtsConfigured: Boolean(ttsAi),
      geminiVisionConfigured: Boolean(visionAi),
    });
  });

  app.post('/api/vision', async (req, res) => {
    const openAiKey = process.env.OPENAI_API_KEY;
    if (!visionAi && !openAiKey) {
      res.status(503).json({error: 'Vision AI service is not configured yet.'});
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
          isPhotoOrScreen: false,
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
        text: '1) تحقق أولاً: هل الوجه في الصورة المباشرة هو شخص حقيقي واقف أمام الكاميرا أم مجرد صورة مطبوعة / برواز / شاشة موبايل أو كمبيوتر أو تلفزيون (ضع true في isPhotoOrScreen إذا كانت صورة أو شاشة، وfalse إذا كان شخصاً حقيقياً). 2) قارن الوجه بالصور المرجعية؛ إذا تطابق مع أحد المسجلين بنسبة واضحة ضع اسمه في matchedName. 3) اكتب في spokenText جملة واضحة للمستخدم الكفيف تذكر بوضوح إذا كان شخصاً حقيقياً أم صورة على شاشة أو ورق واسم الشخص إن تطابق.',
      });

      try {
        let rawJsonText = '';
        if (openAiKey) {
          const openAiPartsPrompt = knownPeople
            .map((p, idx) => `الصورة المرجعية رقم ${idx + 1} تخص "${p.name}".`)
            .join(' ');
          const sys = `${dialectRule} أجب بكائن JSON فقط يحتوي على الحقول: matchedName (string أو null)، و isPhotoOrScreen (boolean)، و spokenText (string بالعربية الطبيعية بدون علامات نجمة).`;
          const firstRefUrl = `data:${
            typeof knownPeople[0].mimeType === 'string' && knownPeople[0].mimeType.startsWith('image/')
              ? knownPeople[0].mimeType
              : 'image/jpeg'
          };base64,${knownPeople[0].imageBase64}`;
          const openAiReply =
            knownPeople.length === 1
              ? await callOpenAiChat(openAiKey, {
                  systemInstruction: sys,
                  jsonSchema: true,
                  messages: [
                    {
                      role: 'user',
                      text: `${openAiPartsPrompt} قارن الصورة المرجعية مع صورة الكاميرا المباشرة: هل هي صورة مطبوعة/شاشة أم شخص حقيقي، وهل يطابق الاسم؟`,
                      imageDataUrl: `data:${mimeType};base64,${imageBase64}`,
                    },
                    {
                      role: 'user',
                      text: 'الصورة المرجعية للشخص المسجل:',
                      imageDataUrl: firstRefUrl,
                    },
                  ],
                })
              : null;
          if (openAiReply) {
            rawJsonText = openAiReply;
          }
        }

        if (!rawJsonText && visionAi) {
          const response = await generateMultimodalWithFallback(visionAi, {
            contents: {parts},
            systemInstruction: `${dialectRule} لا تستخدم علامات النجمة أو الترقيم المعقد.`,
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                matchedName: {
                  type: Type.STRING,
                  nullable: true,
                  description: 'Exact saved name if matched, otherwise null.',
                },
                isPhotoOrScreen: {
                  type: Type.BOOLEAN,
                  description:
                    'True if the face shown is a printed photo, poster, or displayed on a screen rather than a real person.',
                },
                spokenText: {
                  type: Type.STRING,
                  description:
                    'Short natural Arabic spoken sentence explicitly noting whether it is a real person or a photo/screen.',
                },
              },
              required: ['spokenText', 'isPhotoOrScreen'],
            },
          });
          rawJsonText = (response.text ?? '{}').trim();
        }

        const parsed = JSON.parse(rawJsonText || '{}') as {
          matchedName?: string | null;
          isPhotoOrScreen?: boolean;
          spokenText?: string;
        };

        res.json({
          text: (parsed.spokenText ?? 'في شخص قدامك لكن مش واضح إنه من القائمة المسجلة.')
            .replace(/[*#_`]/g, '')
            .trim(),
          matchedName: parsed.matchedName || null,
          isPhotoOrScreen: Boolean(parsed.isPhotoOrScreen),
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
      let text = '';
      if (openAiKey) {
        const openAiText = await callOpenAiChat(openAiKey, {
          systemInstruction: `${dialectRule} لا تستخدم علامات النجمة أو الترقيم المعقد.`,
          messages: [
            {
              role: 'user',
              text: taskPrompt,
              imageDataUrl: `data:${mimeType};base64,${imageBase64}`,
            },
          ],
        });
        if (openAiText) {
          text = openAiText.replace(/[*#_`]/g, '').trim();
        }
      }

      if (!text && visionAi) {
        const response = await generateMultimodalWithFallback(visionAi, {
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
          systemInstruction: `${dialectRule} لا تستخدم علامات النجمة أو الترقيم المعقد.`,
        });
        text = response.text?.replace(/[*#_`]/g, '').trim() ?? '';
      }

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

  app.post('/api/chat', async (req, res) => {
    const openAiKey = process.env.OPENAI_API_KEY;
    if (!visionAi && !openAiKey) {
      res.status(503).json({error: 'AI chat service is not configured yet.'});
      return;
    }

    const body = req.body as {
      messages?: unknown;
      dialect?: unknown;
      userName?: unknown;
      imageBase64?: unknown;
      mimeType?: unknown;
    };

    const rawMessages = Array.isArray(body?.messages) ? body.messages : [];
    const messages = rawMessages
      .filter(
        (m): m is {role: 'user' | 'assistant'; text: string} =>
          Boolean(m) &&
          (m.role === 'user' || m.role === 'assistant') &&
          typeof m.text === 'string' &&
          m.text.trim().length > 0,
      )
      .slice(-12);

    if (messages.length === 0) {
      res.status(400).json({error: 'Message text is required.'});
      return;
    }

    const dialect = typeof body?.dialect === 'string' ? body.dialect : 'eg';
    const dialectRule = CHAT_DIALECT_RULES[dialect] ?? CHAT_DIALECT_RULES.eg;
    const userName = typeof body?.userName === 'string' ? body.userName.trim().slice(0, 40) : '';
    const imageBase64 = typeof body?.imageBase64 === 'string' ? body.imageBase64.trim() : '';
    const mimeType =
      typeof body?.mimeType === 'string' && body.mimeType.startsWith('image/')
        ? body.mimeType
        : 'image/jpeg';

    const systemInstruction = `${dialectRule} أنت المساعد الذكي في تطبيق وصلني، تفهم كل المواضيع (المعلومات العامة، النصائح، الترجمة، الحساب، القراءة، الشرح، والدردشة اليومية)${
      userName ? ` واسم المستخدم هو ${userName}` : ''
    }. إذا أُرفقت صورة من الكاميرا مع الرسالة، استخدمها بدقة في إجابتك، وفرّق دائماً بوضوح بين الحقيقة والواقع أمام الكاميرا وبين أي صورة مطبوعة أو رسمة أو شاشة موبايل أو تلفزيون أو كمبيوتر. اكتب الرد بنص طبيعي سلس جاهز للنطق الصوتي بدون علامات نجمة أو هاشتاج أو تنسيق معقد.`;

    const contents = messages.map((msg, idx) => {
      const isLastUser = idx === messages.length - 1 && msg.role === 'user';
      const parts: Array<{text: string} | {inlineData: {mimeType: string; data: string}}> = [];

      if (isLastUser && imageBase64 && imageBase64.length <= 4_000_000) {
        parts.push({
          inlineData: {
            mimeType,
            data: imageBase64,
          },
        });
      }
      parts.push({text: msg.text.trim().slice(0, 2000)});

      return {
        role: msg.role === 'assistant' ? 'model' : 'user',
        parts,
      };
    });

    try {
      let reply = '';

      if (openAiKey) {
        const openAiMessages = messages.map((msg, idx) => {
          const isLastUser = idx === messages.length - 1 && msg.role === 'user';
          return {
            role: msg.role,
            text: msg.text.trim().slice(0, 2000),
            ...(isLastUser && imageBase64 && imageBase64.length <= 4_000_000
              ? {imageDataUrl: `data:${mimeType};base64,${imageBase64}`}
              : {}),
          };
        });
        const openAiReply = await callOpenAiChat(openAiKey, {
          systemInstruction,
          messages: openAiMessages,
        });
        if (openAiReply) {
          reply = openAiReply.replace(/[*#_`]/g, '').trim();
        }
      }

      if (!reply && visionAi) {
        const response = await generateMultimodalWithFallback(visionAi, {
          contents,
          systemInstruction,
        });
        reply = response.text?.replace(/[*#_`]/g, '').trim() ?? '';
      }

      if (!reply) {
        res.status(502).json({error: 'No chat response returned.'});
        return;
      }

      res.json({reply});
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Chat failed.';
      res.status(502).json({error: message});
    }
  });

  const VALID_GEMINI_VOICES = new Set(['Zephyr', 'Kore', 'Charon', 'Puck', 'Fenrir']);

  app.post('/api/tts', async (req, res) => {
    const body = req.body as {
      text?: unknown;
      dialect?: unknown;
      voiceName?: unknown;
      preferGemini?: unknown;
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
    const baseStyle = DIALECT_STYLES[requestedDialect] ?? DIALECT_STYLES.eg;
    const style = `${baseStyle} Pronounce Arabic words fluently and naturally with accurate vowels, and pronounce any foreign words or numbers cleanly.`;
    const requestedVoice =
      typeof body?.voiceName === 'string' && VALID_GEMINI_VOICES.has(body.voiceName)
        ? body.voiceName
        : 'Zephyr';

    const fishKey = process.env.FISH_AUDIO_API_KEY;
    const openAiKey = process.env.OPENAI_API_KEY;
    const preferGemini = body?.preferGemini === true;

    // 1. Primary path (unless caller explicitly prefers Gemini first): Fish Audio
    if (fishKey && !preferGemini) {
      try {
        const fishResult = await synthesizeWithFishAudio(fishKey, cleanText);
        if (fishResult) {
          res.json(fishResult);
          return;
        }
      } catch {
        // Fall through cleanly to OpenAI / Gemini Neural TTS
      }
    }

    // 2. OpenAI ChatGPT Neural TTS (gpt-4o-mini-tts / tts-1) when configured
    if (openAiKey && !preferGemini) {
      const openAiTts = await synthesizeWithOpenAiTts(openAiKey, cleanText, requestedVoice, style);
      if (openAiTts) {
        res.json(openAiTts);
        return;
      }
    }

    // 3. Gemini 3.8 Neural TTS (flagship flash-tts first, then flash-lite-tts)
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
            res.json({audioBase64: base64Audio, mimeType, provider: 'gemini', model});
            return;
          }
        } catch (err) {
          lastError = err instanceof Error ? err.message : lastError;
        }
      }
    }

    // 4. Fallback to OpenAI TTS or Fish Audio if preferred Gemini path hit quota
    if (openAiKey && preferGemini) {
      const openAiTts = await synthesizeWithOpenAiTts(openAiKey, cleanText, requestedVoice, style);
      if (openAiTts) {
        res.json(openAiTts);
        return;
      }
    }

    if (fishKey && preferGemini) {
      try {
        const fishResult = await synthesizeWithFishAudio(fishKey, cleanText);
        if (fishResult) {
          res.json(fishResult);
          return;
        }
      } catch {
        // ignore and return error below
      }
    }

    res.status(ttsAi || openAiKey ? 502 : 503).json({error: lastError});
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
