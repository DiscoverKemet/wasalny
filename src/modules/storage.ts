import {
  ARABIC_DIALECTS,
  VOICE_PERSONAS,
  type ArabicDialect,
  type VoicePersonaId,
} from './dialect-voices';

export interface TrustedContact {
  id: string;
  name: string;
  phone: string;
}

export interface KnownPerson {
  id: string;
  name: string;
  photoDataUrl: string;
  createdAt: number;
}

export interface UserSettings {
  userName: string;
  speechRate: number;
  vibrationEnabled: boolean;
  announceIntervalMs: number;
  handsFreeVoice: boolean;
  autoTorch: boolean;
  hasHeardSafetyNotice: boolean;
  theme: 'light' | 'dark';
  dialect: ArabicDialect;
  voiceName: VoicePersonaId;
  contacts: TrustedContact[];
  sosTriggerPhrase: string;
  sosNumbers: string[];
  knownPeople: KnownPerson[];
}

const STORAGE_KEY = 'waslni_user_settings_v2';

const VALID_DIALECTS = new Set<string>(ARABIC_DIALECTS.map((d) => d.id));
const VALID_VOICES = new Set<string>(VOICE_PERSONAS.map((v) => v.id));

const DEFAULT_SETTINGS: UserSettings = {
  userName: '',
  speechRate: 1.0,
  vibrationEnabled: true,
  announceIntervalMs: 4500,
  handsFreeVoice: true,
  autoTorch: true,
  hasHeardSafetyNotice: false,
  theme: 'light',
  dialect: 'eg',
  voiceName: 'Kore',
  contacts: [],
  sosTriggerPhrase: 'نجدة',
  sosNumbers: [],
  knownPeople: [],
};

/**
 * Sanitizes text input to prevent XSS and remove unsafe control characters.
 */
export function sanitizeText(input: string, maxLength = 120): string {
  if (typeof input !== 'string') return '';
  return input
    .replace(/[<>&"'`\\/]/g, '')
    .replace(/[\u0000-\u001F\u007F]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLength);
}

/**
 * Sanitizes phone numbers to digits and optional leading +.
 */
export function sanitizePhone(input: string): string {
  if (typeof input !== 'string') return '';
  const arabicDigitsNormalized = input.replace(/[٠-٩]/g, (d) =>
    String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)),
  );
  const cleaned = arabicDigitsNormalized.replace(/[^\d+]/g, '');
  if (cleaned.startsWith('+')) {
    return '+' + cleaned.slice(1).replace(/\+/g, '').slice(0, 18);
  }
  return cleaned.replace(/\+/g, '').slice(0, 18);
}

export function normalizeArabicForMatch(input: string): string {
  return sanitizeText(input, 160)
    .toLowerCase()
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/[\u064B-\u065F]/g, '') // strip tashkeel
    .trim();
}

export function findMatchingContact(
  query: string,
  contacts: TrustedContact[],
): TrustedContact | null {
  const normalizedQuery = normalizeArabicForMatch(query);
  if (!normalizedQuery) return null;

  // Exact or substring match
  for (const contact of contacts) {
    const cName = normalizeArabicForMatch(contact.name);
    if (!cName) continue;
    if (
      normalizedQuery === cName ||
      normalizedQuery.includes(cName) ||
      cName.includes(normalizedQuery)
    ) {
      return contact;
    }
  }

  // Common Egyptian/Arabic family aliases
  const aliasGroups: string[][] = [
    ['امي', 'ماما', 'الوالده', 'مامتي'],
    ['ابي', 'بابا', 'الوالد'],
    ['اخي', 'اخويا'],
    ['اختي'],
    ['طوارئ', 'الاسعاف', 'النجده'],
  ];

  for (const group of aliasGroups) {
    if (group.some((a) => normalizedQuery.includes(a))) {
      for (const contact of contacts) {
        const cName = normalizeArabicForMatch(contact.name);
        if (group.some((a) => cName.includes(a))) {
          return contact;
        }
      }
    }
  }

  return null;
}

function sanitizeKnownPeople(input: unknown): KnownPerson[] {
  if (!Array.isArray(input)) return [];
  return input
    .filter(
      (p) =>
        p &&
        typeof p.name === 'string' &&
        typeof p.photoDataUrl === 'string' &&
        p.photoDataUrl.startsWith('data:image/'),
    )
    .slice(0, 12)
    .map((p) => ({
      id: sanitizeText(typeof p.id === 'string' ? p.id : String(Math.random()), 32),
      name: sanitizeText(p.name, 40),
      photoDataUrl: p.photoDataUrl.slice(0, 450_000),
      createdAt: typeof p.createdAt === 'number' ? p.createdAt : Date.now(),
    }))
    .filter((p) => p.name.length > 0);
}

function sanitizeSosNumbers(input: unknown): string[] {
  if (!Array.isArray(input)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of input) {
    if (typeof raw !== 'string') continue;
    const clean = sanitizePhone(raw);
    if (clean.length >= 3 && !seen.has(clean)) {
      seen.add(clean);
      out.push(clean);
    }
    if (out.length >= 8) break;
  }
  return out;
}

