import type {ArabicDialect} from './dialect-voices';
import type {KnownPerson} from './storage';

export type SmartVisionMode = 'money' | 'medicine' | 'ocr' | 'describe';

export function captureVideoFrameBase64(
  videoElement: HTMLVideoElement,
  highRes = false,
): {
  imageBase64: string;
  mimeType: string;
} {
  if (videoElement.readyState < 2 || videoElement.videoWidth === 0) {
    throw new Error('الكاميرا لسه بتفتح، جرب بعد ثانية.');
  }

  const maxW = highRes ? 1280 : 1024;
  const scale = Math.min(1, maxW / videoElement.videoWidth);
  const width = Math.max(1, Math.round(videoElement.videoWidth * scale));
  const height = Math.max(1, Math.round(videoElement.videoHeight * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('تعذر تجهيز الصورة من الكاميرا.');
  }

  ctx.drawImage(videoElement, 0, 0, width, height);
  const dataUrl = canvas.toDataURL('image/jpeg', highRes ? 0.88 : 0.84);
  const imageBase64 = dataUrl.split(',')[1] ?? '';
  if (!imageBase64) {
    throw new Error('تعذر التقاط صورة واضحة.');
  }

  return {imageBase64, mimeType: 'image/jpeg'};
}

export async function detectBarcodeFromVideo(
  videoElement: HTMLVideoElement,
): Promise<string | null> {
  const win = window as unknown as {
    BarcodeDetector?: new (opts?: {formats?: string[]}) => {
      detect(source: HTMLVideoElement): Promise<Array<{rawValue?: string}>>;
    };
  };

  if (!win.BarcodeDetector || videoElement.readyState < 2 || videoElement.videoWidth === 0) {
    return null;
  }

  try {
    const detector = new win.BarcodeDetector({
      formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128', 'qr_code'],
    });
    const barcodes = await detector.detect(videoElement);
    const val = barcodes[0]?.rawValue?.trim();
    return val || null;
  } catch {
    return null;
  }
}

export async function analyzeWithServerVision(
  videoElement: HTMLVideoElement,
  mode: SmartVisionMode,
  dialect: ArabicDialect,
): Promise<string> {
  const highRes = mode === 'ocr' || mode === 'medicine';
  const {imageBase64, mimeType} = captureVideoFrameBase64(videoElement, highRes);

  let lastError: Error | null = null;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 36000);

    try {
      const res = await fetch('/api/vision', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({imageBase64, mimeType, mode, dialect}),
        signal: controller.signal,
      });

      const data = (await res.json().catch(() => ({}))) as {text?: string; error?: string};
      if (res.ok && data.text) {
        return data.text;
      }
      lastError = new Error(data.error ?? 'تعذر تحليل الصورة الآن.');
      if (res.status >= 400 && res.status < 500) {
        break;
      }
    } catch (err) {
      lastError = err instanceof Error ? err : new Error('تعذر تحليل الصورة الآن.');
    } finally {
      window.clearTimeout(timer);
    }

    if (attempt === 0) {
      await new Promise((r) => setTimeout(r, 450));
    }
  }

  throw lastError ?? new Error('تعذر تحليل الصورة الآن.');
}

export function captureFaceDataUrl(videoElement: HTMLVideoElement): string {
  if (videoElement.readyState < 2 || videoElement.videoWidth === 0) {
    throw new Error('الكاميرا لسه بتفتح، جرب بعد ثانية.');
  }

  const maxDim = 420;
  const scale = Math.min(1, maxDim / Math.max(videoElement.videoWidth, videoElement.videoHeight));
  const width = Math.max(1, Math.round(videoElement.videoWidth * scale));
  const height = Math.max(1, Math.round(videoElement.videoHeight * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('تعذر حفظ الصورة من الكاميرا.');
  }

  ctx.drawImage(videoElement, 0, 0, width, height);
  return canvas.toDataURL('image/jpeg', 0.82);
}

export function resizeImageFileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const maxDim = 420;
        const scale = Math.min(1, maxDim / Math.max(img.width || maxDim, img.height || maxDim));
        const width = Math.max(1, Math.round((img.width || maxDim) * scale));
        const height = Math.max(1, Math.round((img.height || maxDim) * scale));

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('تعذر تجهيز الصورة.'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', 0.82));
      } catch (err) {
        reject(err instanceof Error ? err : new Error('تعذر معالجة الصورة.'));
      } finally {
        URL.revokeObjectURL(objectUrl);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('الملف مش صورة صالحة.'));
    };
    img.src = objectUrl;
  });
}

