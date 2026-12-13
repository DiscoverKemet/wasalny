import {normalizeArabicForMatch, sanitizePhone, sanitizeText} from './storage';

export type VoiceCommandType =
  | 'describe'
  | 'read_ocr'
  | 'start_live'
  | 'stop'
  | 'call_contact'
  | 'sms_contact'
  | 'whatsapp_contact'
  | 'torch_on'
  | 'torch_off'
  | 'speed_up'
  | 'speed_down'
  | 'open_contacts'
  | 'help'
  | 'unknown';

export interface ParsedVoiceCommand {
  type: VoiceCommandType;
  targetQuery?: string;
  phoneNumber?: string;
  rawTranscript: string;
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

  public isSpeechSynthesisSupported(): boolean {
    return typeof window !== 'undefined' && 'speechSynthesis' in window;
  }

  public isSpeechRecognitionSupported(): boolean {
    return getSpeechRecognitionCtor() !== null;
  }

  private resolveArabicVoice(): SpeechSynthesisVoice | null {
    if (!this.isSpeechSynthesisSupported()) return null;
    const voices = window.speechSynthesis.getVoices();
    if (!voices.length) return this.cachedArabicVoice;

    const preferredLangs = ['ar-EG', 'ar-SA', 'ar-AE', 'ar-JO', 'ar'];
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

  public speak(
    rawText: string,
    options: {rate?: number; interrupt?: boolean; onEnd?: () => void} = {},
  ): void {
    const text = sanitizeText(rawText, 600);
    if (!text || !this.isSpeechSynthesisSupported()) {
      options.onEnd?.();
      return;
    }

    const {rate = 1.0, interrupt = true, onEnd} = options;
    if (interrupt) {
      window.speechSynthesis.cancel();
    }

    // Pause continuous recognition briefly while speaking so mic doesn't capture own voice
    if (this.continuousWanted && this.activeRecognition) {
      try {
        this.activeRecognition.abort();
      } catch {
        // ignore
      }
      this.activeRecognition = null;
      this.continuousCallbacks?.onListeningChange(false);
    }

    const utterance = new SpeechSynthesisUtterance(text);
    const voice = this.resolveArabicVoice();
    if (voice) {
      utterance.voice = voice;
      utterance.lang = voice.lang;
    } else {
      utterance.lang = 'ar-EG';
    }
    utterance.rate = Math.min(1.5, Math.max(0.7, rate));
    utterance.pitch = 1.0;
    utterance.volume = 1.0;

    this.isSpeakingFlag = true;

    const finish = () => {
      this.isSpeakingFlag = false;
      onEnd?.();
      if (this.continuousWanted) {
        this.scheduleContinuousRestart(350);
      }
    };

    utterance.onend = finish;
    utterance.onerror = finish;

    window.speechSynthesis.speak(utterance);
  }

  public stopSpeaking(): void {
    this.isSpeakingFlag = false;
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

    // 1. Emergency stop / silence
    if (
      ['اوقف', 'توقف', 'قف', 'اسكت', 'ايقاف', 'خلاص', 'بس', 'اقفل الكاميرا', 'stop'].some((k) =>
        norm.includes(k),
      )
    ) {
      return {type: 'stop', rawTranscript: clean};
    }

    // 2. Flashlight / Torch
    if (
      (norm.includes('كشاف') || norm.includes('فلاش') || norm.includes('اضاءه') || norm.includes('نور')) &&
      (norm.includes('اطفي') || norm.includes('اقفل') || norm.includes('اوقف'))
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

    // 3. Phone Call ("اتصل بـ ...", "كلم ...", "رن على ...")
    const callPrefixes = ['اتصل ب', 'اتصل على', 'اتصل ', 'كلم ', 'رن على', 'اتصال ب', 'call '];
    for (const prefix of callPrefixes) {
      const idx = norm.indexOf(prefix);
      if (idx !== -1) {
        const rest = norm.slice(idx + prefix.length).trim();
        const digits = sanitizePhone(rest);
        return {
          type: 'call_contact',
          targetQuery: rest,
          phoneNumber: digits.length >= 3 ? digits : undefined,
          rawTranscript: clean,
        };
      }
    }

    // 4. WhatsApp ("واتساب لـ ...")
    const waPrefixes = ['واتساب ل', 'واتس ل', 'افتح واتساب', 'ابعت واتساب'];
    for (const prefix of waPrefixes) {
      const idx = norm.indexOf(prefix);
      if (idx !== -1) {
        const rest = norm.slice(idx + prefix.length).trim();
        return {type: 'whatsapp_contact', targetQuery: rest, rawTranscript: clean};
      }
    }

    // 5. SMS ("ابعت رسالة لـ ...")
    const smsPrefixes = ['ابعت رساله ل', 'رساله ل', 'ابعث رساله ل'];
    for (const prefix of smsPrefixes) {
      const idx = norm.indexOf(prefix);
      if (idx !== -1) {
        const rest = norm.slice(idx + prefix.length).trim();
        return {type: 'sms_contact', targetQuery: rest, rawTranscript: clean};
      }
    }

    // 6. Open Contacts
    if (norm.includes('جهات الاتصال') || norm.includes('الارقام') || norm.includes('مكالمات')) {
      return {type: 'open_contacts', rawTranscript: clean};
    }

    // 7. Read OCR Text
    if (
      ['اقرا', 'قراءه', 'النص', 'مكتوب', 'ورقه', 'لافته', 'كتاب', 'يافطه', 'read'].some((k) =>
        norm.includes(k),
      )
    ) {
      return {type: 'read_ocr', rawTranscript: clean};
    }

    // 8. Start Live Vision
    if (
      ['ابدا', 'شغل المساعد', 'مباشر', 'افتح الكاميرا', 'شغل الكاميرا', 'استمر'].some((k) =>
        norm.includes(k),
      )
    ) {
      return {type: 'start_live', rawTranscript: clean};
    }

    // 9. Describe what's ahead
    if (
      [
        'قدامي',
        'امامي',
        'وصف',
        'اوصف',
        'المكان',
        'ايه',
        'ماذا',
        'شوف',
        'حولي',
        'شايف',
        'describe',
      ].some((k) => norm.includes(k))
    ) {
      return {type: 'describe', rawTranscript: clean};
    }

    // 10. Speech Rate Control
    if (norm.includes('سرع') || norm.includes('اسرع')) {
      return {type: 'speed_up', rawTranscript: clean};
    }
    if (norm.includes('بطئ') || norm.includes('ابطا')) {
      return {type: 'speed_down', rawTranscript: clean};
    }

    // 11. Help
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
      callbacks.onError('التعرف الصوتي غير مدعوم في هذا المتصفح، يمكنك استخدام الأزرار الكبيرة مباشرة.');
      callbacks.onEnd?.();
      return;
    }

    const wasContinuous = this.continuousWanted;
    this.stopListening();
    this.stopSpeaking();

    const recognition = new Ctor();
    recognition.lang = 'ar-EG';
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
        callbacks.onError('يرجى السماح بالوصول إلى الميكروفون لاستخدام الأوامر الصوتية.');
      } else if (event.error === 'no-speech') {
        callbacks.onError('لم أسمع صوتاً، اضغط وتحدث بوضوح.');
      } else if (event.error !== 'aborted') {
        callbacks.onError('تعذر سماع الأمر الصوتي، حاول مرة أخرى.');
      }
    };

    recognition.onend = () => {
      this.activeRecognition = null;
      callbacks.onEnd?.();
      if (wasContinuous && this.continuousCallbacks) {
        this.continuousWanted = true;
        this.scheduleContinuousRestart(600);
      }
    };

    this.activeRecognition = recognition;
    try {
      recognition.start();
    } catch {
      this.activeRecognition = null;
      callbacks.onError('تعذر تشغيل الميكروفون الآن.');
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
      callbacks.onError('الاستماع المستمر غير مدعوم في هذا المتصفح.');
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
    recognition.lang = 'ar-EG';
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
        this.continuousCallbacks?.onError('يرجى السماح بصلاحية الميكروفون للأوامر الصوتية.');
      }
    };

    recognition.onend = () => {
      this.activeRecognition = null;
      this.continuousCallbacks?.onListeningChange(false);
      if (this.continuousWanted && !this.isSpeakingFlag) {
        this.scheduleContinuousRestart(300);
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
