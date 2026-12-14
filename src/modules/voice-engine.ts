import {
  ARABIC_DIALECTS,
  getDialectDefinition,
  VOICE_PERSONAS,
  type ArabicDialect,
  type VoicePersonaId,
} from './dialect-voices';
import {normalizeArabicForMatch, sanitizePhone, sanitizeText} from './storage';

export type VoiceCommandType =
  | 'describe'
  | 'read_ocr'
  | 'identify_money'
  | 'read_medicine'
  | 'detect_color_light'
  | 'emergency_sos'
  | 'start_live'
  | 'stop'
  | 'call_contact'
  | 'sms_contact'
  | 'whatsapp_contact'
  | 'save_contact'
  | 'save_face'
  | 'recognize_face'
  | 'change_name'
  | 'change_dialect'
  | 'change_voice'
  | 'torch_on'
  | 'torch_off'
  | 'speed_up'
  | 'speed_down'
  | 'open_contacts'
  | 'open_settings'
  | 'open_chat'
  | 'close_modal'
  | 'preload_offline'
  | 'help'
  | 'unknown';

export interface ParsedVoiceCommand {
  type: VoiceCommandType;
  targetQuery?: string;
  phoneNumber?: string;
  dialect?: ArabicDialect;
  voiceName?: VoicePersonaId;
  rawTranscript: string;
}

export interface OnboardingVoiceIntent {
  dialect?: ArabicDialect;
  voiceName?: VoicePersonaId;
  userName?: string;
}

interface SpeechRecognitionAlternativeLike {
  transcript: string;
  confidence: number;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike extends Event {
  resultIndex?: number;
  results: {
    length: number;
    [index: number]: SpeechRecognitionResultLike;
  };
}

interface SpeechRecognitionErrorEventLike extends Event {
  error: string;
}

interface SpeechRecognitionInstance extends EventTarget {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  maxAlternatives: number;
  start(): void;
  stop(): void;
  abort(): void;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
}

type SpeechRecognitionConstructor = new () => SpeechRecognitionInstance;

function getSpeechRecognitionCtor(): SpeechRecognitionConstructor | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionConstructor;
    webkitSpeechRecognition?: SpeechRecognitionConstructor;
  };
  return win.SpeechRecognition ?? win.webkitSpeechRecognition ?? null;
}

function convertSpokenArabicNumberWords(text: string): string {
  const wordToDigit: Record<string, string> = {
    صفر: '0',
    زيرو: '0',
    واحد: '1',
    اتنين: '2',
    اثنين: '2',
    تلاته: '3',
    ثلاثه: '3',
    اربعه: '4',
    خمسه: '5',
    سته: '6',
    سبعه: '7',
    تمانيه: '8',
    ثمانيه: '8',
    تسعه: '9',
  };
  let out = text;
  for (const [word, digit] of Object.entries(wordToDigit)) {
    out = out.replace(new RegExp(`\\b${word}\\b`, 'g'), digit);
  }
  return out;
}