export interface ChatTurn {
  role: 'user' | 'assistant';
  text: string;
}

export async function chatWithAssistant(params: {
  messages: ChatTurn[];
  dialect: ArabicDialect;
  userName?: string;
  videoElement?: HTMLVideoElement | null;
}): Promise<{reply: string; usedCamera: boolean}> {
  const {messages, dialect, userName, videoElement} = params;
  let imageBase64: string | undefined;
  let mimeType: string | undefined;
  let usedCamera = false;

  if (videoElement && videoElement.readyState >= 2 && videoElement.videoWidth > 0) {
    try {
      const snap = captureVideoFrameBase64(videoElement, false);
      imageBase64 = snap.imageBase64;
      mimeType = snap.mimeType;
      usedCamera = true;
    } catch {
      usedCamera = false;
    }
  }

  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 18000);

  try {
    const res = await fetch('/api/chat', {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({
        messages: messages.slice(-12),
        dialect,
        userName,
        imageBase64,
        mimeType,
      }),
      signal: controller.signal,
    });

    const data = (await res.json().catch(() => ({}))) as {reply?: string; error?: string};
    if (!res.ok || !data.reply) {
      throw new Error(data.error ?? 'تعذر الرد على المحادثة الآن.');
    }
    return {
      reply: data.reply,
      usedCamera,
    };
  } finally {
    window.clearTimeout(timer);
  }
}

export async function identifyFaceWithServer(
  videoElement: HTMLVideoElement,
  knownPeople: KnownPerson[],
  dialect: ArabicDialect,
): Promise<{text: string; matchedName: string | null; isPhotoOrScreen?: boolean}> {
  if (knownPeople.length === 0) {
    return {
      text: 'لسه مفيش وجوه متسجلة. قول ده فلان لما يكون قدام الكاميرا، أو ضيف صورته من الإعدادات.',
      matchedName: null,
      isPhotoOrScreen: false,
    };
  }

  const {imageBase64, mimeType} = captureVideoFrameBase64(videoElement);
  const serializedPeople = knownPeople
    .slice(0, 8)
    .map((p) => {
      const [header, b64] = p.photoDataUrl.split(',');
      const mimeMatch = header?.match(/data:(image\/[^;]+)/);
      return {
        name: p.name,
        imageBase64: b64 ?? '',
        mimeType: mimeMatch?.[1] ?? 'image/jpeg',
      };
    })
    .filter((p) => p.imageBase64.length > 0);

  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 14000);

  try {
    const res = await fetch('/api/vision', {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({
        imageBase64,
        mimeType,
        mode: 'face',
        dialect,
        knownPeople: serializedPeople,
      }),
      signal: controller.signal,
    });

    const data = (await res.json().catch(() => ({}))) as {
      text?: string;
      matchedName?: string | null;
      isPhotoOrScreen?: boolean;
      error?: string;
    };
    if (!res.ok || !data.text) {
      throw new Error(data.error ?? 'تعذر التعرف على الوجه الآن.');
    }
    return {
      text: data.text,
      matchedName: data.matchedName ?? null,
      isPhotoOrScreen: Boolean(data.isPhotoOrScreen),
    };
  } finally {
    window.clearTimeout(timer);
  }
}

function rgbToHsv(r: number, g: number, b: number): {h: number; s: number; v: number} {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const d = max - min;

  let h = 0;
  if (d !== 0) {
    if (max === rn) h = ((gn - bn) / d) % 6;
    else if (max === gn) h = (bn - rn) / d + 2;
    else h = (rn - gn) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }

  const s = max === 0 ? 0 : d / max;
  return {h, s, v: max};
}

function classifyColorAr(r: number, g: number, b: number): string {
  const {h, s, v} = rgbToHsv(r, g, b);

  if (v < 0.16) return 'أسود';
  if (s < 0.14) {
    if (v > 0.78) return 'أبيض';
    if (v > 0.45) return 'رمادي فاتح';
    return 'رمادي غامق';
  }
  if (s < 0.3 && v > 0.65 && h >= 20 && h <= 55) return 'بيج';

  if (h < 15 || h >= 345) return v < 0.45 ? 'عنابي أو أحمر غامق' : 'أحمر';
  if (h < 38) return v < 0.48 ? 'بني' : 'برتقالي';
  if (h < 68) return 'أصفر';
  if (h < 160) return v < 0.42 ? 'أخضر غامق' : 'أخضر';
  if (h < 195) return 'سماوي أو فيروزي';
  if (h < 255) return v < 0.42 ? 'كحلي أو أزرق غامق' : 'أزرق';
  if (h < 295) return 'بنفسجي';
  return 'وردي أو زهري';
}

