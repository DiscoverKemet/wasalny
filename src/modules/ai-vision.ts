import type * as cocoSsd from '@tensorflow-models/coco-ssd';
import {getDialectCopy, type ArabicDialect} from './dialect-voices';

export type HorizontalDirection = 'يمين' | 'يسار' | 'أمامك';
export type ProximityLevel = 'close' | 'medium' | 'far';

export interface DetectedObject {
  labelEn: string;
  labelAr: string;
  score: number;
  direction: HorizontalDirection;
  proximity: ProximityLevel;
  areaRatio: number;
  bbox: [number, number, number, number];
}

export interface SceneAnalysis {
  objects: DetectedObject[];
  summaryAr: string;
  hasCloseObstacle: boolean;
  isApproachingFast: boolean;
  isLowLight: boolean;
  signature: string;
  shouldAnnounce: boolean;
}

const COCO_ARABIC_LABELS: Record<string, string> = {
  person: 'شخص',
  bicycle: 'دراجة',
  car: 'سيارة',
  motorcycle: 'دراجة نارية',
  airplane: 'طائرة',
  bus: 'حافلة',
  train: 'قطار',
  truck: 'شاحنة',
  boat: 'قارب',
  'traffic light': 'إشارة مرور',
  'fire hydrant': 'صنبور إطفاء',
  'stop sign': 'لافتة توقف',
  'parking meter': 'عداد انتظار',
  bench: 'مقعد',
  bird: 'طائر',
  cat: 'قطة',
  dog: 'كلب',
  horse: 'حصان',
  sheep: 'خروف',
  cow: 'بقرة',
  elephant: 'فيل',
  bear: 'دب',
  zebra: 'حمار وحشي',
  giraffe: 'زرافة',
  backpack: 'حقيبة ظهر',
  umbrella: 'مظلة',
  handbag: 'حقيبة يد',
  tie: 'ربطة عنق',
  suitcase: 'حقيبة سفر',
  frisbee: 'قرص طائر',
  skis: 'زلاجات',
  snowboard: 'لوح تزلج',
  'sports ball': 'كرة',
  kite: 'طائرة ورقية',
  'baseball bat': 'مضرب',
  'baseball glove': 'قفاز',
  skateboard: 'لوح تزلج',
  surfboard: 'لوح ركوب أمواج',
  'tennis racket': 'مضرب تنس',
  bottle: 'زجاجة',
  'wine glass': 'كوب زجاجي',
  cup: 'كوب',
  fork: 'شوكة',
  knife: 'سكين',
  spoon: 'ملعقة',
  bowl: 'وعاء',
  banana: 'موزة',
  apple: 'تفاحة',
  sandwich: 'شطيرة',
  orange: 'برتقالة',
  broccoli: 'بروكلي',
  carrot: 'جزر',
  'hot dog': 'ساندويتش',
  pizza: 'بيتزا',
  donut: 'دونات',
  cake: 'كعكة',
  chair: 'كرسي',
  couch: 'أريكة',
  'potted plant': 'نبات منزلي',
  bed: 'سرير',
  'dining table': 'طاولة',
  toilet: 'مرحاض',
  tv: 'تلفاز',
  laptop: 'حاسوب محمول',
  mouse: 'فأرة حاسوب',
  remote: 'جهاز تحكم',
  keyboard: 'لوحة مفاتيح',
  'cell phone': 'هاتف محمول',
  microwave: 'ميكروويف',
  oven: 'فرن',
  toaster: 'محمصة',
  sink: 'حوض',
  refrigerator: 'ثلاجة',
  book: 'كتاب',
  clock: 'ساعة',
  vase: 'مزهرية',
  scissors: 'مقص',
  'teddy bear': 'دمية',
  'hair drier': 'مجفف شعر',
  toothbrush: 'فرشاة أسنان',
};

let loadedModel: cocoSsd.ObjectDetection | null = null;
let modelLoadingPromise: Promise<cocoSsd.ObjectDetection> | null = null;
let lightSampleCanvas: HTMLCanvasElement | null = null;

async function initTfBackend(): Promise<void> {
  try {
    const tf = await import('@tensorflow/tfjs');
    await tf.ready();
    if (tf.getBackend() !== 'webgl') {
      await tf.setBackend('webgl');
      await tf.ready();
    }
  } catch {
    // Fallback cleanly to default CPU backend if WebGL is unavailable
  }
}

