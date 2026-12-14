import React, {useEffect, useRef, useState} from 'react';
import {
  Check,
  Download,
  Globe,
  HardDriveDownload,
  Mic,
  Plus,
  ShieldAlert,
  Siren,
  Smartphone,
  SunMoon,
  Trash2,
  Upload,
  Users,
  Volume2,
  X,
  Zap,
} from 'lucide-react';
import {
  ARABIC_DIALECTS,
  getDialectCopy,
  getDialectDefinition,
  VOICE_PERSONAS,
  type ArabicDialect,
  type VoicePersonaId,
} from '../modules/dialect-voices';
import {resizeImageFileToDataUrl} from '../modules/smart-tools';
import {
  sanitizePhone,
  sanitizeText,
  triggerHaptic,
  type KnownPerson,
  type UserSettings,
} from '../modules/storage';
import {voiceEngine} from '../modules/voice-engine';
import {PWAInstallButton} from './PWAInstallButton';
import {UiverseNeumorphicInput} from './uiverse/UiverseNeumorphicInput';
import {UiverseThemeSwitch} from './uiverse/UiverseThemeSwitch';

interface SettingsDrawerProps {
  isOpen: boolean;
  settings: UserSettings;
  visionCached: boolean;
  ocrCached: boolean;
  isCachingModels: boolean;
  onClose: () => void;
  onUpdateSettings: (next: UserSettings) => void;
  onPreloadOfflineModels: () => void;
}