export function loadSettings(): UserSettings {
  try {
    const raw =
      window.localStorage.getItem(STORAGE_KEY) ??
      window.localStorage.getItem('waslni_user_settings_v1');
    if (!raw) return {...DEFAULT_SETTINGS, contacts: [], sosNumbers: [], knownPeople: []};
    const parsed = JSON.parse(raw) as Partial<UserSettings>;
    const rate =
      typeof parsed.speechRate === 'number'
        ? Math.min(1.5, Math.max(0.7, parsed.speechRate))
        : 1.0;
    const interval =
      typeof parsed.announceIntervalMs === 'number' &&
      [3000, 4500, 7000].includes(parsed.announceIntervalMs)
        ? parsed.announceIntervalMs
        : 4500;

    const dialect: ArabicDialect =
      typeof parsed.dialect === 'string' && VALID_DIALECTS.has(parsed.dialect)
        ? (parsed.dialect as ArabicDialect)
        : 'eg';

    const voiceName: VoicePersonaId =
      typeof parsed.voiceName === 'string' && VALID_VOICES.has(parsed.voiceName)
        ? (parsed.voiceName as VoicePersonaId)
        : 'Kore';

    const contacts: TrustedContact[] = Array.isArray(parsed.contacts)
      ? parsed.contacts
          .filter((c) => c && typeof c.name === 'string' && typeof c.phone === 'string')
          .map((c) => ({
            id: sanitizeText(c.id ?? String(Math.random()), 32),
            name: sanitizeText(c.name, 40),
            phone: sanitizePhone(c.phone),
          }))
          .filter((c) => c.name.length > 0 && c.phone.length >= 3)
      : [];

    const sosTriggerPhrase = sanitizeText(parsed.sosTriggerPhrase ?? '', 40) || 'نجدة';
    const sosNumbers = sanitizeSosNumbers(parsed.sosNumbers);
    const knownPeople = sanitizeKnownPeople(parsed.knownPeople);

    return {
      userName: sanitizeText(parsed.userName ?? '', 40),
      speechRate: rate,
      vibrationEnabled:
        typeof parsed.vibrationEnabled === 'boolean' ? parsed.vibrationEnabled : true,
      announceIntervalMs: interval,
      handsFreeVoice:
        typeof parsed.handsFreeVoice === 'boolean' ? parsed.handsFreeVoice : true,
      autoTorch: typeof parsed.autoTorch === 'boolean' ? parsed.autoTorch : true,
      hasHeardSafetyNotice: Boolean(parsed.hasHeardSafetyNotice),
      theme: parsed.theme === 'dark' ? 'dark' : 'light',
      dialect,
      voiceName,
      contacts,
      sosTriggerPhrase,
      sosNumbers,
      knownPeople,
    };
  } catch {
    return {...DEFAULT_SETTINGS, contacts: [], sosNumbers: [], knownPeople: []};
  }
}

export function saveSettings(settings: UserSettings): UserSettings {
  const dialect: ArabicDialect = VALID_DIALECTS.has(settings.dialect) ? settings.dialect : 'eg';
  const voiceName: VoicePersonaId = VALID_VOICES.has(settings.voiceName)
    ? settings.voiceName
    : 'Kore';

  const clean: UserSettings = {
    userName: sanitizeText(settings.userName, 40),
    speechRate: Math.min(1.5, Math.max(0.7, settings.speechRate)),
    vibrationEnabled: Boolean(settings.vibrationEnabled),
    announceIntervalMs: [3000, 4500, 7000].includes(settings.announceIntervalMs)
      ? settings.announceIntervalMs
      : 4500,
    handsFreeVoice: Boolean(settings.handsFreeVoice),
    autoTorch: Boolean(settings.autoTorch),
    hasHeardSafetyNotice: Boolean(settings.hasHeardSafetyNotice),
    theme: settings.theme === 'dark' ? 'dark' : 'light',
    dialect,
    voiceName,
    contacts: settings.contacts
      .map((c) => ({
        id: sanitizeText(c.id, 32),
        name: sanitizeText(c.name, 40),
        phone: sanitizePhone(c.phone),
      }))
      .filter((c) => c.name.length > 0 && c.phone.length >= 3),
    sosTriggerPhrase: sanitizeText(settings.sosTriggerPhrase, 40) || 'نجدة',
    sosNumbers: sanitizeSosNumbers(settings.sosNumbers),
    knownPeople: sanitizeKnownPeople(settings.knownPeople),
  };

  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(clean));
  } catch {
    // Ignore storage quota errors cleanly
  }
  return clean;
}

export function triggerHaptic(pattern: number | number[], enabled = true): void {
  if (!enabled) return;
  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    try {
      navigator.vibrate(pattern);
    } catch {
      // Haptics not supported on device
    }
  }
}