export async function ensureVisionModel(): Promise<cocoSsd.ObjectDetection> {
  if (loadedModel) return loadedModel;
  if (!modelLoadingPromise) {
    modelLoadingPromise = initTfBackend()
      .then(async () => {
        const coco = await import('@tensorflow-models/coco-ssd');
        try {
          return await coco.load({base: 'mobilenet_v2'});
        } catch {
          return await coco.load({base: 'lite_mobilenet_v2'});
        }
      })
      .then((model) => {
        loadedModel = model;
        return model;
      })
      .catch((err) => {
        modelLoadingPromise = null;
        throw err;
      });
  }
  return modelLoadingPromise;
}

export function isVisionModelReady(): boolean {
  return loadedModel !== null;
}

export async function startRearCamera(videoElement: HTMLVideoElement): Promise<MediaStream> {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    throw new Error('الكاميرا غير مدعومة في هذا المتصفح.');
  }

  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      video: {
        facingMode: {ideal: 'environment'},
        width: {ideal: 1280},
        height: {ideal: 720},
      },
      audio: false,
    });
  } catch {
    stream = await navigator.mediaDevices.getUserMedia({
      video: true,
      audio: false,
    });
  }

  videoElement.srcObject = stream;
  await videoElement.play();
  return stream;
}

export async function setCameraTorch(stream: MediaStream | null, enabled: boolean): Promise<boolean> {
  if (!stream) return false;
  const videoTrack = stream.getVideoTracks()[0];
  if (!videoTrack) return false;

  try {
    const capabilities = videoTrack.getCapabilities?.() as {torch?: boolean} | undefined;
    if (capabilities && capabilities.torch === false) {
      return false;
    }
    await videoTrack.applyConstraints({
      advanced: [{torch: enabled} as MediaTrackConstraintSet],
    });
    return true;
  } catch {
    return false;
  }
}

export function stopCameraStream(stream: MediaStream | null, videoElement: HTMLVideoElement | null): void {
  if (stream) {
    stream.getTracks().forEach((track) => track.stop());
  }
  if (videoElement) {
    videoElement.srcObject = null;
  }
}

function sampleBrightness(videoElement: HTMLVideoElement): number {
  if (videoElement.readyState < 2 || videoElement.videoWidth === 0) return 128;
  if (!lightSampleCanvas) {
    lightSampleCanvas = document.createElement('canvas');
    lightSampleCanvas.width = 32;
    lightSampleCanvas.height = 24;
  }
  const ctx = lightSampleCanvas.getContext('2d', {willReadFrequently: true});
  if (!ctx) return 128;
  ctx.drawImage(videoElement, 0, 0, 32, 24);
  const data = ctx.getImageData(0, 0, 32, 24).data;
  let total = 0;
  for (let i = 0; i < data.length; i += 4) {
    total += 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
  }
  return total / (data.length / 4);
}

function getDirection(centerX: number, frameWidth: number): HorizontalDirection {
  const ratio = centerX / Math.max(1, frameWidth);
  if (ratio < 0.34) return 'يسار';
  if (ratio > 0.66) return 'يمين';
  return 'أمامك';
}

function getProximity(
  bboxWidth: number,
  bboxHeight: number,
  frameWidth: number,
  frameHeight: number,
): {proximity: ProximityLevel; areaRatio: number} {
  const frameArea = Math.max(1, frameWidth * frameHeight);
  const areaRatio = (bboxWidth * bboxHeight) / frameArea;
  const heightRatio = bboxHeight / Math.max(1, frameHeight);

  if (areaRatio >= 0.22 || heightRatio >= 0.6) {
    return {proximity: 'close', areaRatio};
  }
  if (areaRatio >= 0.055 || heightRatio >= 0.28) {
    return {proximity: 'medium', areaRatio};
  }
  return {proximity: 'far', areaRatio};
}

function formatDirectionPhrase(direction: HorizontalDirection, dialect: ArabicDialect): string {
  const copy = getDialectCopy(dialect);
  if (direction === 'يسار') return copy.dirLeft;
  if (direction === 'يمين') return copy.dirRight;
  return copy.dirAhead;
}

function formatProximityPhrase(proximity: ProximityLevel, dialect: ArabicDialect): string {
  const copy = getDialectCopy(dialect);
  if (proximity === 'close') return copy.proxClose;
  if (proximity === 'medium') return copy.proxMedium;
  return copy.proxFar;
}

export class SceneTracker {
  private lastSignature = '';
  private lastAnnouncedAt = 0;
  private prevTopArea = 0;
  private prevTopLabel = '';
  private lastLowLightWarnAt = 0;

  public reset(): void {
    this.lastSignature = '';
    this.lastAnnouncedAt = 0;
    this.prevTopArea = 0;
    this.prevTopLabel = '';
    this.lastLowLightWarnAt = 0;
  }