export function analyzeColorAndLightFromVideo(
  videoElement: HTMLVideoElement,
  dialect: ArabicDialect,
): string {
  if (videoElement.readyState < 2 || videoElement.videoWidth === 0) {
    throw new Error('الكاميرا لسه بتفتح، جرب بعد ثانية.');
  }

  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 48;
  const ctx = canvas.getContext('2d', {willReadFrequently: true});
  if (!ctx) {
    throw new Error('تعذر فحص اللون والإضاءة.');
  }

  ctx.drawImage(videoElement, 0, 0, 64, 48);
  const fullData = ctx.getImageData(0, 0, 64, 48).data;

  // Overall frame brightness
  let totalLuma = 0;
  for (let i = 0; i < fullData.length; i += 4) {
    totalLuma += 0.299 * fullData[i] + 0.587 * fullData[i + 1] + 0.114 * fullData[i + 2];
  }
  const avgLuma = totalLuma / (fullData.length / 4);

  // Center 20x16 ROI average color
  const centerData = ctx.getImageData(22, 16, 20, 16).data;
  let rSum = 0;
  let gSum = 0;
  let bSum = 0;
  const pxCount = centerData.length / 4;
  for (let i = 0; i < centerData.length; i += 4) {
    rSum += centerData[i];
    gSum += centerData[i + 1];
    bSum += centerData[i + 2];
  }

  const colorAr = classifyColorAr(rSum / pxCount, gSum / pxCount, bSum / pxCount);

  if (dialect === 'sa') {
    const light =
      avgLuma < 32
        ? 'الإضاءة مطفية أو ضعيفة مرة'
        : avgLuma < 95
          ? 'الإضاءة متوسطة'
          : 'النور شغال والإضاءة قوية';
    return `اللون اللي قدام الكاميرا تقريباً ${colorAr}، و${light}.`;
  }
  if (dialect === 'lb') {
    const light =
      avgLuma < 32
        ? 'الضو مطفي أو خفيف كتير'
        : avgLuma < 95
          ? 'الضو متوسط'
          : 'الضو شغال والإضاءة منيحة';
    return `اللون اللي قدام الكاميرا تقريباً ${colorAr}، و${light}.`;
  }
  if (dialect === 'ma') {
    const light =
      avgLuma < 32
        ? 'الضو طافي ولا قليل بزاف'
        : avgLuma < 95
          ? 'الإضاءة متوسطة'
          : 'الضو شاعل والإضاءة مزيانة';
    return `اللون اللي قدام الكاميرا تقريباً ${colorAr}، و${light}.`;
  }
  if (dialect === 'msa') {
    const light =
      avgLuma < 32
        ? 'الإضاءة منخفضة جداً أو مغلقة'
        : avgLuma < 95
          ? 'الإضاءة متوسطة'
          : 'الإضاءة جيدة ومفتوحة';
    return `اللون أمام الكاميرا هو ${colorAr}، و${light}.`;
  }

  const lightEg =
    avgLuma < 32
      ? 'النور مطفي أو الإضاءة ضعيفة قوي'
      : avgLuma < 95
        ? 'الإضاءة متوسطة'
        : 'النور شغال والإضاءة كويسة';
  return `اللون اللي قدام الكاميرا ${colorAr}، و${lightEg}.`;
}

export function getCurrentLocationUrl(): Promise<{lat: number; lng: number; mapsUrl: string}> {
  return new Promise((resolve, reject) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      reject(new Error('تحديد الموقع غير مدعوم في هذا الجهاز.'));
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        resolve({
          lat,
          lng,
          mapsUrl: `https://maps.google.com/?q=${lat},${lng}`,
        });
      },
      () => {
        reject(new Error('معرفتش أحدد موقعك، اتأكد إن الـ GPS وميزة الموقع مسموح بيهم.'));
      },
      {enableHighAccuracy: true, timeout: 9000, maximumAge: 15000},
    );
  });
}
