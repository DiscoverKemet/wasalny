import {GoogleGenAI, ThinkingLevel} from '@google/genai';

interface VercelRequestLike {
  method?: string;
  body?: unknown;
}

interface VercelResponseLike {
  status(code: number): VercelResponseLike;
  json(body: unknown): void;
}

const CHAT_DIALECT_RULES: Record<string, string> = {
  eg: 'تحدث بالعامية المصرية الطبيعية والذكية والودودة جداً، كأنك صديق ومساعد شخصي بيفهم كل حاجة.',
  sa: 'تحدث باللهجة الخليجية السعودية الواضحة والمهذبة والودودة، كأنك مساعد شخصي ذكي يفهم كل شيء.',
  lb: 'تحدث باللهجة الشامية السلسة واللطيفة، كأنك مساعد شخصي ذكي يفهم كل شيء.',
  ma: 'تحدث بالدارجة المغربية الواضحة والودودة، كأنك مساعد شخصي ذكي يفهم كل شيء.',
  msa: 'تحدث باللغة العربية الفصحى المبسطة والسلسة، كأنك مساعد شخصي ذكي يفهم كل شيء.',
};

function getGeminiChatClient(): GoogleGenAI | null {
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

async function callOpenAiChat(
  apiKey: string,
  params: {
    systemInstruction: string;
    messages: Array<{
      role: 'user' | 'assistant';
      text: string;
      imageDataUrl?: string;
    }>;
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

  const ai = getGeminiChatClient();
  const openAiKey = process.env.OPENAI_API_KEY;
  if (!ai && !openAiKey) {
    res.status(503).json({error: 'AI chat service is not configured yet.'});
    return;
  }

  const body = (req.body ?? {}) as {
    messages?: unknown;
    dialect?: unknown;
    userName?: unknown;
    imageBase64?: unknown;
    mimeType?: unknown;
  };

  const rawMessages = Array.isArray(body.messages) ? body.messages : [];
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

  const dialect = typeof body.dialect === 'string' ? body.dialect : 'eg';
  const dialectRule = CHAT_DIALECT_RULES[dialect] ?? CHAT_DIALECT_RULES.eg;
  const userName = typeof body.userName === 'string' ? body.userName.trim().slice(0, 40) : '';
  const imageBase64 = typeof body.imageBase64 === 'string' ? body.imageBase64.trim() : '';
  const mimeType =
    typeof body.mimeType === 'string' && body.mimeType.startsWith('image/')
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

  const attempts: Array<{model: string; useLowThinking: boolean; delayBeforeMs: number}> = [
    {model: 'gemini-4-hydrogen', useLowThinking: true, delayBeforeMs: 0},
    {model: 'gemini-3.5-flash-lite', useLowThinking: false, delayBeforeMs: 350},
    {model: 'gemini-4-hydrogen', useLowThinking: true, delayBeforeMs: 750},
  ];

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

    if (!reply && ai) {
      let response: Awaited<ReturnType<GoogleGenAI['models']['generateContent']>> | null = null;
      let lastError: unknown = new Error('Chat failed.');
      for (const attempt of attempts) {
        if (attempt.delayBeforeMs > 0) {
          await new Promise((r) => setTimeout(r, attempt.delayBeforeMs));
        }
        try {
          response = await ai.models.generateContent({
            model: attempt.model,
            contents,
            config: {
              systemInstruction,
              ...(attempt.useLowThinking ? {thinkingConfig: {thinkingLevel: ThinkingLevel.LOW}} : {}),
            },
          });
          break;
        } catch (err) {
          lastError = err;
        }
      }
      if (!response) {
        throw lastError;
      }
      reply = response.text?.replace(/[*#_`]/g, '').trim() ?? '';
    }

    if (!reply) {
      res.status(502).json({error: 'No chat response returned.'});
      return;
    }

    res.status(200).json({reply});
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Chat failed.';
    res.status(502).json({error: message});
  }
}
