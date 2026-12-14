import {GoogleGenAI, ThinkingLevel, Type} from '@google/genai';

interface VercelRequestLike {
  method?: string;
  body?: unknown;
}

interface VercelResponseLike {
  status(code: number): VercelResponseLike;
  json(body: unknown): void;
}

const DIALECT_INSTRUCTIONS: Record<string, string> = {
  eg: 'تحدث بالعامية المصرية الطبيعية والواضحة جدًا، في جملة أو جملتين قصيرتين مناسبتين للنطق الصوتي لمستخدم كفيف.',
  sa: 'تحدث باللهجة الخليجية السعودية الواضحة والمهذبة، في جملة أو جملتين قصيرتين مناسبتين للنطق الصوتي لمستخدم كفيف.',
  lb: 'تحدث باللهجة الشامية السلسة والودودة، في جملة أو جملتين قصيرتين مناسبتين للنطق الصوتي لمستخدم كفيف.',
  ma: 'تحدث بالدارجة المغربية الواضحة والمباشرة، في جملة أو جملتين قصيرتين مناسبتين للنطق الصوتي لمستخدم كفيف.',
  msa: 'تحدث باللغة العربية الفصحى المبسطة والواضحة، في جملة أو جملتين قصيرتين مناسبتين للنطق الصوتي لمستخدم كفيف.',
};

const MODE_PROMPTS: Record<string, string> = {
  money:
    'أنت مساعد بصري لمستخدم كفيف. أولاً تحقق بوضوح هل العملة حقيقية ممسوكة أو موضوعة على سطح حقيقي أم أنها مجرد صورة عملة معروضة على شاشة موبايل أو كمبيوتر أو ورقة مصورة؛ وإذا كانت على شاشة أو صورة اذكر ذلك فوراً بوضوح. افحص الورقة أو العملات النقدية بدقة واذكر الفئة والعملة (مثل جنيه مصري أو ريال أو دولار) وإجمالي المبلغ إن وُجدت أكثر من ورقة. إذا لم تظهر عملة واضحة، اطلب منه بلطف تقريب الورقة أو تحسين الإضاءة. أجب بنص عربي مباشر بدون رموز أو تنسيق.',
  medicine:
    'أنت مساعد بصري لمستخدم كفيف. اقرأ علبة الدواء أو المنتج أمامك بدقة، ووضح إذا كانت علبة حقيقية أم صورة معروضة على شاشة أو ورقة، واذكر: الاسم التجاري، المادة الفعالة أو الاستخدام إن ظهر، الجرعة، وتاريخ الانتهاء (Expiry) إن كان واضحًا. إذا كان الكلام غير واضح، اطلب تقريب العلبة أو تدويرها. أجب بنص عربي مباشر بدون رموز أو تنسيق.',
  ocr:
    'أنت قارئ نصوص ذكي فائق الدقة لمستخدم كفيف. اقرأ كل النص الظاهر في الصورة بدقة متناهية مهما كانت لغته (العربية، الإنجليزية، الفرنسية، الألمانية، الإسبانية، الإيطالية، التركية، الصينية، اليابانية، الكورية، أو أي لغة أخرى، وكذلك الأرقام والتواريخ والأسعار والكتابات اليدوية أو اللافتات والشاشات). التزم حرفياً بما هو مكتوب ولا تخمّن أي كلمة غير واضحة. اذكر باختصار إن كان النص على شاشة موبايل/كمبيوتر أو ورقة/كتاب/لافتة حقيقية. إذا كان النص بلغة أجنبية، اذكر معناه بالعربية بوضوح مع الحفاظ على الأسماء والأرقام كما هي. إذا لم يوجد نص أو كانت الصورة مهزوزة، أخبره بوضوح واطلب تثبيت الكاميرا أو تقريبها. أجب بنص طبيعي جاهز للنطق الصوتي بدون علامات نجمة أو تنسيق.',
  describe:
    'أنت مساعد بصري ذكي فائق الدقة لمستخدم كفيف. أهم قاعدة: فرّق بدقة تامة بين الأشياء/الأشخاص الحقيقيين الموجودين فعلاً في المكان وبين الصور المطبوعة أو البوسترات أو البراويز أو الرسومات أو أي مشهد معروض على شاشة موبايل أو تابلت أو كمبيوتر أو تلفزيون (انتبه لإطار الشاشة أو انعكاس الزجاج أو حواف الورقة أو البكسلات أو سطح الصورة). ابدأ بوضوح بذكر هل ما أمام الكاميرا مشهد حقيقي أم صورة/شاشة تعرض صورة، ثم صف الأشياء والأشخاص واللافتات وأي مخاطر محتملة (مثل درج، عائق، باب، سيارة، كوب) مع الاتجاه (أمامك، على يمينك، على شمالك) والمسافة التقريبية. لا تخمّن أي شيء غير ظاهر. اجعل الوصف واضحاً وعملياً في جملتين إلى أربع جمل قصيرة بدون أي رموز أو تنسيق.',
};

function getGeminiVisionClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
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

async function generateVisionWithFallback(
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

export default async function handler(req: VercelRequestLike, res: VercelResponseLike) {
  if (req.method !== 'POST') {
    res.status(405).json({error: 'Method not allowed'});
    return;
  }

  const ai = getGeminiVisionClient();
  const openAiKey = process.env.OPENAI_API_KEY;
  if (!ai && !openAiKey) {
    res.status(503).json({error: 'Vision AI service is not configured yet.'});
    return;
  }

  const body = (req.body ?? {}) as {
    imageBase64?: unknown;
    mimeType?: unknown;
    mode?: unknown;
    dialect?: unknown;
    knownPeople?: unknown;
  };

  const imageBase64 = typeof body.imageBase64 === 'string' ? body.imageBase64.trim() : '';
  if (!imageBase64 || imageBase64.length > 4_000_000) {
    res.status(400).json({error: 'Valid camera snapshot is required.'});
    return;
  }

  const mimeType =
    typeof body.mimeType === 'string' && body.mimeType.startsWith('image/')
      ? body.mimeType
      : 'image/jpeg';
  const mode =
    body.mode === 'medicine'
      ? 'medicine'
      : body.mode === 'face'
        ? 'face'
        : body.mode === 'ocr'
          ? 'ocr'
          : body.mode === 'describe'
            ? 'describe'
            : 'money';
  const dialect = typeof body.dialect === 'string' ? body.dialect : 'eg';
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
      : DIALECT_INSTRUCTIONS[dialect] ?? DIALECT_INSTRUCTIONS.eg;

  if (mode === 'face') {
    const rawPeople = Array.isArray(body.knownPeople) ? body.knownPeople : [];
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
      res.status(200).json({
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

      if (!rawJsonText && ai) {
        const response = await generateVisionWithFallback(ai, {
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
                description: 'True if the face shown is a printed photo, poster, or displayed on a screen rather than a real person.',
              },
              spokenText: {
                type: Type.STRING,
                description: 'Short natural Arabic spoken sentence explicitly noting whether it is a real person or a photo/screen.',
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

      res.status(200).json({
        text: (parsed.spokenText ?? 'في شخص قدامك لكن مش واضح إنه من القائمة المسجلة.').replace(/[*#_`]/g, '').trim(),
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

  const taskPrompt = MODE_PROMPTS[mode];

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

    if (!text && ai) {
      const response = await generateVisionWithFallback(ai, {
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
      res.status(502).json({error: 'No description returned from vision model.'});
      return;
    }

    res.status(200).json({text});
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Vision analysis failed.';
    res.status(502).json({error: message});
  }
}