  public async analyzeFrame(
    videoElement: HTMLVideoElement,
    announceIntervalMs = 4500,
    forceAnnounce = false,
    dialect: ArabicDialect = 'eg',
  ): Promise<SceneAnalysis> {
    const copy = getDialectCopy(dialect);
    if (videoElement.readyState < 2 || videoElement.videoWidth === 0) {
      return {
        objects: [],
        summaryAr: 'الكاميرا قيد التحضير...',
        hasCloseObstacle: false,
        isApproachingFast: false,
        isLowLight: false,
        signature: '',
        shouldAnnounce: false,
      };
    }

    const avgBrightness = sampleBrightness(videoElement);
    const isLowLight = avgBrightness < 26;

    const model = await ensureVisionModel();
    const predictions = await model.detect(videoElement, 7, 0.5);

    const frameW = videoElement.videoWidth;
    const frameH = videoElement.videoHeight;

    const objects: DetectedObject[] = predictions.map((pred) => {
      const [x, y, w, h] = pred.bbox;
      const centerX = x + w / 2;
      const direction = getDirection(centerX, frameW);
      const {proximity, areaRatio} = getProximity(w, h, frameW, frameH);
      const labelAr = COCO_ARABIC_LABELS[pred.class] ?? pred.class;

      return {
        labelEn: pred.class,
        labelAr,
        score: pred.score,
        direction,
        proximity,
        areaRatio,
        bbox: [x, y, w, h],
      };
    });

    objects.sort((a, b) => {
      const rank = {close: 3, medium: 2, far: 1};
      if (rank[b.proximity] !== rank[a.proximity]) {
        return rank[b.proximity] - rank[a.proximity];
      }
      return b.score - a.score;
    });

    const now = Date.now();

    if (objects.length === 0) {
      this.prevTopArea = 0;
      this.prevTopLabel = '';

      if (isLowLight && (forceAnnounce || now - this.lastLowLightWarnAt > 12000)) {
        this.lastLowLightWarnAt = now;
        return {
          objects: [],
          summaryAr: copy.lowLightWarning,
          hasCloseObstacle: false,
          isApproachingFast: false,
          isLowLight: true,
          signature: 'low_light',
          shouldAnnounce: true,
        };
      }

      const emptySig = 'clear';
      const shouldAnnounce =
        forceAnnounce ||
        (this.lastSignature !== emptySig && now - this.lastAnnouncedAt >= announceIntervalMs);

      if (shouldAnnounce) {
        this.lastSignature = emptySig;
        this.lastAnnouncedAt = now;
      }

      return {
        objects: [],
        summaryAr: copy.clearPath,
        hasCloseObstacle: false,
        isApproachingFast: false,
        isLowLight,
        signature: emptySig,
        shouldAnnounce,
      };
    }

    const topObjects = objects.slice(0, 3);
    const primary = topObjects[0];
    const hasCloseObstacle = topObjects.some((o) => o.proximity === 'close');

    // Quick-witted approach reflex: detect rapid object expansion
    const isApproachingFast =
      this.prevTopLabel === primary.labelEn &&
      this.prevTopArea > 0.03 &&
      primary.areaRatio > this.prevTopArea * 1.38 &&
      primary.proximity !== 'far';

    this.prevTopLabel = primary.labelEn;
    this.prevTopArea = primary.areaRatio;

    const descriptions = topObjects.map(
      (obj) =>
        `${obj.labelAr} ${formatProximityPhrase(obj.proximity, dialect)} ${formatDirectionPhrase(obj.direction, dialect)}`,
    );

    let summaryAr = '';
    if (isApproachingFast) {
      summaryAr = copy.approachingWarning(
        primary.labelAr,
        formatDirectionPhrase(primary.direction, dialect),
      );
    } else if (hasCloseObstacle) {
      summaryAr = `${copy.closeObstaclePrefix} ${descriptions.join('، و')}.`;
    } else {
      summaryAr = `${copy.aheadPrefix} ${descriptions.join('، و')}.`;
    }

    const signature = topObjects
      .map((o) => `${o.labelEn}:${o.direction}:${o.proximity}`)
      .join('|');

    const elapsed = now - this.lastAnnouncedAt;
    const sceneChanged = signature !== this.lastSignature;

    const shouldAnnounce =
      forceAnnounce ||
      isApproachingFast ||
      (hasCloseObstacle && (sceneChanged || elapsed >= Math.min(2400, announceIntervalMs))) ||
      (sceneChanged && elapsed >= 1200) ||
      elapsed >= announceIntervalMs;

    if (shouldAnnounce) {
      this.lastSignature = signature;
      this.lastAnnouncedAt = now;
    }

    return {
      objects,
      summaryAr,
      hasCloseObstacle,
      isApproachingFast,
      isLowLight,
      signature,
      shouldAnnounce,
    };
  }
}
