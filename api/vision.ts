import {GoogleGenAI, ThinkingLevel} from '@google/genai';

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
    'أنت مساعد بصري لمستخدم كفيف. افحص الورقة أو العملات النقدية في الصورة بدقة واذكر الفئة والعملة (مثل جنيه مصري أو ريال أو دولار) وإجمالي المبلغ إن وُجدت أكثر من ورقة. إذا لم تظهر عملة واضحة، اطلب منه بلطف تقريب الورقة أو تحسين الإضاءة. أجب بنص عربي مباشر بدون رموز أو تنسيق.',
  medicine:
    'أنت مساعد بصري لمستخدم كفيف. اقرأ علبة الدواء أو المنتج أمامك بدقة واذكر: الاسم التجاري، المادة الفعالة أو الاستخدام إن ظهر، الجرعة، وتاريخ الانتهاء (Expiry) إن كان واضحًا. إذا كان الكلام غير واضح، اطلب تقريب العلبة أو تدويرها. أجب بنص عربي مباشر بدون رموز أو تنسيق.',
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

export default async function handler(req: VercelRequestLike, res: VercelResponseLike) {
  if (req.method !== 'POST') {
    res.status(405).json({error: 'Method not allowed'});
    return;
  }

  const ai = getGeminiVisionClient();
  if (!ai) {
    res.status(503).json({error: 'Gemini API key is not configured on the server.'});
    return;
  }

  const body = (req.body ?? {}) as {
    imageBase64?: unknown;
    mimeType?: unknown;
    mode?: unknown;
    dialect?: unknown;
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
  const mode = body.mode === 'medicine' ? 'medicine' : 'money';
  const dialect = typeof body.dialect === 'string' ? body.dialect : 'eg';
  const dialectRule = DIALECT_INSTRUCTIONS[dialect] ?? DIALECT_INSTRUCTIONS.eg;
  const taskPrompt = MODE_PROMPTS[mode];

  try {
    const response = await ai.models.generateContent({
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
      res.status(502).json({error: 'No description returned from vision model.'});
      return;
    }

    res.status(200).json({text});
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Vision analysis failed.';
    res.status(502).json({error: message});
  }
}
