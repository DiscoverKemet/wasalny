import React, {useState} from 'react';
import {
  AudioLines,
  Check,
  Download,
  Globe,
  HardDriveDownload,
  Mic,
  ShieldAlert,
  Smartphone,
  SunMoon,
  Volume2,
  X,
  Zap,
} from 'lucide-react';
import {
  ARABIC_DIALECTS,
  getDialectCopy,
  getDialectDefinition,
  getVoicePersona,
  VOICE_PERSONAS,
  type ArabicDialect,
  type VoicePersonaId,
} from '../modules/dialect-voices';
import {sanitizeText, triggerHaptic, type UserSettings} from '../modules/storage';
import {voiceEngine} from '../modules/voice-engine';
import {PWAInstallButton} from './PWAInstallButton';
import {UiverseAnimatedInput} from './uiverse/UiverseAnimatedInput';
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
    voiceEngine.setVoiceConfig(nextDialect, settings.voiceName);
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
    voiceEngine.setVoiceConfig(settings.dialect, nextVoice);
    const persona = getVoicePersona(nextVoice);
    voiceEngine.speak(persona.sampleGreeting(settings.dialect), {
      rate: settings.speechRate,
      dialect: settings.dialect,
      voiceName: nextVoice,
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
      <div className="w-full max-w-lg max-h-[92dvh] overflow-y-auto bg-white dark:bg-[#1E293B] rounded-t-3xl sm:rounded-3xl border border-[#E5E7EB] dark:border-[#334155] p-6 shadow-xl">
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
            className="interactive-control min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl bg-[#F8F9FA] dark:bg-[#0F172A] border border-[#E5E7EB] dark:border-[#334155] text-[#111827] dark:text-[#F8FAFC] hover:bg-white dark:hover:bg-[#334155]/40 cursor-pointer"
          >
            <X className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>

        <div className="divide-y divide-[#E5E7EB] dark:divide-[#334155]">
          {/* Edit Name */}
          <form onSubmit={handleSaveName} className="py-5 space-y-3">
            <div className="flex flex-col sm:flex-row items-stretch sm:items-end gap-2.5">
              <div className="flex-1">
                <UiverseAnimatedInput
                  id="settings-name-input"
                  label="الاسم الشخصي"
                  value={nameDraft}
                  onChange={setNameDraft}
                  maxLength={30}
                  required={false}
                />
              </div>
              <button
                type="submit"
                aria-label="حفظ الاسم الجديد"
                className="interactive-control min-h-[46px] px-5 rounded-2xl bg-[#FF5A1F] text-white font-bold text-sm inline-flex items-center justify-center gap-2 hover:bg-[#E04810] cursor-pointer whitespace-nowrap shrink-0"
              >
                <Check className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                <span>{savedFeedback ? 'تم الحفظ' : 'احفظ الاسم'}</span>
              </button>
            </div>
          </form>

          {/* Dialect Selector */}
          <section className="py-5 space-y-3">
            <h3 className="text-base font-bold text-[#111827] dark:text-[#F8FAFC] flex items-center gap-2">
              <Globe className="w-4 h-4 text-[#FF5A1F]" strokeWidth={1.75} aria-hidden="true" />
              <span>اللهجة المفضلة</span>
            </h3>
            <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
              {ARABIC_DIALECTS.map((d) => {
                const active = settings.dialect === d.id;
                return (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => handleDialectChange(d.id)}
                    aria-pressed={active}
                    className={`interactive-control min-h-[44px] px-2 rounded-xl font-bold text-xs cursor-pointer border ${
                      active
                        ? 'bg-[#FF5A1F] border-[#FF5A1F] text-white'
                        : 'bg-[#F8F9FA] dark:bg-[#0F172A] border-[#E5E7EB] dark:border-[#334155] text-[#111827] dark:text-[#F8FAFC]'
                    }`}
                  >
                    {d.label}
                  </button>
                );
              })}
            </div>
          </section>

          {/* Realistic Voice Persona Picker */}
          <section className="py-5 space-y-3">
            <h3 className="text-base font-bold text-[#111827] dark:text-[#F8FAFC] flex items-center gap-2">
              <AudioLines className="w-4 h-4 text-[#FF5A1F]" strokeWidth={1.75} aria-hidden="true" />
              <span>الصوت الواقعي</span>
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {VOICE_PERSONAS.map((v) => {
                const active = settings.voiceName === v.id;
                return (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => handleVoiceChange(v.id)}
                    aria-pressed={active}
                    className={`interactive-control min-h-[50px] px-3.5 py-2 rounded-xl border text-right flex items-center justify-between gap-2 cursor-pointer ${
                      active
                        ? 'bg-[#FFF5F0] dark:bg-[#FF5A1F]/15 border-[#FF5A1F] text-[#111827] dark:text-[#F8FAFC]'
                        : 'bg-[#F8F9FA] dark:bg-[#0F172A] border-[#E5E7EB] dark:border-[#334155] text-[#111827] dark:text-[#F8FAFC]'
                    }`}
                  >
                    <div>
                      <p className="text-sm font-extrabold">{v.nameAr}</p>
                      <p className="text-[11px] text-[#4B5563] dark:text-[#94A3B8]">{v.roleAr}</p>
                    </div>
                    <Volume2
                      className={`w-4 h-4 shrink-0 ${
                        active ? 'text-[#FF5A1F]' : 'text-[#9CA3AF] dark:text-[#64748B]'
                      }`}
                      strokeWidth={1.75}
                      aria-hidden="true"
                    />
                  </button>
                );
              })}
            </div>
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
                className={`interactive-control min-h-[44px] min-w-[84px] px-4 rounded-xl font-bold text-sm cursor-pointer shrink-0 border ${
                  settings.handsFreeVoice
                    ? 'bg-[#FF5A1F] border-[#FF5A1F] text-white'
                    : 'bg-[#F8F9FA] dark:bg-[#0F172A] border-[#E5E7EB] dark:border-[#334155] text-[#4B5563] dark:text-[#94A3B8]'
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
                className={`interactive-control min-h-[44px] min-w-[84px] px-4 rounded-xl font-bold text-sm cursor-pointer shrink-0 border ${
                  settings.autoTorch
                    ? 'bg-[#FF5A1F] border-[#FF5A1F] text-white'
                    : 'bg-[#F8F9FA] dark:bg-[#0F172A] border-[#E5E7EB] dark:border-[#334155] text-[#4B5563] dark:text-[#94A3B8]'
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
                    className={`interactive-control min-h-[46px] rounded-xl font-bold text-sm cursor-pointer border ${
                      active
                        ? 'bg-[#FF5A1F] border-[#FF5A1F] text-white'
                        : 'bg-[#F8F9FA] dark:bg-[#0F172A] border-[#E5E7EB] dark:border-[#334155] text-[#111827] dark:text-[#F8FAFC]'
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
                className={`interactive-control min-h-[44px] min-w-[84px] px-4 rounded-xl font-bold text-sm cursor-pointer shrink-0 border ${
                  settings.vibrationEnabled
                    ? 'bg-[#FF5A1F] border-[#FF5A1F] text-white'
                    : 'bg-[#F8F9FA] dark:bg-[#0F172A] border-[#E5E7EB] dark:border-[#334155] text-[#4B5563] dark:text-[#94A3B8]'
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
                      className={`interactive-control min-h-[46px] rounded-xl font-bold text-sm cursor-pointer border ${
                        active
                          ? 'bg-[#FF5A1F] border-[#FF5A1F] text-white'
                          : 'bg-[#F8F9FA] dark:bg-[#0F172A] border-[#E5E7EB] dark:border-[#334155] text-[#111827] dark:text-[#F8FAFC]'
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
              className="interactive-control w-full min-h-[50px] rounded-2xl bg-[#F8F9FA] dark:bg-[#0F172A] border border-[#E5E7EB] dark:border-[#334155] text-[#111827] dark:text-[#F8FAFC] font-bold text-sm inline-flex items-center justify-center gap-2 hover:bg-white dark:hover:bg-[#334155]/40 disabled:opacity-60 cursor-pointer"
            >
              <Download className="w-4 h-4 text-[#FF5A1F]" strokeWidth={1.75} aria-hidden="true" />
              <span>
                {isCachingModels ? 'جاري تجهيز النماذج على جهازك...' : 'جهّز النماذج للشغل بدون نت'}
              </span>
            </button>

            <PWAInstallButton vibrationEnabled={settings.vibrationEnabled} fullWidth />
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
              className="interactive-control w-full min-h-[46px] rounded-2xl bg-[#F8F9FA] dark:bg-[#0F172A] border border-[#E5E7EB] dark:border-[#334155] text-[#111827] dark:text-[#F8FAFC] font-semibold text-sm inline-flex items-center justify-center gap-2 hover:bg-white dark:hover:bg-[#334155]/40 cursor-pointer"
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
