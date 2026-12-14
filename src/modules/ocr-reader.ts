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

  const maxDim = 1440;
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
  if (typeof navigator !== 'undefined' && navigator.onLine) {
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
      // Fallback cleanly to local Tesseract OCR if AI endpoint is unavailable
    }
  }

  // 2. Offline Fallback: Local Tesseract OCR (Arabic + English)
  const worker = await ensureOCRWorker();
  const frameCanvas = captureEnhancedFrame(videoElement);
  const {data} = await worker.recognize(frameCanvas);

  const cleaned = sanitizeText(data.text ?? '', 500)
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.length >= 2)
    .join(' ');

  if (!cleaned || cleaned.length < 2) {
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
