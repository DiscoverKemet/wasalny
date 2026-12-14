import type {Worker} from 'tesseract.js';
import {getDialectCopy, type ArabicDialect} from './dialect-voices';
import {analyzeWithServerVision} from './smart-tools';
import {sanitizeText} from './storage';

let ocrWorker: Worker | null = null;
let workerInitPromise: Promise<Worker> | null = null;

export async function ensureOCRWorker(): Promise<Worker> {
  if (ocrWorker) return ocrWorker;
  if (!workerInitPromise) {
    workerInitPromise = import('tesseract.js')
      .then(({createWorker}) => createWorker('ara+eng'))
      .then((worker) => {
        ocrWorker = worker;
        return worker;
      })
      .catch((err) => {
        workerInitPromise = null;
        throw err;
      });
  }
  return workerInitPromise;
}

export function isOCRWorkerReady(): boolean {
  return ocrWorker !== null;
}

/**
 * Captures a high-resolution frame from the camera with mild contrast enhancement
 * for offline OCR fallback.
 */
function captureEnhancedFrame(videoElement: HTMLVideoElement): HTMLCanvasElement {
  const width = videoElement.videoWidth || 1280;
  const height = videoElement.videoHeight || 720;

  const maxDim = 1280;
  const scale = Math.min(1, maxDim / Math.max(width, height));
  const targetW = Math.round(width * scale);
  const targetH = Math.round(height * scale);

  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  ctx.filter = 'contrast(1.18)';
  ctx.drawImage(videoElement, 0, 0, targetW, targetH);
  return canvas;
}

/**
 * Filters out garbled low-confidence Tesseract tokens (isolated single letters,
 * mixed-case OCR noise like "ewctE rf RR UEF") so blind users never hear nonsense.
 */
function extractCleanReadableOcrText(rawText: string, confidence: number): string {
  if (confidence < 56) return '';

  const sanitized = sanitizeText(rawText, 600);
  if (!sanitized) return '';

  const tokens = sanitized
    .split(/\s+/)
    .map((t) => t.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, ''))
    .filter(Boolean);

  if (tokens.length === 0) return '';

  let validTokens: string[] = [];
  let gibberishCount = 0;

  for (const tok of tokens) {
    // Reject single stray letters unless numeric
    if (tok.length === 1 && !/^\d$/.test(tok)) {
      gibberishCount += 1;
      continue;
    }

    // Reject erratic internal mixed-case English noise (e.g. ewctE, EhE, IJt)
    const isMixedCaseNoise = /[a-z][A-Z]/.test(tok) && tok.length <= 6;
    if (isMixedCaseNoise) {
      gibberishCount += 1;
      continue;
    }

    // Reject long Latin consonant-only chunks without vowels (not real words)
    if (/^[A-Za-z]{3,}$/.test(tok) && !/[aeiouyAEIOUY]/.test(tok)) {
      gibberishCount += 1;
      continue;
    }

    // Keep meaningful Arabic words (>= 2 chars), numbers (>= 2 digits), or real words
    const hasArabic = /[\u0600-\u06FF]/.test(tok);
    const hasLatin = /[A-Za-z]/.test(tok);
    if (hasArabic && hasLatin) {
      gibberishCount += 1;
      continue;
    }

    if (tok.length >= 2) {
      validTokens.push(tok);
    }
  }

  // If more than 40% of recognized tokens were noise, frame is unreadable
  if (gibberishCount > validTokens.length || validTokens.length < 2) {
    // Allow a single clear >=4 char word or >=2 digit number if zero noise
    if (gibberishCount === 0 && validTokens.length === 1 && validTokens[0].length >= 4) {
      return validTokens[0];
    }
    return '';
  }

  const meaningfulCount = validTokens.filter((t) => t.length >= 3).length;
  if (meaningfulCount === 0) return '';

  return validTokens.join(' ');
}

export interface OCRResult {
  text: string;
  spokenMessageAr: string;
  hasText: boolean;
}

export async function readTextFromVideo(
  videoElement: HTMLVideoElement,
  dialect: ArabicDialect = 'eg',
): Promise<OCRResult> {
  const copy = getDialectCopy(dialect);

  if (videoElement.readyState < 2 || videoElement.videoWidth === 0) {
    return {
      text: '',
      spokenMessageAr: copy.cameraNotReady,
      hasText: false,
    };
  }

  // 1. Primary: Multilingual AI Vision reading across all world languages when online
  const isOnline = typeof navigator !== 'undefined' && navigator.onLine;
  if (isOnline) {
    try {
      const aiText = await analyzeWithServerVision(videoElement, 'ocr', dialect);
      if (aiText && aiText.trim().length >= 2) {
        return {
          text: aiText.trim(),
          spokenMessageAr: aiText.trim(),
          hasText: true,
        };
      }
    } catch {
      // Fall through carefully to strictly-validated local OCR
    }
  }

  // 2. Offline / Backup: Local Tesseract OCR with strict confidence + anti-gibberish gate
  const worker = await ensureOCRWorker();
  const frameCanvas = captureEnhancedFrame(videoElement);
  const {data} = await worker.recognize(frameCanvas);

  const cleaned = extractCleanReadableOcrText(data.text ?? '', data.confidence ?? 0);

  if (!cleaned) {
    return {
      text: '',
      spokenMessageAr: copy.ocrNoText,
      hasText: false,
    };
  }

  return {
    text: cleaned,
    spokenMessageAr: `${copy.ocrResultPrefix} ${cleaned}`,
    hasText: true,
  };
}