export const SettingsDrawer: React.FC<SettingsDrawerProps> = ({
  isOpen,
  settings,
  visionCached,
  ocrCached,
  isCachingModels,
  onClose,
  onUpdateSettings,
  onPreloadOfflineModels,
}) => {
  const [nameDraft, setNameDraft] = useState(settings.userName);
  const [savedFeedback, setSavedFeedback] = useState(false);

  const [sosPhraseDraft, setSosPhraseDraft] = useState(settings.sosTriggerPhrase || 'نجدة');
  const [sosPhraseSaved, setSosPhraseSaved] = useState(false);
  const [sosPhoneDraft, setSosPhoneDraft] = useState('');

  const [faceNameDraft, setFaceNameDraft] = useState('');
  const [faceUploadError, setFaceUploadError] = useState('');
  const [isProcessingPhoto, setIsProcessingPhoto] = useState(false);
  const faceFileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (isOpen) {
      setNameDraft(settings.userName);
      setSosPhraseDraft(settings.sosTriggerPhrase || 'نجدة');
    }
  }, [isOpen, settings.userName, settings.sosTriggerPhrase]);

  if (!isOpen) return null;

  const copy = getDialectCopy(settings.dialect);

  const handleSaveName = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = sanitizeText(nameDraft, 30);
    if (!cleaned) return;
    triggerHaptic(40, settings.vibrationEnabled);
    onUpdateSettings({...settings, userName: cleaned});
    setSavedFeedback(true);
    voiceEngine.speak(copy.nameChanged(cleaned), {rate: settings.speechRate});
    setTimeout(() => setSavedFeedback(false), 2500);
  };

  const handleDialectChange = (nextDialect: ArabicDialect) => {
    triggerHaptic(35, settings.vibrationEnabled);
    const updated = {...settings, dialect: nextDialect};
    onUpdateSettings(updated);
    voiceEngine.setVoiceConfig(nextDialect, settings.voiceName, settings.sosTriggerPhrase);
    const label = getDialectDefinition(nextDialect).label;
    const nextCopy = getDialectCopy(nextDialect);
    voiceEngine.speak(nextCopy.dialectChanged(label), {
      rate: settings.speechRate,
      dialect: nextDialect,
      voiceName: settings.voiceName,
    });
  };

  const handleVoiceChange = (nextVoice: VoicePersonaId) => {
    triggerHaptic(35, settings.vibrationEnabled);
    const updated = {...settings, voiceName: nextVoice};
    onUpdateSettings(updated);
    voiceEngine.setVoiceConfig(settings.dialect, nextVoice, settings.sosTriggerPhrase);
    const persona = VOICE_PERSONAS.find((v) => v.id === nextVoice) ?? VOICE_PERSONAS[0];
    voiceEngine.speak(persona.sampleGreeting(settings.dialect), {
      rate: settings.speechRate,
      dialect: settings.dialect,
      voiceName: nextVoice,
    });
  };

  const handleSaveSosPhrase = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = sanitizeText(sosPhraseDraft, 40) || 'نجدة';
    setSosPhraseDraft(cleaned);
    triggerHaptic(40, settings.vibrationEnabled);
    const updated = {...settings, sosTriggerPhrase: cleaned};
    onUpdateSettings(updated);
    voiceEngine.setVoiceConfig(settings.dialect, settings.voiceName, cleaned);
    setSosPhraseSaved(true);
    voiceEngine.speak(`تم تحديد كلمة الطوارئ: ${cleaned}.`, {rate: settings.speechRate});
    setTimeout(() => setSosPhraseSaved(false), 2500);
  };

  const handleAddSosNumber = (rawNumber: string) => {
    const cleanPhone = sanitizePhone(rawNumber);
    if (cleanPhone.length < 3) return;
    if (settings.sosNumbers.includes(cleanPhone)) {
      setSosPhoneDraft('');
      return;
    }
    triggerHaptic(35, settings.vibrationEnabled);
    const nextNumbers = [...settings.sosNumbers, cleanPhone].slice(0, 8);
    onUpdateSettings({...settings, sosNumbers: nextNumbers});
    setSosPhoneDraft('');
    voiceEngine.speak('تمت إضافة رقم الطوارئ.', {rate: settings.speechRate});
  };

  const handleRemoveSosNumber = (phoneToRemove: string) => {
    triggerHaptic(30, settings.vibrationEnabled);
    onUpdateSettings({
      ...settings,
      sosNumbers: settings.sosNumbers.filter((n) => n !== phoneToRemove),
    });
  };

  const handleFacePhotoSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const cleanedName = sanitizeText(faceNameDraft, 36);
    if (!cleanedName) {
      setFaceUploadError('اكتب اسم الشخص الأول قبل اختيار الصورة.');
      return;
    }

    setFaceUploadError('');
    setIsProcessingPhoto(true);
    try {
      const photoDataUrl = await resizeImageFileToDataUrl(file);
      const newPerson: KnownPerson = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        name: cleanedName,
        photoDataUrl,
        createdAt: Date.now(),
      };
      const filtered = settings.knownPeople.filter((p) => p.name !== cleanedName);
      onUpdateSettings({
        ...settings,
        knownPeople: [newPerson, ...filtered].slice(0, 12),
      });
      setFaceNameDraft('');
      triggerHaptic([40, 30, 40], settings.vibrationEnabled);
      voiceEngine.speak(copy.saveFaceSuccess(cleanedName), {rate: settings.speechRate});
    } catch (err) {
      setFaceUploadError(err instanceof Error ? err.message : 'تعذر تحميل الصورة.');
    } finally {
      setIsProcessingPhoto(false);
    }
  };

  const handleRemoveKnownPerson = (id: string) => {
    triggerHaptic(30, settings.vibrationEnabled);
    onUpdateSettings({
      ...settings,
      knownPeople: settings.knownPeople.filter((p) => p.id !== id),
    });
  };

  const handleThemeToggle = () => {
    const nextTheme = settings.theme === 'light' ? 'dark' : 'light';
    triggerHaptic(35, settings.vibrationEnabled);
    onUpdateSettings({...settings, theme: nextTheme});
    voiceEngine.speak(nextTheme === 'dark' ? 'تم تشغيل المظهر الداكن.' : 'تم تشغيل المظهر الفاتح.', {
      rate: settings.speechRate,
    });
  };

  const handleRateChange = (newRate: number) => {
    triggerHaptic(35, settings.vibrationEnabled);
    onUpdateSettings({...settings, speechRate: newRate});
    const label = newRate < 0.9 ? 'بطيئة' : newRate > 1.1 ? 'سريعة' : 'متوسطة';
    voiceEngine.speak(`سرعة الصوت دلوقتي ${label}.`, {rate: newRate});
  };

  const handleToggleHandsFree = () => {
    const next = !settings.handsFreeVoice;
    triggerHaptic(40, settings.vibrationEnabled);
    onUpdateSettings({...settings, handsFreeVoice: next});
    voiceEngine.speak(next ? copy.handsFreeOn : copy.handsFreeOff, {rate: settings.speechRate});
  };

  const handleToggleAutoTorch = () => {
    const next = !settings.autoTorch;
    triggerHaptic(40, settings.vibrationEnabled);
    onUpdateSettings({...settings, autoTorch: next});
    voiceEngine.speak(
      next ? 'تم تفعيل الفلاش التلقائي في الضلمة.' : 'تم إيقاف الفلاش التلقائي.',
      {rate: settings.speechRate},
    );
  };

  const handleToggleVibration = () => {
    const nextEnabled = !settings.vibrationEnabled;
    if (nextEnabled) triggerHaptic(50, true);
    onUpdateSettings({...settings, vibrationEnabled: nextEnabled});
    voiceEngine.speak(nextEnabled ? 'تم تفعيل الاهتزاز.' : 'تم إيقاف الاهتزاز.', {
      rate: settings.speechRate,
    });
  };

  const handleIntervalChange = (ms: number) => {
    triggerHaptic(35, settings.vibrationEnabled);
    onUpdateSettings({...settings, announceIntervalMs: ms});
    const sec = Math.round(ms / 1000);
    voiceEngine.speak(`سيتم تجديد الوصف التلقائي كل ${sec} ثواني.`, {rate: settings.speechRate});
  };

  const handleSpeakSafety = () => {
    triggerHaptic(40, settings.vibrationEnabled);
    voiceEngine.speak('وصلني أداة مساعدة ذكية ومبيغنيش عن العصا البيضاء أو كلب الإرشاد.', {
      rate: settings.speechRate,
    });
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-drawer-title"
      dir="rtl"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#111827]/50 dark:bg-black/70 p-0 sm:p-4"
    >
      <div className="w-full max-w-xl max-h-[92%] overflow-y-auto bg-[#F8F9FA] dark:bg-[#1E293B] rounded-t-3xl sm:rounded-3xl border border-[#E5E7EB] dark:border-[#334155] p-5 sm:p-6 shadow-xl">
        <div className="flex items-center justify-between gap-4 pb-4 border-b border-[#E5E7EB] dark:border-[#334155]">
          <h2
            id="settings-drawer-title"
            className="text-xl font-extrabold text-[#111827] dark:text-[#F8FAFC]"
          >
            إعدادات وصلني
          </h2>
          <button
            type="button"
            onClick={() => {
              triggerHaptic(40, settings.vibrationEnabled);
              onClose();
            }}
            aria-label="إغلاق الإعدادات"
            className="interactive-control min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl bg-white dark:bg-[#0F172A] border border-[#E5E7EB] dark:border-[#334155] text-[#111827] dark:text-[#F8FAFC] hover:border-[#FF5A1F] cursor-pointer"
          >
            <X className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>

        <div className="divide-y divide-[#E5E7EB] dark:divide-[#334155]">
          {/* Edit Name */}
          <form onSubmit={handleSaveName} className="py-5 space-y-3">
            <div className="flex flex-col sm:flex-row items-stretch sm:items-end gap-3">
              <div className="flex-1 min-w-0">
                <UiverseNeumorphicInput
                  id="settings-name-input"
                  label="الاسم الشخصي"
                  placeholder="اكتب اسمك هنا..."
                  value={nameDraft}
                  onChange={setNameDraft}
                  maxLength={30}
                  required={false}
                />
              </div>
              <button
                type="submit"
                aria-label="حفظ الاسم الجديد"
                className="interactive-control h-[54px] min-w-[138px] px-5 rounded-2xl bg-[#FF5A1F] text-white font-bold text-sm inline-flex items-center justify-center gap-2 hover:bg-[#E04810] cursor-pointer whitespace-nowrap shrink-0"
              >
                <Check className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                <span>{savedFeedback ? 'تم الحفظ' : 'احفظ الاسم'}</span>
              </button>
            </div>
          </form>

          {/* Dialect Selector */}
          <section className="py-5 space-y-3.5">
            <h3 className="text-base font-bold text-[#111827] dark:text-[#F8FAFC] flex items-center gap-2">
              <Globe className="w-4 h-4 text-[#FF5A1F]" strokeWidth={1.75} aria-hidden="true" />
              <span>اللهجة المفضلة</span>
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
              {ARABIC_DIALECTS.map((d) => {
                const active = settings.dialect === d.id;
                return (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => handleDialectChange(d.id)}
                    aria-pressed={active}
                    className={`interactive-control min-h-[48px] px-3 rounded-2xl font-bold text-sm cursor-pointer border whitespace-nowrap ${
                      active
                        ? 'bg-[#FF5A1F] border-[#FF5A1F] text-white'
                        : 'bg-white dark:bg-[#0F172A] border-[#E5E7EB] dark:border-[#334155] text-[#111827] dark:text-[#F8FAFC] hover:border-[#FF5A1F]/50'
                    }`}
                  >
                    {d.label}
                  </button>
                );
              })}
            </div>
          </section>

          {/* AI Voice Selector */}
          <section className="py-5 space-y-3.5">
            <div className="space-y-1">
              <h3 className="text-base font-bold text-[#111827] dark:text-[#F8FAFC] flex items-center gap-2">
                <Volume2 className="w-4 h-4 text-[#FF5A1F]" strokeWidth={1.75} aria-hidden="true" />
                <span>صوت الذكاء الاصطناعي</span>
              </h3>
              <p className="text-xs text-[#4B5563] dark:text-[#94A3B8]">
                اختار الصوت الأنسب ليك وجرب النطق فوراً بلمسة واحدة.
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {VOICE_PERSONAS.map((persona) => {
                const active = settings.voiceName === persona.id;
                return (
                  <button
                    key={persona.id}
                    type="button"
                    onClick={() => handleVoiceChange(persona.id)}
                    aria-pressed={active}
                    className={`interactive-control min-h-[54px] px-4 py-2.5 rounded-2xl text-right cursor-pointer border transition-colors ${
                      active
                        ? 'bg-[#FF5A1F] border-[#FF5A1F] text-white shadow-xs'
                        : 'bg-white dark:bg-[#0F172A] border-[#E5E7EB] dark:border-[#334155] text-[#111827] dark:text-[#F8FAFC] hover:border-[#FF5A1F]/50'
                    }`}
                  >
                    <span className="block text-sm font-bold leading-snug">{persona.nameAr}</span>
                    <span
                      className={`block text-[11px] mt-0.5 ${
                        active ? 'text-white/90' : 'text-[#4B5563] dark:text-[#94A3B8]'
                      }`}
                    >
                      {persona.roleAr}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Custom SOS Word & Numbers */}
          <section className="py-5 space-y-4">
            <div className="space-y-1">
              <h3 className="text-base font-bold text-[#111827] dark:text-[#F8FAFC] flex items-center gap-2">
                <Siren className="w-4 h-4 text-[#FF5A1F]" strokeWidth={1.75} aria-hidden="true" />
                <span>كلمة وأرقام الطوارئ (بدل نجدة)</span>
              </h3>
              <p className="text-sm text-[#4B5563] dark:text-[#94A3B8]">
                لما تقول الكلمة المحددة، التطبيق بيبعت موقعك فوراً للأرقام المكتوبة هنا.
              </p>
            </div>

            <form
              onSubmit={handleSaveSosPhrase}
              className="flex flex-col sm:flex-row items-stretch sm:items-end gap-3"
            >
              <div className="flex-1 min-w-0">
                <UiverseNeumorphicInput
                  id="settings-sos-phrase-input"
                  label="كلمة تفعيل الطوارئ"
                  placeholder="مثال: ساعدني أو اسم سري"
                  value={sosPhraseDraft}
                  onChange={setSosPhraseDraft}
                  maxLength={40}
                  ariaLabel="كلمة تفعيل الطوارئ الصوتية"
                />
              </div>
              <button
                type="submit"
                className="interactive-control h-[54px] min-w-[138px] px-5 rounded-2xl bg-[#FF5A1F] text-white font-bold text-sm inline-flex items-center justify-center gap-2 hover:bg-[#E04810] cursor-pointer whitespace-nowrap shrink-0"
              >
                <Check className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                <span>{sosPhraseSaved ? 'تم الحفظ' : 'احفظ الكلمة'}</span>
              </button>
            </form>

            <div className="space-y-3 pt-1">
              <div className="flex flex-col sm:flex-row items-stretch sm:items-end gap-3">
                <div className="flex-1 min-w-0">
                  <UiverseNeumorphicInput
                    id="settings-sos-phone-input"
                    type="tel"
                    inputMode="tel"
                    dir="ltr"
                    label="رقم طوارئ لإرسال الموقع"
                    placeholder="01012345678"
                    value={sosPhoneDraft}
                    onChange={setSosPhoneDraft}
                    maxLength={18}
                    ariaLabel="إضافة رقم طوارئ جديد"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => handleAddSosNumber(sosPhoneDraft)}
                  className="interactive-control h-[54px] min-w-[138px] px-5 rounded-2xl bg-[#111827] dark:bg-[#334155] text-white font-bold text-sm inline-flex items-center justify-center gap-2 hover:opacity-90 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Plus className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                  <span>إضافة رقم</span>
                </button>
              </div>

              {settings.contacts.length > 0 && (
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <span className="text-xs font-bold text-[#4B5563] dark:text-[#94A3B8]">
                    أضف سريعاً من أرقامك:
                  </span>
                  {settings.contacts.slice(0, 4).map((c) => {
                    const alreadyAdded = settings.sosNumbers.includes(c.phone);
                    return (
                      <button
                        key={c.id}
                        type="button"
                        disabled={alreadyAdded}
                        onClick={() => handleAddSosNumber(c.phone)}
                        className="interactive-control min-h-[40px] px-3.5 rounded-xl bg-[#FFF5F0] dark:bg-[#FF5A1F]/15 text-[#FF5A1F] border border-[#FF5A1F]/30 text-xs font-bold disabled:opacity-45 cursor-pointer whitespace-nowrap"
                      >
                        + {c.name}
                      </button>
                    );
                  })}
                </div>
              )}

              {settings.sosNumbers.length > 0 && (
                <ul className="space-y-2 pt-1">
                  {settings.sosNumbers.map((phone) => (
                    <li
                      key={phone}
                      className="flex items-center justify-between gap-3 px-4 py-2 rounded-2xl bg-white dark:bg-[#0F172A] border border-[#E5E7EB] dark:border-[#334155]"
                    >
                      <span
                        dir="ltr"
                        className="text-sm font-bold text-[#111827] dark:text-[#F8FAFC] tabular-nums"
                      >
                        {phone}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleRemoveSosNumber(phone)}
                        aria-label={`حذف رقم الطوارئ ${phone}`}
                        className="interactive-control min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#EF4444] hover:bg-[#EF4444]/10 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>

          {/* Family & Helper Face Recognition Upload */}
          <section className="py-5 space-y-4">
            <div className="space-y-1">
              <h3 className="text-base font-bold text-[#111827] dark:text-[#F8FAFC] flex items-center gap-2">
                <Users className="w-4 h-4 text-[#FF5A1F]" strokeWidth={1.75} aria-hidden="true" />
                <span>التعرّف على الوجوه (الأهل والأصحاب)</span>
              </h3>
              <p className="text-sm text-[#4B5563] dark:text-[#94A3B8] leading-relaxed">
                يمكن للأب أو الأم أو أي مرافق مبصر إضافة اسم الشخص وصورته من الجهاز هنا، أو قول «ده فلان» قدام الكاميرا لحفظه.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-end gap-3">
              <div className="flex-1 min-w-0">
                <UiverseNeumorphicInput
                  id="settings-face-name-input"
                  label="اسم الشخص"
                  placeholder="مثال: ماما، بابا، أحمد"
                  value={faceNameDraft}
                  onChange={(val) => {
                    setFaceNameDraft(val);
                    setFaceUploadError('');
                  }}
                  maxLength={36}
                  ariaLabel="اسم الشخص المراد حفظ صورته"
                />
              </div>
              <input
                ref={faceFileInputRef}
                type="file"
                accept="image/*"
                onChange={(e) => void handleFacePhotoSelected(e)}
                className="hidden"
              />
              <button
                type="button"
                disabled={isProcessingPhoto}
                onClick={() => {
                  if (!sanitizeText(faceNameDraft, 36)) {
                    setFaceUploadError('اكتب اسم الشخص الأول قبل اختيار الصورة.');
                    return;
                  }
                  faceFileInputRef.current?.click();
                }}
                className="interactive-control h-[54px] min-w-[138px] px-5 rounded-2xl bg-[#FF5A1F] text-white font-bold text-sm inline-flex items-center justify-center gap-2 hover:bg-[#E04810] disabled:opacity-60 cursor-pointer whitespace-nowrap shrink-0"
              >
                <Upload className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                <span>{isProcessingPhoto ? 'جاري الحفظ...' : 'اختر صورة'}</span>
              </button>
            </div>

            {faceUploadError && (
              <p role="alert" className="text-sm font-bold text-[#EF4444]">
                {faceUploadError}
              </p>
            )}

            {settings.knownPeople.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                {settings.knownPeople.map((person) => (
                  <div
                    key={person.id}
                    className="rounded-2xl bg-white dark:bg-[#0F172A] border border-[#E5E7EB] dark:border-[#334155] p-2.5 flex items-center gap-3"
                  >
                    <img
                      src={person.photoDataUrl}
                      alt={person.name}
                      className="w-12 h-12 rounded-xl object-cover shrink-0 border border-[#E5E7EB] dark:border-[#334155]"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-extrabold text-[#111827] dark:text-[#F8FAFC] truncate">
                        {person.name}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRemoveKnownPerson(person.id)}
                      aria-label={`حذف وجه ${person.name}`}
                      className="interactive-control min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#EF4444] hover:bg-[#EF4444]/10 cursor-pointer shrink-0"
                    >
                      <Trash2 className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Light / Dark Theme Row */}
          <section className="py-5 flex items-center justify-between gap-4">
            <div className="space-y-0.5">
              <h3 className="text-base font-bold text-[#111827] dark:text-[#F8FAFC] flex items-center gap-2">
                <SunMoon className="w-4 h-4 text-[#FF5A1F]" strokeWidth={1.75} aria-hidden="true" />
                <span>المظهر (فاتح / داكن)</span>
              </h3>
              <p className="text-sm text-[#4B5563] dark:text-[#94A3B8]">
                {settings.theme === 'dark' ? 'الوضع الداكن مريح للعين' : 'الوضع الفاتح الواضح'}
              </p>
            </div>
            <UiverseThemeSwitch
              isLight={settings.theme === 'light'}
              onToggle={handleThemeToggle}
              compact
            />
          </section>

          {/* Voice & Torch Toggles */}
          <section className="py-5 space-y-4">
            <div className="flex items-center justify-between gap-4">
              <div className="space-y-0.5">
                <h3 className="text-base font-bold text-[#111827] dark:text-[#F8FAFC] flex items-center gap-2">
                  <Mic className="w-4 h-4 text-[#FF5A1F]" strokeWidth={1.75} aria-hidden="true" />
                  <span>الاستماع الصوتي المستمر</span>
                </h3>
                <p className="text-sm text-[#4B5563] dark:text-[#94A3B8]">
                  بيسمع أوامرك تلقائي بدون لمس
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={settings.handsFreeVoice}
                onClick={handleToggleHandsFree}
                className={`interactive-control min-h-[48px] min-w-[104px] px-5 rounded-2xl font-bold text-sm cursor-pointer shrink-0 border whitespace-nowrap ${
                  settings.handsFreeVoice
                    ? 'bg-[#FF5A1F] border-[#FF5A1F] text-white'
                    : 'bg-white dark:bg-[#0F172A] border-[#E5E7EB] dark:border-[#334155] text-[#4B5563] dark:text-[#94A3B8]'
                }`}
              >
                {settings.handsFreeVoice ? 'شغال' : 'متوقف'}
              </button>
            </div>

            <div className="flex items-center justify-between gap-4">
              <div className="space-y-0.5">
                <h3 className="text-base font-bold text-[#111827] dark:text-[#F8FAFC] flex items-center gap-2">
                  <Zap
                    className="w-4 h-4 text-[#111827] dark:text-[#F8FAFC]"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                  <span>فلاش تلقائي في الضلمة</span>
                </h3>
                <p className="text-sm text-[#4B5563] dark:text-[#94A3B8]">
                  بينور الكشاف تلقائي لو الإضاءة ضعيفة
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={settings.autoTorch}
                onClick={handleToggleAutoTorch}
                className={`interactive-control min-h-[48px] min-w-[104px] px-5 rounded-2xl font-bold text-sm cursor-pointer shrink-0 border whitespace-nowrap ${
                  settings.autoTorch
                    ? 'bg-[#FF5A1F] border-[#FF5A1F] text-white'
                    : 'bg-white dark:bg-[#0F172A] border-[#E5E7EB] dark:border-[#334155] text-[#4B5563] dark:text-[#94A3B8]'
                }`}
              >
                {settings.autoTorch ? 'شغال' : 'متوقف'}
              </button>
            </div>
          </section>

          {/* Speech Rate */}
          <section className="py-5 space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-base font-bold text-[#111827] dark:text-[#F8FAFC] flex items-center gap-2">
                <Volume2
                  className="w-4 h-4 text-[#111827] dark:text-[#F8FAFC]"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
                <span>سرعة الصوت</span>
              </h3>
              <span className="text-sm font-bold text-[#FF5A1F] tabular-nums">
                {settings.speechRate.toFixed(2)}×
              </span>
            </div>

            <div className="grid grid-cols-3 gap-2.5" role="group" aria-label="اختيار سرعة الصوت">
              {[
                {label: 'بطيء', value: 0.8},
                {label: 'متوسط', value: 1.0},
                {label: 'سريع', value: 1.25},
              ].map((opt) => {
                const active = Math.abs(settings.speechRate - opt.value) < 0.08;
                return (
                  <button
                    key={opt.label}
                    type="button"
                    onClick={() => handleRateChange(opt.value)}
                    aria-pressed={active}
                    className={`interactive-control min-h-[48px] px-3 rounded-2xl font-bold text-sm cursor-pointer border whitespace-nowrap ${
                      active
                        ? 'bg-[#FF5A1F] border-[#FF5A1F] text-white'
                        : 'bg-white dark:bg-[#0F172A] border-[#E5E7EB] dark:border-[#334155] text-[#111827] dark:text-[#F8FAFC]'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>

            <input
              type="range"
              min={0.7}
              max={1.4}
              step={0.05}
              value={settings.speechRate}
              onChange={(e) => handleRateChange(parseFloat(e.target.value))}
              aria-label="شريط ضبط سرعة الصوت"
              className="w-full h-2.5 accent-[#FF5A1F] cursor-pointer"
            />
          </section>

          {/* Vibration & Interval */}
          <section className="py-5 space-y-4">
            <div className="flex items-center justify-between gap-4">
              <div className="space-y-0.5">
                <h3 className="text-base font-bold text-[#111827] dark:text-[#F8FAFC] flex items-center gap-2">
                  <Smartphone
                    className="w-4 h-4 text-[#111827] dark:text-[#F8FAFC]"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                  <span>الاهتزاز التنبيهي</span>
                </h3>
                <p className="text-sm text-[#4B5563] dark:text-[#94A3B8]">
                  اهتزاز عند التفاعل واقتراب العوائق
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={settings.vibrationEnabled}
                onClick={handleToggleVibration}
                className={`interactive-control min-h-[48px] min-w-[104px] px-5 rounded-2xl font-bold text-sm cursor-pointer shrink-0 border whitespace-nowrap ${
                  settings.vibrationEnabled
                    ? 'bg-[#FF5A1F] border-[#FF5A1F] text-white'
                    : 'bg-white dark:bg-[#0F172A] border-[#E5E7EB] dark:border-[#334155] text-[#4B5563] dark:text-[#94A3B8]'
                }`}
              >
                {settings.vibrationEnabled ? 'شغال' : 'متوقف'}
              </button>
            </div>

            <div className="space-y-2.5">
              <h3 className="text-sm font-bold text-[#111827] dark:text-[#F8FAFC]">
                فاصل منع التكرار التلقائي
              </h3>
              <div className="grid grid-cols-3 gap-2.5" role="group" aria-label="فاصل الوصف التلقائي">
                {[
                  {label: '٣ ثواني', value: 3000},
                  {label: '٤.٥ ثانية', value: 4500},
                  {label: '٧ ثواني', value: 7000},
                ].map((opt) => {
                  const active = settings.announceIntervalMs === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => handleIntervalChange(opt.value)}
                      aria-pressed={active}
                      className={`interactive-control min-h-[48px] px-3 rounded-2xl font-bold text-sm cursor-pointer border whitespace-nowrap ${
                        active
                          ? 'bg-[#FF5A1F] border-[#FF5A1F] text-white'
                          : 'bg-white dark:bg-[#0F172A] border-[#E5E7EB] dark:border-[#334155] text-[#111827] dark:text-[#F8FAFC]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </section>

          {/* Offline AI Preparation & Install */}
          <section className="py-5 space-y-3.5">
            <h3 className="text-base font-bold text-[#111827] dark:text-[#F8FAFC] flex items-center gap-2">
              <HardDriveDownload
                className="w-4 h-4 text-[#111827] dark:text-[#F8FAFC]"
                strokeWidth={1.75}
                aria-hidden="true"
              />
              <span>العمل من غير نت (وضع الطيران)</span>
            </h3>

            <p className="text-sm text-[#4B5563] dark:text-[#94A3B8]">
              نموذج الرؤية:{' '}
              <strong
                className={visionCached ? 'text-[#111827] dark:text-[#F8FAFC]' : 'text-[#FF5A1F]'}
              >
                {visionCached ? 'جاهز محلياً' : 'بيتحمّل عند التشغيل'}
              </strong>
              {' · '}
              قارئ الكلام:{' '}
              <strong
                className={ocrCached ? 'text-[#111827] dark:text-[#F8FAFC]' : 'text-[#FF5A1F]'}
              >
                {ocrCached ? 'جاهز محلياً' : 'بيتحمّل عند القراءة'}
              </strong>
            </p>

            <button
              type="button"
              disabled={isCachingModels}
              onClick={() => {
                triggerHaptic(40, settings.vibrationEnabled);
                onPreloadOfflineModels();
              }}
              className="interactive-control w-full min-h-[50px] px-5 rounded-2xl bg-white dark:bg-[#0F172A] border border-[#E5E7EB] dark:border-[#334155] text-[#111827] dark:text-[#F8FAFC] font-bold text-sm inline-flex items-center justify-center gap-2 hover:border-[#FF5A1F] disabled:opacity-60 cursor-pointer"
            >
              <Download className="w-4 h-4 text-[#FF5A1F]" strokeWidth={1.75} aria-hidden="true" />
              <span>
                {isCachingModels ? 'جاري تجهيز النماذج على جهازك...' : 'جهّز النماذج للشغل بدون نت'}
              </span>
            </button>

            <PWAInstallButton vibrationEnabled={settings.vibrationEnabled} fullWidth alwaysShow />
          </section>

          {/* Safety Disclaimer */}
          <section className="pt-5 space-y-3">
            <div className="flex items-start gap-2.5 text-sm text-[#4B5563] dark:text-[#94A3B8]">
              <ShieldAlert
                className="w-5 h-5 text-[#FF5A1F] shrink-0 mt-0.5"
                strokeWidth={1.75}
                aria-hidden="true"
              />
              <p className="leading-relaxed">
                وصلني أداة مساعدة ذكية ومبيغنيش عن العصا البيضاء أو كلب الإرشاد.
              </p>
            </div>
            <button
              type="button"
              onClick={handleSpeakSafety}
              className="interactive-control w-full min-h-[50px] px-5 rounded-2xl bg-white dark:bg-[#0F172A] border border-[#E5E7EB] dark:border-[#334155] text-[#111827] dark:text-[#F8FAFC] font-bold text-sm inline-flex items-center justify-center gap-2 hover:border-[#FF5A1F] cursor-pointer"
            >
              <Volume2 className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
              <span>اسمع تنبيه السلامة</span>
            </button>
          </section>
        </div>
      </div>
    </div>
  );
};