function base64ToArrayBuffer(base64: string): ArrayBuffer {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

function detectDialectMention(norm: string): ArabicDialect | undefined {
  for (const d of ARABIC_DIALECTS) {
    if (d.aliases.some((alias) => norm.includes(alias))) {
      return d.id;
    }
  }
  return undefined;
}

function detectVoiceMention(norm: string): VoicePersonaId | undefined {
  for (const v of VOICE_PERSONAS) {
    if (v.aliases.some((alias) => norm.includes(alias))) {
      return v.id;
    }
  }
  return undefined;
}

export function isVisualQuestionTranscript(rawTranscript: string): boolean {
  const norm = normalizeArabicForMatch(rawTranscript);
  if (!norm) return false;
  return [
    'صوره',
    'حقيقي',
    'حقيقه',
    'بجد',
    'شاشه',
    'موبايل',
    'تلفزيون',
    'كمبيوتر',
    'قدامي',
    'امامي',
    'شايف',
    'بص',
    'شوف',
    'وريني',
    'لون',
    'لونه',
    'شكل',
    'شكله',
    'مكتوب',
    'الورقه',
    'الكلام',
    'اقرا',
    'ده ايه',
    'دي ايه',
    'اللي قدامي',
    'في ايدي',
    'فوق',
    'تحت',
    'يمين',
    'شمال',
    'يسار',
    'كم',
    'كام',
    'دوا',
    'علبه',
    'فلوس',
  ].some((k) => norm.includes(k));
}

function formatTextForSpeech(rawText: string): string {
  if (typeof rawText !== 'string') return '';
  return rawText
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/[«»"“”*#_~|`]/g, '')
    .replace(/\s*\.\.\.+\s*/g, '، ')
    .replace(/[•·]/g, '، ')
    .replace(/(\d+)\s*[%٪]/g, '$1 في المئة')
    .replace(/ج\.م/g, 'جنيه مصري')
    .replace(/ر\.س/g, 'ريال سعودي')
    .replace(/د\.إ/g, 'درهم إماراتي')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 1200);
}

function splitSpeechChunks(text: string, maxChunkLen = 340): string[] {
  if (text.length <= maxChunkLen) return [text];

  const chunks: string[] = [];
  let remaining = text;

  while (remaining.length > maxChunkLen) {
    const slice = remaining.slice(0, maxChunkLen);
    let splitIdx = -1;
    for (const sep of ['. ', '؟ ', '! ', '، ', ', ', '; ', ' ']) {
      const idx = slice.lastIndexOf(sep);
      if (idx > Math.floor(maxChunkLen * 0.45)) {
        splitIdx = idx + sep.length;
        break;
      }
    }
    if (splitIdx <= 0) {
      splitIdx = maxChunkLen;
    }
    const piece = remaining.slice(0, splitIdx).trim();
    if (piece) chunks.push(piece);
    remaining = remaining.slice(splitIdx).trim();
  }

  if (remaining) chunks.push(remaining);
  return chunks;
}

class VoiceEngine {
  private activeRecognition: SpeechRecognitionInstance | null = null;
  private cachedArabicVoice: SpeechSynthesisVoice | null = null;
  private isSpeakingFlag = false;
  private continuousWanted = false;
  private continuousCallbacks: {
    onCommand: (cmd: ParsedVoiceCommand) => void;
    onListeningChange: (listening: boolean) => void;
    onError: (msg: string) => void;
  } | null = null;
  private restartTimer: number | null = null;

  private activeDialect: ArabicDialect = 'eg';
  private activeVoiceName: VoicePersonaId = 'Auto';
  private customSosPhrase = 'نجدة';
  private activeAudio: HTMLAudioElement | null = null;
  private activeBlobUrl: string | null = null;
  private activeSourceNode: AudioBufferSourceNode | null = null;
  private audioCtx: AudioContext | null = null;
  private activeAbortController: AbortController | null = null;
  private speechToken = 0;
  private audioCache = new Map<string, {buffer: ArrayBuffer; mimeType: string}>();
  private audioUnlocked = false;
  private pendingBlockedReplay: (() => void) | null = null;
  private unlockListenerBound = false;

  constructor() {
    this.setupAudioUnlockListener();
  }

  private getAudioContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (this.audioCtx) return this.audioCtx;
    const Ctor =
      window.AudioContext ??
      (window as unknown as {webkitAudioContext?: typeof AudioContext}).webkitAudioContext;
    if (!Ctor) return null;
    try {
      this.audioCtx = new Ctor();
      return this.audioCtx;
    } catch {
      return null;
    }
  }

  private tryUnlockAudio(): void {
    const ctx = this.getAudioContext();
    if (ctx) {
      if (ctx.state === 'suspended') {
        void ctx.resume().catch(() => {});
      }
      if (!this.audioUnlocked) {
        try {
          const silent = ctx.createBuffer(1, 1, 22050);
          const src = ctx.createBufferSource();
          src.buffer = silent;
          src.connect(ctx.destination);
          src.start(0);
        } catch {
          // ignore silent unlock errors
        }
      }
    }
    this.audioUnlocked = true;
    if (this.pendingBlockedReplay) {
      const replay = this.pendingBlockedReplay;
      this.pendingBlockedReplay = null;
      replay();
    }
  }

  private setupAudioUnlockListener(): void {
    if (typeof window === 'undefined' || this.unlockListenerBound) return;
    this.unlockListenerBound = true;

    const unlock = () => {
      this.tryUnlockAudio();
    };

    window.addEventListener('pointerdown', unlock, {capture: true, passive: true});
    window.addEventListener('touchstart', unlock, {capture: true, passive: true});
    window.addEventListener('keydown', unlock, {capture: true, passive: true});
    window.addEventListener('click', unlock, {capture: true, passive: true});
  }

  public setVoiceConfig(
    dialect: ArabicDialect,
    voiceName: VoicePersonaId,
    customSosPhrase?: string,
  ): void {
    this.activeDialect = dialect;
    this.activeVoiceName = voiceName;
    if (typeof customSosPhrase === 'string') {
      this.customSosPhrase = sanitizeText(customSosPhrase, 40) || 'نجدة';
    }
    this.cachedArabicVoice = null;
  }

  public isSpeechSynthesisSupported(): boolean {
    return typeof window !== 'undefined' && 'speechSynthesis' in window;
  }

  public isSpeechRecognitionSupported(): boolean {
    return getSpeechRecognitionCtor() !== null;
  }

  public isContinuousActive(): boolean {
    return (
      this.continuousWanted &&
      Boolean(this.activeRecognition || this.isSpeakingFlag || this.restartTimer !== null)
    );
  }

  public extractOnboardingIntent(rawTranscript: string): OnboardingVoiceIntent {
    const clean = sanitizeText(rawTranscript, 120);
    const norm = normalizeArabicForMatch(clean);
    if (!norm) return {};

    const dialect = detectDialectMention(norm);
    const voiceName = detectVoiceMention(norm);

    let stripped = norm;
    const fillerWords = [
      'انا',
      'اسمي',
      'اللهجه',
      'لهجه',
      'لهجتي',
      'اتكلم',
      'خليه',
      'خليها',
      'اختار',
      'عايز',
      'ابغى',
      'بدي',
      'بغيت',
      'الصوت',
      'صوت',
      'بصوت',
      'و',
    ];
    for (const d of ARABIC_DIALECTS) {
      for (const alias of d.aliases) {
        stripped = stripped.replace(new RegExp(`\\b${alias}\\b`, 'g'), ' ');
      }
    }
    for (const v of VOICE_PERSONAS) {
      for (const alias of v.aliases) {
        stripped = stripped.replace(new RegExp(`\\b${alias}\\b`, 'g'), ' ');
      }
    }
    for (const w of fillerWords) {
      stripped = stripped.replace(new RegExp(`\\b${w}\\b`, 'g'), ' ');
    }
    stripped = sanitizeText(stripped, 30);

    return {
      dialect,
      voiceName,
      userName: stripped.length >= 2 ? stripped : undefined,
    };
  }

  private resolveArabicVoice(): SpeechSynthesisVoice | null {
    if (!this.isSpeechSynthesisSupported()) return null;
    const voices = window.speechSynthesis.getVoices();
    if (!voices.length) return this.cachedArabicVoice;

    const dialectDef = getDialectDefinition(this.activeDialect);
    const preferredLangs = [dialectDef.recognitionLang, 'ar-EG', 'ar-SA', 'ar-AE', 'ar-JO', 'ar'];
    for (const lang of preferredLangs) {
      const match = voices.find((v) => v.lang.toLowerCase().startsWith(lang.toLowerCase()));
      if (match) {
        this.cachedArabicVoice = match;
        return match;
      }
    }

    const anyArabic = voices.find((v) => v.lang.toLowerCase().includes('ar'));
    if (anyArabic) {
      this.cachedArabicVoice = anyArabic;
      return anyArabic;
    }
    return null;
  }

  private speakWithBrowserFallback(
    text: string,
    rate: number,
    token: number,
    finish: () => void,
  ): void {
    if (token !== this.speechToken || !this.isSpeechSynthesisSupported()) {
      finish();
      return;
    }

    try {
      window.speechSynthesis.cancel();
      if (window.speechSynthesis.paused) {
        window.speechSynthesis.resume();
      }
    } catch {
      // ignore synthesis reset errors
    }

    const utterance = new SpeechSynthesisUtterance(text);
    const voice = this.resolveArabicVoice();
    const dialectDef = getDialectDefinition(this.activeDialect);

    if (voice) {
      utterance.voice = voice;
      utterance.lang = voice.lang;
    } else {
      utterance.lang = dialectDef.recognitionLang;
    }
    utterance.rate = Math.min(1.4, Math.max(0.75, rate));
    utterance.pitch = 1.0;
    utterance.volume = 1.0;

    utterance.onend = finish;
    utterance.onerror = finish;

    window.speechSynthesis.speak(utterance);

    window.setTimeout(() => {
      if (token === this.speechToken && !window.speechSynthesis.speaking) {
        finish();
      }
    }, 15000);
  }

  private async fetchNeuralTtsAudio(
    text: string,
    dialect: ArabicDialect,
    voiceName: VoicePersonaId,
    outerSignal: AbortSignal,
  ): Promise<{buffer: ArrayBuffer; mimeType: string} | null> {
    const cacheKey = `${dialect}:${voiceName}:${text}`;
    const cached = this.audioCache.get(cacheKey);
    if (cached) return cached;

    for (let attempt = 0; attempt < 2; attempt += 1) {
      if (outerSignal.aborted) return null;

      const reqController = new AbortController();
      const onOuterAbort = () => reqController.abort();
      outerSignal.addEventListener('abort', onOuterAbort, {once: true});
      const timeoutId = window.setTimeout(() => reqController.abort(), 24000);

      try {
        const res = await fetch('/api/tts', {
          method: 'POST',
          headers: {'Content-Type': 'application/json'},
          body: JSON.stringify({
            text,
            dialect,
            voiceName: voiceName === 'Auto' ? 'Zephyr' : voiceName,
            preferGemini: voiceName !== 'Auto',
          }),
          signal: reqController.signal,
        });

        if (!res.ok) {
          if (res.status === 503 || res.status === 400 || res.status === 405) {
            return null;
          }
          if (res.status === 502) {
            const errText = await res.text().catch(() => '');
            if (errText.includes('not configured')) {
              return null;
            }
          }
          continue;
        }
        const contentType = res.headers.get('content-type') ?? '';
        if (!contentType.includes('application/json')) {
          return null;
        }
        const data = (await res.json()) as {audioBase64?: string; mimeType?: string};
        if (!data.audioBase64) continue;

        const payload = {
          buffer: base64ToArrayBuffer(data.audioBase64),
          mimeType: data.mimeType ?? 'audio/mpeg',
        };
        if (this.audioCache.size > 48) {
          const oldestKey = this.audioCache.keys().next().value;
          if (oldestKey) {
            this.audioCache.delete(oldestKey);
          }
        }
        this.audioCache.set(cacheKey, payload);
        return payload;
      } catch {
        if (outerSignal.aborted) return null;
      } finally {
        window.clearTimeout(timeoutId);
        outerSignal.removeEventListener('abort', onOuterAbort);
      }
    }

    return null;
  }

  private cleanupActivePlayback(): void {
    if (this.activeSourceNode) {
      try {
        this.activeSourceNode.onended = null;
        this.activeSourceNode.stop();
        this.activeSourceNode.disconnect();
      } catch {
        // ignore
      }
      this.activeSourceNode = null;
    }
    if (this.activeAudio) {
      try {
        this.activeAudio.onended = null;
        this.activeAudio.onerror = null;
        this.activeAudio.pause();
        this.activeAudio.currentTime = 0;
      } catch {
        // ignore
      }
      this.activeAudio = null;
    }
    if (this.activeBlobUrl) {
      URL.revokeObjectURL(this.activeBlobUrl);
      this.activeBlobUrl = null;
    }
  }

  private async playAudioPayload(
    payload: {buffer: ArrayBuffer; mimeType: string},
    rate: number,
    token: number,
    onDone: () => void,
    onFatalError: () => void,
  ): Promise<void> {
    if (token !== this.speechToken) return;
    const clampedRate = Math.min(1.4, Math.max(0.75, rate));

    // 1. Prefer Web Audio AudioContext when unlocked (immune to async fetch gesture timeout)
    const ctx = this.getAudioContext();
    if (ctx) {
      if (ctx.state === 'suspended' && this.audioUnlocked) {
        try {
          await ctx.resume();
        } catch {
          // ignore resume failure
        }
      }

      if (token !== this.speechToken) return;

      if (ctx.state === 'running') {
        try {
          const decoded = await ctx.decodeAudioData(payload.buffer.slice(0));
          if (token !== this.speechToken) return;

          this.cleanupActivePlayback();
          const source = ctx.createBufferSource();
          source.buffer = decoded;
          source.playbackRate.value = clampedRate;
          source.connect(ctx.destination);
          this.activeSourceNode = source;
          source.onended = () => {
            if (this.activeSourceNode === source) {
              this.activeSourceNode = null;
            }
            onDone();
          };
          source.start(0);
          return;
        } catch {
          // Fall through to HTMLAudioElement if decodeAudioData cannot decode
        }
      }
    }

    if (token !== this.speechToken) return;

    // 2. HTMLAudioElement path (handles pre-gesture onboarding or fallback codec)
    try {
      this.cleanupActivePlayback();
      const blobUrl = URL.createObjectURL(new Blob([payload.buffer], {type: payload.mimeType}));
      const audio = new Audio(blobUrl);
      audio.volume = 1.0;
      audio.playbackRate = clampedRate;
      if ('preservesPitch' in audio) {
        (audio as HTMLAudioElement & {preservesPitch: boolean}).preservesPitch = true;
      }
      this.activeBlobUrl = blobUrl;
      this.activeAudio = audio;

      audio.onended = () => {
        if (this.activeAudio === audio) {
          this.cleanupActivePlayback();
        }
        onDone();
      };
      audio.onerror = () => {
        if (this.activeAudio === audio) {
          this.cleanupActivePlayback();
        }
        onFatalError();
      };

      const playPromise = audio.play();
      if (playPromise && typeof playPromise.then === 'function') {
        playPromise
          .then(() => {
            this.audioUnlocked = true;
          })
          .catch((err: unknown) => {
            const name = err instanceof Error ? err.name : '';
            if (name === 'NotAllowedError' && token === this.speechToken) {
              // Wait for next user tap/key so exact AI voice plays instead of robotic fallback
              this.pendingBlockedReplay = () => {
                if (token !== this.speechToken) return;
                void this.playAudioPayload(payload, rate, token, onDone, onFatalError);
              };
              return;
            }
            this.cleanupActivePlayback();
            onFatalError();
          });
      }
    } catch {
      this.cleanupActivePlayback();
      onFatalError();
    }
  }

  public speak(
    rawText: string,
    options: {
      rate?: number;
      interrupt?: boolean;
      dialect?: ArabicDialect;
      voiceName?: VoicePersonaId;
      onEnd?: () => void;
    } = {},
  ): void {
    const text = formatTextForSpeech(rawText);
    if (!text) {
      options.onEnd?.();
      return;
    }

    const {
      rate = 1.0,
      interrupt = true,
      dialect = this.activeDialect,
      voiceName = this.activeVoiceName,
      onEnd,
    } = options;

    this.tryUnlockAudio();

    if (interrupt) {
      this.stopSpeaking();
    }

    if (this.continuousWanted && this.activeRecognition) {
      try {
        this.activeRecognition.abort();
      } catch {
        // ignore
      }
      this.activeRecognition = null;
      this.continuousCallbacks?.onListeningChange(false);
    }

    const token = ++this.speechToken;
    this.isSpeakingFlag = true;
    let finished = false;

    const finish = () => {
      if (finished) return;
      finished = true;
      this.pendingBlockedReplay = null;
      if (token === this.speechToken) {
        this.isSpeakingFlag = false;
        this.cleanupActivePlayback();
      }
      onEnd?.();
      if (this.continuousWanted && token === this.speechToken) {
        this.scheduleContinuousRestart(320);
      }
    };

    const isOnline = typeof navigator === 'undefined' ? false : navigator.onLine;
    if (!isOnline) {
      this.speakWithBrowserFallback(text, rate, token, finish);
      return;
    }

    const controller = new AbortController();
    this.activeAbortController = controller;

    const chunks = splitSpeechChunks(text, 650);
    const inFlight = new Map<number, Promise<{buffer: ArrayBuffer; mimeType: string} | null>>();

    const getChunkAudio = (idx: number) => {
      let existing = inFlight.get(idx);
      if (!existing) {
        existing = this.fetchNeuralTtsAudio(chunks[idx], dialect, voiceName, controller.signal);
        inFlight.set(idx, existing);
      }
      return existing;
    };

    const playChunkIndex = (idx: number) => {
      if (token !== this.speechToken || finished) return;
      if (idx >= chunks.length) {
        finish();
        return;
      }

      void getChunkAudio(idx).then((payload) => {
        if (token !== this.speechToken || finished) return;
        if (!payload) {
          this.speakWithBrowserFallback(chunks.slice(idx).join(' '), rate, token, finish);
          return;
        }

        if (idx + 1 < chunks.length) {
          void getChunkAudio(idx + 1);
        }

        void this.playAudioPayload(
          payload,
          rate,
          token,
          () => playChunkIndex(idx + 1),
          () => {
            this.speakWithBrowserFallback(chunks.slice(idx).join(' '), rate, token, finish);
          },
        );
      });
    };

    playChunkIndex(0);
  }

  public stopSpeaking(): void {
    this.speechToken += 1;
    this.isSpeakingFlag = false;
    this.pendingBlockedReplay = null;
    if (this.activeAbortController) {
      this.activeAbortController.abort();
      this.activeAbortController = null;
    }
    this.cleanupActivePlayback();
    if (this.isSpeechSynthesisSupported()) {
      window.speechSynthesis.cancel();
    }
  }

  public stopListening(): void {
    this.continuousWanted = false;
    if (this.restartTimer !== null) {
      window.clearTimeout(this.restartTimer);
      this.restartTimer = null;
    }
    if (this.activeRecognition) {
      try {
        this.activeRecognition.abort();
      } catch {
        // Ignore abort errors
      }
      this.activeRecognition = null;
    }
    this.continuousCallbacks?.onListeningChange(false);
  }

  public stopAll(): void {
    this.stopSpeaking();
    this.stopListening();
  }

  public parseCommand(rawTranscript: string): ParsedVoiceCommand {
    const clean = sanitizeText(rawTranscript, 160);
    const norm = normalizeArabicForMatch(clean);

    if (!norm) {
      return {type: 'unknown', rawTranscript: clean};
    }

    // 0. Custom Emergency SOS Phrase configured in Settings (checked first for safety)
    const customSosNorm = normalizeArabicForMatch(this.customSosPhrase);
    if (customSosNorm.length >= 2 && norm.includes(customSosNorm)) {
      return {type: 'emergency_sos', rawTranscript: clean};
    }

    // 1. Emergency stop / silence
    if (
      ['اوقف', 'توقف', 'قف', 'اسكت', 'ايقاف', 'خلاص', 'بس', 'اقفل الكاميرا', 'stop'].some((k) =>
        norm.includes(k),
      )
    ) {
      return {type: 'stop', rawTranscript: clean};
    }

    // 2. Close modal / back
    if (['رجوع', 'ارجع', 'اقفل القائمه', 'اغلق', 'اقفل الاعدادات'].some((k) => norm.includes(k))) {
      return {type: 'close_modal', rawTranscript: clean};
    }

    // 3. Switch Dialect by voice ("خليه مصري", "غير اللهجه خليجي", "اتكلم شامي")
    if (
      norm.includes('لهجه') ||
      norm.includes('اتكلم') ||
      norm.includes('احكي') ||
      norm.includes('خليه') ||
      norm.includes('حول')
    ) {
      const dialect = detectDialectMention(norm);
      if (dialect) {
        return {type: 'change_dialect', dialect, rawTranscript: clean};
      }
    }

    // 4. Switch Realistic Voice Persona ("غير الصوت لكريم", "صوت نور", "خلي الصوت عمر")
    if (norm.includes('صوت') || norm.includes('المتحدث')) {
      const voiceName = detectVoiceMention(norm);
      if (voiceName) {
        return {type: 'change_voice', voiceName, rawTranscript: clean};
      }
    }

    // 5. Save Contact by voice ("احفظ رقم امي 010...", "سجل رقم احمد 012...")
    const savePrefixes = ['احفظ رقم', 'سجل رقم', 'اضف رقم', 'اضيف رقم', 'حفظ رقم'];
    for (const prefix of savePrefixes) {
      const idx = norm.indexOf(prefix);
      if (idx !== -1) {
        const rest = convertSpokenArabicNumberWords(norm.slice(idx + prefix.length).trim());
        const digits = sanitizePhone(rest);
        const namePart = sanitizeText(rest.replace(/[\d+٠-٩]/g, ' '), 30);
        return {
          type: 'save_contact',
          targetQuery: namePart,
          phoneNumber: digits.length >= 3 ? digits : undefined,
          rawTranscript: clean,
        };
      }
    }

    // 6. Change User Name by voice ("غير اسمي الى ...", "اسمي الجديد ...")
    const namePrefixes = ['غير اسمي الي', 'غير اسمي ل', 'اسمي الجديد', 'سميني'];
    for (const prefix of namePrefixes) {
      const idx = norm.indexOf(prefix);
      if (idx !== -1) {
        const newName = sanitizeText(norm.slice(idx + prefix.length).trim(), 30);
        if (newName) {
          return {type: 'change_name', targetQuery: newName, rawTranscript: clean};
        }
      }
    }

    // 7. Flashlight / Torch
    if (
      (norm.includes('كشاف') || norm.includes('فلاش') || norm.includes('اضاءه') || norm.includes('نور')) &&
      (norm.includes('اطفي') || norm.includes('اقفل') || norm.includes('اوقف') || norm.includes('طفي'))
    ) {
      return {type: 'torch_off', rawTranscript: clean};
    }
    if (
      norm.includes('شغل الكشاف') ||
      norm.includes('افتح الكشاف') ||
      norm.includes('شغل الفلاش') ||
      norm.includes('افتح الفلاش') ||
      norm.includes('نور الكشاف')
    ) {
      return {type: 'torch_on', rawTranscript: clean};
    }

    // 8. Phone Call ("اتصل بـ ...", "كلم ...", "رن على ...")
    const callPrefixes = ['اتصل ب', 'اتصل على', 'اتصل ', 'كلم ', 'رن علي', 'عيط ل', 'اتصال ب', 'call '];
    for (const prefix of callPrefixes) {
      const idx = norm.indexOf(prefix);
      if (idx !== -1) {
        const rest = convertSpokenArabicNumberWords(norm.slice(idx + prefix.length).trim());
        const digits = sanitizePhone(rest);
        return {
          type: 'call_contact',
          targetQuery: rest,
          phoneNumber: digits.length >= 3 ? digits : undefined,
          rawTranscript: clean,
        };
      }
    }

    // 9. WhatsApp ("واتساب لـ ...")
    const waPrefixes = ['واتساب ل', 'واتس ل', 'افتح واتساب', 'ابعت واتساب'];
    for (const prefix of waPrefixes) {
      const idx = norm.indexOf(prefix);
      if (idx !== -1) {
        const rest = norm.slice(idx + prefix.length).trim();
        return {type: 'whatsapp_contact', targetQuery: rest, rawTranscript: clean};
      }
    }

    // 10. SMS ("ابعت رسالة لـ ...")
    const smsPrefixes = ['ابعت رساله ل', 'رساله ل', 'ابعث رساله ل'];
    for (const prefix of smsPrefixes) {
      const idx = norm.indexOf(prefix);
      if (idx !== -1) {
        const rest = norm.slice(idx + prefix.length).trim();
        return {type: 'sms_contact', targetQuery: rest, rawTranscript: clean};
      }
    }

    // 11. Open Contacts / Settings / Chat / Preload Offline
    if (norm.includes('جهات الاتصال') || norm.includes('الارقام') || norm.includes('مكالمات')) {
      return {type: 'open_contacts', rawTranscript: clean};
    }
    if (norm.includes('الاعدادات') || norm.includes('اعدادات')) {
      return {type: 'open_settings', rawTranscript: clean};
    }
    if (
      [
        'افتح الدردشه',
        'افتح الشات',
        'الدردشه',
        'دردشه',
        'عايز ادردش',
        'ابدأ دردشه',
        'شغل الشات',
      ].some((k) => norm.includes(k))
    ) {
      return {type: 'open_chat', rawTranscript: clean};
    }
    if (norm.includes('جهز وضع الطيران') || norm.includes('حمل النماذج') || norm.includes('بدون نت')) {
      return {type: 'preload_offline', rawTranscript: clean};
    }

    // 11b. Emergency SOS (default triggers; custom trigger already checked above)
    if (
      ['نجده', 'طوارئ', 'ابعت مكاني', 'ابعث مكاني', 'مكاني فين', 'انا تايه', 'sos', 'اس او اس'].some(
        (k) => norm.includes(k),
      )
    ) {
      return {type: 'emergency_sos', rawTranscript: clean};
    }

    // 11b2. Recognize Face ("مين قدامي", "مين ده", "مين دي") — MUST precede save_face
    if (
      [
        'مين قدامي',
        'مين ده',
        'مين دي',
        'مين اللي قدامي',
        'مين معاي',
        'ده مين',
        'دي مين',
        'تعرف علي الوش',
        'تعرف علي الوجه',
      ].some((k) => norm.includes(k))
    ) {
      return {type: 'recognize_face', rawTranscript: clean};
    }

    // 11b3. Save Face by voice ("ده أحمد", "دي أمي", "احفظ وش محمد")
    const invalidFaceWords = new Set([
      'ايه',
      'مين',
      'فين',
      'كذا',
      'ده',
      'دي',
      'لا',
      'نعم',
      'حاضر',
      'طيب',
      'الفلوس',
      'فلوس',
      'الدواء',
      'الدوا',
      'دوا',
      'علاج',
      'اللون',
      'لون',
      'النور',
      'الوقت',
      'الساعه',
      'الصوره',
      'صوره',
      'الكاميرا',
      'الشاشه',
      'شاشه',
      'موبايل',
      'كمبيوتر',
      'تلفزيون',
      'حقيقه',
      'حقيقي',
      'بجد',
      'ولا',
      'حاجه',
      'شيء',
      'موضوع',
      'فكره',
      'كلام',
      'سؤال',
      'كتاب',
      'ورقه',
      'علبه',
      'باب',
      'كرسي',
      'ترابيزه',
      'شارع',
      'عربيه',
      'مش',
      'مفيش',
      'ليه',
      'ازاي',
      'امتي',
      'هل',
      'كام',
      'بكام',
    ]);
    const extractFaceCandidate = (rawName: string, strictMode = false): string | undefined => {
      if (strictMode && (rawTranscript.includes('؟') || rawTranscript.includes('?'))) {
        return undefined;
      }
      const cleaned = sanitizeText(
        rawName.replace(/^(اسمه|اسمها)\s+/i, '').trim(),
        36,
      );
      if (!cleaned || cleaned.length < 2) return undefined;
      const tokens = cleaned.split(' ').filter(Boolean);
      if (strictMode && tokens.length > 2) return undefined;
      const limitedTokens = tokens.slice(0, 2);
      if (limitedTokens.some((tok) => invalidFaceWords.has(normalizeArabicForMatch(tok)))) {
        return undefined;
      }
      const joined = limitedTokens.join(' ');
      return joined.length >= 2 ? joined : undefined;
    };

    const explicitFacePrefixes = [
      'احفظ وش ',
      'احفظ وجه ',
      'سجل وش ',
      'سجل وجه ',
      'ده اسمه ',
      'دي اسمها ',
    ];
    for (const prefix of explicitFacePrefixes) {
      const idx = norm.indexOf(prefix);
      if (idx !== -1) {
        const candidate = extractFaceCandidate(norm.slice(idx + prefix.length), false);
        if (candidate) {
          return {type: 'save_face', targetQuery: candidate, rawTranscript: clean};
        }
      }
    }

    const demoPrefixes = ['ده ', 'دي ', 'هذا ', 'هذه '];
    for (const prefix of demoPrefixes) {
      if (norm.startsWith(prefix)) {
        const candidate = extractFaceCandidate(norm.slice(prefix.length), true);
        if (candidate) {
          return {type: 'save_face', targetQuery: candidate, rawTranscript: clean};
        }
      }
    }

    // 11c. Identify Money / Banknotes ("كام دي", "فلوس", "العملة", "كام جنيه")
    if (
      ['فلوس', 'نقود', 'عمله', 'العمله', 'ورقه بكام', 'كام دي', 'كام جنيه', 'كام ريال', 'عد الفلوس'].some(
        (k) => norm.includes(k),
      )
    ) {
      return {type: 'identify_money', rawTranscript: clean};
    }

    // 11d. Read Medicine / Expiry / Barcode ("اقرأ الدوا", "علبة الدواء", "تاريخ الصلاحية", "الباركود")
    if (
      ['دواء', 'دوا', 'علاج', 'صلاحيه', 'الصلاحيه', 'الانتهاء', 'باركود', 'الباركود'].some((k) =>
        norm.includes(k),
      )
    ) {
      return {type: 'read_medicine', rawTranscript: clean};
    }

    // 11e. Detect Color & Room Lighting ("اللون إيه", "لونه إيه", "النور شغال", "الإضاءة")
    if (
      ['لون', 'لونه', 'لونها', 'الوان', 'النور شغال', 'الاضاءه', 'الضو'].some((k) =>
        norm.includes(k),
      )
    ) {
      return {type: 'detect_color_light', rawTranscript: clean};
    }

    // 12. Read OCR Text
    if (
      ['اقرا النص', 'اقرا الكلام', 'اقرا الورقه', 'اقرا اللي مكتوب', 'مكتوب ايه', 'read'].some((k) =>
        norm.includes(k),
      ) ||
      norm === 'اقرا' ||
      norm === 'قراءه'
    ) {
      return {type: 'read_ocr', rawTranscript: clean};
    }

    // 13. Start Live Vision
    if (
      ['ابدا', 'شغل المساعد', 'مباشر', 'افتح الكاميرا', 'شغل الكاميرا', 'استمر'].some((k) =>
        norm.includes(k),
      )
    ) {
      return {type: 'start_live', rawTranscript: clean};
    }

    // 14. Describe what's ahead (specific scene queries; general questions go to AI chat!)
    if (
      [
        'ايه اللي قدامي',
        'وش قدامي',
        'شو قدامي',
        'شو في قدامي',
        'شنو قدامي',
        'ماذا امامي',
        'قدامي ايه',
        'امامي ايه',
        'اوصف المكان',
        'اوصف اللي قدامي',
        'اوصفلي المكان',
        'وصف المكان',
        'اللي حولي',
        'شايف ايه',
        'describe',
      ].some((k) => norm.includes(k))
    ) {
      return {type: 'describe', rawTranscript: clean};
    }

    // 15. Speech Rate Control
    if (norm.includes('سرع') || norm.includes('اسرع')) {
      return {type: 'speed_up', rawTranscript: clean};
    }
    if (norm.includes('بطئ') || norm.includes('ابطا')) {
      return {type: 'speed_down', rawTranscript: clean};
    }

    // 16. Help
    if (norm.includes('مساعده') || norm.includes('الاوامر') || norm.includes('بتعمل ايه')) {
      return {type: 'help', rawTranscript: clean};
    }

    return {type: 'unknown', rawTranscript: clean};
  }

  public listenOnce(callbacks: {
    onResult: (cmd: ParsedVoiceCommand) => void;
    onError: (message: string) => void;
    onEnd?: () => void;
  }): void {
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      callbacks.onError('التعرف الصوتي مش مدعوم في المتصفح ده.');
      callbacks.onEnd?.();
      return;
    }

    const wasContinuous = this.continuousWanted;
    this.stopListening();
    this.stopSpeaking();

    const recognition = new Ctor();
    recognition.lang = getDialectDefinition(this.activeDialect).recognitionLang;
    recognition.interimResults = false;
    recognition.continuous = false;
    recognition.maxAlternatives = 2;

    recognition.onresult = (event) => {
      const result = event.results[0]?.[0]?.transcript ?? '';
      const cmd = this.parseCommand(result);
      callbacks.onResult(cmd);
    };

    recognition.onerror = (event) => {
      if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
        callbacks.onError('ياريت تسمح بصلاحية الميكروفون للأوامر الصوتية.');
      } else if (event.error === 'no-speech') {
        callbacks.onError('مسمعتش صوت، اتكلم بوضوح دلوقتي.');
      } else if (event.error !== 'aborted') {
        callbacks.onError('معرفتش أسمع الأمر الصوتي، جرب تاني.');
      }
    };

    recognition.onend = () => {
      this.activeRecognition = null;
      callbacks.onEnd?.();
      if (wasContinuous && this.continuousCallbacks) {
        this.continuousWanted = true;
        this.scheduleContinuousRestart(500);
      }
    };

    this.activeRecognition = recognition;
    try {
      recognition.start();
    } catch {
      this.activeRecognition = null;
      callbacks.onError('معرفتش أشغّل الميكروفون دلوقتي.');
      callbacks.onEnd?.();
    }
  }

  public startContinuousListening(callbacks: {
    onCommand: (cmd: ParsedVoiceCommand) => void;
    onListeningChange: (listening: boolean) => void;
    onError: (msg: string) => void;
  }): boolean {
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      callbacks.onError('الاستماع المستمر مش مدعوم في المتصفح ده.');
      return false;
    }

    this.continuousWanted = true;
    this.continuousCallbacks = callbacks;
    this.launchContinuousSession();
    return true;
  }

  private scheduleContinuousRestart(delayMs: number): void {
    if (this.restartTimer !== null) {
      window.clearTimeout(this.restartTimer);
    }
    this.restartTimer = window.setTimeout(() => {
      this.restartTimer = null;
      if (this.continuousWanted && !this.isSpeakingFlag && !this.activeRecognition) {
        this.launchContinuousSession();
      }
    }, delayMs);
  }

  private launchContinuousSession(): void {
    if (!this.continuousWanted || this.isSpeakingFlag || this.activeRecognition) return;
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor || !this.continuousCallbacks) return;

    const recognition = new Ctor();
    recognition.lang = getDialectDefinition(this.activeDialect).recognitionLang;
    recognition.interimResults = false;
    recognition.continuous = false;
    recognition.maxAlternatives = 1;

    recognition.onresult = (event) => {
      const idx = event.resultIndex ?? 0;
      const transcript = event.results[idx]?.[0]?.transcript ?? '';
      if (!transcript.trim()) return;
      const cmd = this.parseCommand(transcript);
      this.continuousCallbacks?.onCommand(cmd);
    };

    recognition.onerror = (event) => {
      if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
        this.continuousWanted = false;
        this.continuousCallbacks?.onListeningChange(false);
        this.continuousCallbacks?.onError('ياريت تسمح بصلاحية الميكروفون، وبعدين المس الشاشة في أي مكان.');
      }
    };

    recognition.onend = () => {
      this.activeRecognition = null;
      this.continuousCallbacks?.onListeningChange(false);
      if (this.continuousWanted && !this.isSpeakingFlag) {
        this.scheduleContinuousRestart(280);
      }
    };

    this.activeRecognition = recognition;
    try {
      recognition.start();
      this.continuousCallbacks.onListeningChange(true);
    } catch {
      this.activeRecognition = null;
      this.continuousCallbacks.onListeningChange(false);
    }
  }
}

export const voiceEngine = new VoiceEngine();
