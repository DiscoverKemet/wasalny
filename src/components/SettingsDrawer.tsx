import React, {useState} from 'react';
import {
  X,
  Check,
  Volume2,
  Smartphone,
  Download,
  ShieldAlert,
  HardDriveDownload,
  Mic,
  Zap,
} from 'lucide-react';
import {sanitizeText, triggerHaptic, type UserSettings} from '../modules/storage';
import {voiceEngine} from '../modules/voice-engine';
import {PWAInstallButton} from './PWAInstallButton';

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

  const handleSaveName = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = sanitizeText(nameDraft, 30);
    if (!cleaned) return;
    triggerHaptic(40, settings.vibrationEnabled);
    onUpdateSettings({...settings, userName: cleaned});
    setSavedFeedback(true);
    voiceEngine.speak(`تم تحديث الاسم إلى ${cleaned}.`, {rate: settings.speechRate});
    setTimeout(() => setSavedFeedback(false), 2500);
  };

  const handleRateChange = (newRate: number) => {
    triggerHaptic(35, settings.vibrationEnabled);
    onUpdateSettings({...settings, speechRate: newRate});
    const label = newRate < 0.9 ? 'بطيئة' : newRate > 1.1 ? 'سريعة' : 'متوسطة';
    voiceEngine.speak(`سرعة الصوت الآن ${label}.`, {rate: newRate});
  };

  const handleToggleHandsFree = () => {
    const next = !settings.handsFreeVoice;
    triggerHaptic(40, settings.vibrationEnabled);
    onUpdateSettings({...settings, handsFreeVoice: next});
    voiceEngine.speak(
      next
        ? 'تم تفعيل الاستماع الصوتي المستمر بدون لمس الشاشة.'
        : 'تم إيقاف الاستماع المستمر، استخدم زر الميكروفون أو النقر المزدوج عند الحاجة.',
      {rate: settings.speechRate},
    );
  };

  const handleToggleAutoTorch = () => {
    const next = !settings.autoTorch;
    triggerHaptic(40, settings.vibrationEnabled);
    onUpdateSettings({...settings, autoTorch: next});
    voiceEngine.speak(
      next ? 'تم تفعيل تشغيل الفلاش تلقائياً في الإضاءة الضعيفة.' : 'تم إيقاف الفلاش التلقائي.',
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
    voiceEngine.speak(`سيتم تجديد الوصف التلقائي كل ${sec} ثوانٍ.`, {rate: settings.speechRate});
  };

  const handleSpeakSafety = () => {
    triggerHaptic(40, settings.vibrationEnabled);
    voiceEngine.speak(
      'وصلني أداة مساعدة ذكية ولا تغني عن العصا البيضاء أو كلب الإرشاد.',
      {rate: settings.speechRate},
    );
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-drawer-title"
      dir="rtl"
      className="fixed inset-0 z-50 flex justify-end bg-black/75 backdrop-blur-sm"
    >
      <div className="w-full max-w-lg h-full overflow-y-auto bg-[#0B132B] border-r border-white/10 p-6 sm:p-8 space-y-6 shadow-2xl">
        <div className="flex items-center justify-between gap-4 pb-4 border-b border-white/10">
          <h2 id="settings-drawer-title" className="text-2xl font-extrabold text-white">
            الإعدادات والتحكم الصوتي
          </h2>
          <button
            type="button"
            onClick={() => {
              triggerHaptic(40, settings.vibrationEnabled);
              onClose();
            }}
            aria-label="إغلاق الإعدادات"
            className="min-h-[52px] min-w-[52px] flex items-center justify-center rounded-2xl bg-[#1C2541] border border-white/10 text-white hover:bg-[#243054] cursor-pointer"
          >
            <X className="w-6 h-6" aria-hidden="true" />
          </button>
        </div>

        {/* Edit Name */}
        <form
          onSubmit={handleSaveName}
          className="rounded-3xl bg-[#1C2541] border border-white/8 p-5 space-y-4"
        >
          <label htmlFor="settings-name-input" className="block text-xl font-bold text-white">
            تغيير الاسم الشخصي
          </label>
          <div className="flex flex-col sm:flex-row gap-3">
            <input
              id="settings-name-input"
              type="text"
              maxLength={30}
              value={nameDraft}
              onChange={(e) => setNameDraft(e.target.value)}
              aria-label="الاسم الشخصي"
              className="flex-1 min-h-[60px] px-4 rounded-2xl bg-[#0B132B] border border-white/15 text-lg font-bold text-white focus:border-[#3A86FF] focus:outline-none"
            />
            <button
              type="submit"
              aria-label="حفظ الاسم الجديد"
              className="min-h-[60px] px-6 rounded-2xl bg-[#3A86FF] text-white font-bold text-lg inline-flex items-center justify-center gap-2 hover:bg-[#2F75EA] cursor-pointer whitespace-nowrap shrink-0"
            >
              <Check className="w-5 h-5" aria-hidden="true" />
              <span>{savedFeedback ? 'تم الحفظ' : 'حفظ الاسم'}</span>
            </button>
          </div>
        </form>

        {/* Hands-Free Voice & Auto Torch */}
        <section className="rounded-3xl bg-[#1C2541] border border-white/8 p-5 space-y-5">
          <div className="flex items-center justify-between gap-4">
            <div className="space-y-1">
              <h3 className="text-xl font-bold text-white flex items-center gap-2">
                <Mic className="w-5 h-5 text-[#FFD166]" aria-hidden="true" />
                <span>الاستماع الصوتي المستمر</span>
              </h3>
              <p className="text-sm text-slate-300">
                ينتظر أوامرك تلقائياً بدون لمس الشاشة ويتوقف مؤقتاً أثناء نطق التطبيق
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={settings.handsFreeVoice}
              onClick={handleToggleHandsFree}
              className={`min-h-[56px] min-w-[92px] px-4 rounded-2xl font-bold text-base transition-colors cursor-pointer shrink-0 ${
                settings.handsFreeVoice
                  ? 'bg-[#3A86FF] text-white'
                  : 'bg-[#0B132B] text-slate-300 border border-white/15'
              }`}
            >
              {settings.handsFreeVoice ? 'مُفعّل' : 'متوقف'}
            </button>
          </div>

          <div className="pt-4 border-t border-white/10 flex items-center justify-between gap-4">
            <div className="space-y-1">
              <h3 className="text-xl font-bold text-white flex items-center gap-2">
                <Zap className="w-5 h-5 text-[#FFD166]" aria-hidden="true" />
                <span>فلاش تلقائي في الظلام</span>
              </h3>
              <p className="text-sm text-slate-300">يضيء الكشاف عند ضعف الإضاءة (على الأجهزة المدعومة)</p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={settings.autoTorch}
              onClick={handleToggleAutoTorch}
              className={`min-h-[56px] min-w-[92px] px-4 rounded-2xl font-bold text-base transition-colors cursor-pointer shrink-0 ${
                settings.autoTorch
                  ? 'bg-[#3A86FF] text-white'
                  : 'bg-[#0B132B] text-slate-300 border border-white/15'
              }`}
            >
              {settings.autoTorch ? 'مُفعّل' : 'متوقف'}
            </button>
          </div>
        </section>

        {/* Speech Rate */}
        <section className="rounded-3xl bg-[#1C2541] border border-white/8 p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xl font-bold text-white flex items-center gap-2">
              <Volume2 className="w-5 h-5 text-[#3A86FF]" aria-hidden="true" />
              <span>سرعة الصوت</span>
            </h3>
            <span className="text-base font-bold text-[#FFD166] tabular-nums">
              {settings.speechRate.toFixed(2)}×
            </span>
          </div>

          <div className="grid grid-cols-3 gap-3" role="group" aria-label="اختيار سرعة الصوت">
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
                  className={`min-h-[60px] rounded-2xl font-bold text-lg transition-all cursor-pointer ${
                    active
                      ? 'bg-[#3A86FF] text-white shadow-md'
                      : 'bg-[#0B132B] text-slate-200 border border-white/10 hover:bg-[#243054]'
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
            className="w-full h-3 accent-[#3A86FF] cursor-pointer"
          />
        </section>

        {/* Vibration & Interval */}
        <section className="rounded-3xl bg-[#1C2541] border border-white/8 p-5 space-y-5">
          <div className="flex items-center justify-between gap-4">
            <div className="space-y-1">
              <h3 className="text-xl font-bold text-white flex items-center gap-2">
                <Smartphone className="w-5 h-5 text-[#3A86FF]" aria-hidden="true" />
                <span>الاهتزاز التنبيهي</span>
              </h3>
              <p className="text-sm text-slate-300">اهتزاز عند الضغط وعند اقتراب عائق</p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={settings.vibrationEnabled}
              onClick={handleToggleVibration}
              className={`min-h-[56px] min-w-[92px] px-4 rounded-2xl font-bold text-base transition-colors cursor-pointer shrink-0 ${
                settings.vibrationEnabled
                  ? 'bg-[#3A86FF] text-white'
                  : 'bg-[#0B132B] text-slate-300 border border-white/15'
              }`}
            >
              {settings.vibrationEnabled ? 'مُفعّل' : 'متوقف'}
            </button>
          </div>

          <div className="pt-4 border-t border-white/10 space-y-3">
            <h3 className="text-xl font-bold text-white">فاصل منع التكرار التلقائي</h3>
            <div className="grid grid-cols-3 gap-3" role="group" aria-label="فاصل الوصف التلقائي">
              {[
                {label: '٣ ثوانٍ', value: 3000},
                {label: '٤.٥ ثانية', value: 4500},
                {label: '٧ ثوانٍ', value: 7000},
              ].map((opt) => {
                const active = settings.announceIntervalMs === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => handleIntervalChange(opt.value)}
                    aria-pressed={active}
                    className={`min-h-[60px] rounded-2xl font-bold text-base transition-all cursor-pointer ${
                      active
                        ? 'bg-[#3A86FF] text-white'
                        : 'bg-[#0B132B] text-slate-200 border border-white/10 hover:bg-[#243054]'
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
        <section className="rounded-3xl bg-[#1C2541] border border-white/8 p-5 space-y-4">
          <h3 className="text-xl font-bold text-white flex items-center gap-2">
            <HardDriveDownload className="w-5 h-5 text-[#3A86FF]" aria-hidden="true" />
            <span>العمل بدون إنترنت (وضع الطيران)</span>
          </h3>

          <div className="space-y-2 text-base text-slate-200">
            <p>
              نموذج الرؤية الدقيقة:{' '}
              <strong className={visionCached ? 'text-emerald-400' : 'text-[#FFD166]'}>
                {visionCached ? 'جاهز محلياً' : 'يُحمّل عند التشغيل أو التجهيز'}
              </strong>
            </p>
            <p>
              نموذج قراءة النصوص (عربي/إنجليزي):{' '}
              <strong className={ocrCached ? 'text-emerald-400' : 'text-[#FFD166]'}>
                {ocrCached ? 'جاهز محلياً' : 'يُحمّل عند القراءة أو التجهيز'}
              </strong>
            </p>
          </div>

          <button
            type="button"
            disabled={isCachingModels}
            onClick={() => {
              triggerHaptic(40, settings.vibrationEnabled);
              onPreloadOfflineModels();
            }}
            className="w-full min-h-[64px] rounded-2xl bg-[#0B132B] border border-[#3A86FF]/50 text-white font-bold text-lg inline-flex items-center justify-center gap-2 hover:bg-[#3A86FF]/15 disabled:opacity-60 cursor-pointer"
          >
            <Download className="w-5 h-5 text-[#3A86FF]" aria-hidden="true" />
            <span>
              {isCachingModels
                ? 'جاري تجهيز النماذج محلياً...'
                : 'تجهيز وحفظ النماذج لوضع الطيران'}
            </span>
          </button>

          <PWAInstallButton vibrationEnabled={settings.vibrationEnabled} fullWidth />
        </section>

        {/* Safety Disclaimer */}
        <section className="rounded-3xl bg-[#1C2541] border border-[#FFD166]/30 p-5 space-y-3">
          <div className="flex items-start gap-3">
            <ShieldAlert className="w-6 h-6 text-[#FFD166] shrink-0 mt-0.5" aria-hidden="true" />
            <div className="space-y-2">
              <h3 className="text-xl font-bold text-[#FFD166]">تنبيه السلامة</h3>
              <p className="text-base text-slate-200 leading-relaxed">
                وصلني أداة مساعدة ذكية ولا تغني عن العصا البيضاء أو كلب الإرشاد.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleSpeakSafety}
            className="w-full min-h-[56px] rounded-2xl bg-[#0B132B] text-[#FFD166] font-bold text-base inline-flex items-center justify-center gap-2 hover:bg-white/5 cursor-pointer"
          >
            <Volume2 className="w-5 h-5" aria-hidden="true" />
            <span>قراءة التنبيه صوتياً</span>
          </button>
        </section>
      </div>
    </div>
  );
};
