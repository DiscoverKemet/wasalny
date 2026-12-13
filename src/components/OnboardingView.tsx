import React, {useCallback, useEffect, useRef, useState} from 'react';
import {
  ArrowLeft,
  AudioLines,
  Eye,
  Globe,
  Mic,
  Phone,
  ShieldAlert,
  Volume2,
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
import {sanitizeText, triggerHaptic} from '../modules/storage';
import {voiceEngine} from '../modules/voice-engine';
import {UiverseAnimatedInput} from './uiverse/UiverseAnimatedInput';
import {UiverseThemeSwitch} from './uiverse/UiverseThemeSwitch';

interface OnboardingViewProps {
  initialDialect: ArabicDialect;
  initialVoiceName: VoicePersonaId;
  isLightTheme: boolean;
  onToggleTheme: () => void;
  onComplete: (payload: {
    userName: string;
    dialect: ArabicDialect;
    voiceName: VoicePersonaId;
  }) => void;
}

export const OnboardingView: React.FC<OnboardingViewProps> = ({
  initialDialect,
  initialVoiceName,
  isLightTheme,
  onToggleTheme,
  onComplete,
}) => {
  const [dialect, setDialect] = useState<ArabicDialect>(initialDialect);
  const [voiceName, setVoiceName] = useState<VoicePersonaId>(initialVoiceName);
  const [nameInput, setNameInput] = useState('');
  const [isListeningName, setIsListeningName] = useState(false);
  const [voiceFeedback, setVoiceFeedback] = useState(() => getDialectCopy(initialDialect).onboardingSubtitle);
  const [logoError, setLogoError] = useState(false);

  const hasCompletedRef = useRef(false);
  const startedVoiceRef = useRef(false);
  const dialectRef = useRef(dialect);
  const voiceRef = useRef(voiceName);

  useEffect(() => {
    dialectRef.current = dialect;
    voiceRef.current = voiceName;
    voiceEngine.setVoiceConfig(dialect, voiceName);
  }, [dialect, voiceName]);

  const completeWithVoiceName = useCallback(
    (rawName: string, overrideDialect?: ArabicDialect, overrideVoice?: VoicePersonaId) => {
      if (hasCompletedRef.current) return;
      const cleaned = sanitizeText(rawName, 30);
      if (!cleaned) return;
      hasCompletedRef.current = true;
      const finalDialect = overrideDialect ?? dialectRef.current;
      const finalVoice = overrideVoice ?? voiceRef.current;
      triggerHaptic([50, 40, 50], true);
      setNameInput(cleaned);
      setVoiceFeedback(`أهلاً يا ${cleaned}، بنفتح وصلني دلوقتي.`);
      onComplete({
        userName: cleaned,
        dialect: finalDialect,
        voiceName: finalVoice,
      });
    },
    [onComplete],
  );

  const startVoiceNameCapture = useCallback(() => {
    if (hasCompletedRef.current) return;
    if (!voiceEngine.isSpeechRecognitionSupported()) {
      const msg = 'التعرف الصوتي مش متاح في المتصفح ده، اكتب اسمك الأول.';
      setVoiceFeedback(msg);
      voiceEngine.speak(msg, {
        dialect: dialectRef.current,
        voiceName: voiceRef.current,
      });
      return;
    }

    setIsListeningName(true);
    setVoiceFeedback('أنا سامعك دلوقتي... قولي لهجتك أو اسمك الأول.');

    voiceEngine.listenOnce({
      onResult: (cmd) => {
        const intent = voiceEngine.extractOnboardingIntent(cmd.rawTranscript);
        let nextDialect = dialectRef.current;
        let nextVoice = voiceRef.current;

        if (intent.dialect) {
          nextDialect = intent.dialect;
          dialectRef.current = intent.dialect;
          setDialect(intent.dialect);
        }
        if (intent.voiceName) {
          nextVoice = intent.voiceName;
          voiceRef.current = intent.voiceName;
          setVoiceName(intent.voiceName);
        }
        voiceEngine.setVoiceConfig(nextDialect, nextVoice);

        if (intent.userName) {
          completeWithVoiceName(intent.userName, nextDialect, nextVoice);
          return;
        }

        const copy = getDialectCopy(nextDialect);
        if (intent.dialect) {
          const dLabel = getDialectDefinition(intent.dialect).label;
          const promptMsg = copy.onboardingSwitchDialectPromptName(dLabel);
          setVoiceFeedback(promptMsg);
          voiceEngine.speak(promptMsg, {
            dialect: nextDialect,
            voiceName: nextVoice,
            onEnd: () => {
              if (!hasCompletedRef.current) startVoiceNameCapture();
            },
          });
          return;
        }

        if (intent.voiceName) {
          const vLabel = getVoicePersona(intent.voiceName).nameAr;
          const promptMsg = copy.onboardingSwitchVoicePromptName(vLabel);
          setVoiceFeedback(promptMsg);
          voiceEngine.speak(promptMsg, {
            dialect: nextDialect,
            voiceName: nextVoice,
            onEnd: () => {
              if (!hasCompletedRef.current) startVoiceNameCapture();
            },
          });
          return;
        }

        const retryMsg = copy.onboardingHeardNothing;
        setVoiceFeedback(retryMsg);
        voiceEngine.speak(retryMsg, {
          dialect: nextDialect,
          voiceName: nextVoice,
        });
      },
      onError: (errMsg) => {
        setVoiceFeedback(errMsg);
        voiceEngine.speak(errMsg, {
          dialect: dialectRef.current,
          voiceName: voiceRef.current,
        });
      },
      onEnd: () => {
        setIsListeningName(false);
      },
    });
  }, [completeWithVoiceName]);

  const startVoiceGreetingAndListen = useCallback(() => {
    if (hasCompletedRef.current) return;
    startedVoiceRef.current = true;
    triggerHaptic(40, true);
    const copy = getDialectCopy(dialectRef.current);
    setVoiceFeedback(copy.onboardingGreeting);
    voiceEngine.speak(copy.onboardingGreeting, {
      rate: 0.98,
      dialect: dialectRef.current,
      voiceName: voiceRef.current,
      onEnd: () => {
        if (!hasCompletedRef.current) {
          startVoiceNameCapture();
        }
      },
    });
  }, [startVoiceNameCapture]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (!startedVoiceRef.current && !hasCompletedRef.current) {
        startVoiceGreetingAndListen();
      }
    }, 450);

    return () => {
      window.clearTimeout(timer);
      voiceEngine.stopAll();
    };
  }, [startVoiceGreetingAndListen]);

  const handleSelectDialect = (nextDialect: ArabicDialect) => {
    triggerHaptic(35, true);
    setDialect(nextDialect);
    dialectRef.current = nextDialect;
    voiceEngine.setVoiceConfig(nextDialect, voiceRef.current);
    const def = getDialectDefinition(nextDialect);
    setVoiceFeedback(def.sampleLine);
    voiceEngine.speak(def.sampleLine, {
      dialect: nextDialect,
      voiceName: voiceRef.current,
      onEnd: () => {
        if (!hasCompletedRef.current && !nameInput.trim()) {
          startVoiceNameCapture();
        }
      },
    });
  };

  const handleSelectVoice = (nextVoice: VoicePersonaId) => {
    triggerHaptic(35, true);
    setVoiceName(nextVoice);
    voiceRef.current = nextVoice;
    voiceEngine.setVoiceConfig(dialectRef.current, nextVoice);
    const persona = getVoicePersona(nextVoice);
    const sample = persona.sampleGreeting(dialectRef.current);
    setVoiceFeedback(sample);
    voiceEngine.speak(sample, {
      dialect: dialectRef.current,
      voiceName: nextVoice,
    });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = sanitizeText(nameInput, 30);
    if (!cleaned) {
      startVoiceGreetingAndListen();
      return;
    }
    completeWithVoiceName(cleaned);
  };

  const copy = getDialectCopy(dialect);

  return (
    <div
      dir="rtl"
      className="min-h-[100dvh] bg-[#F8F9FA] dark:bg-[#0F172A] text-[#111827] dark:text-[#F8FAFC] flex flex-col"
    >
      {/* Top Minimal Brand Header */}
      <header className="bg-white dark:bg-[#1E293B] border-b border-[#E5E7EB] dark:border-[#334155]">
        <div className="max-w-5xl mx-auto px-5 sm:px-8 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            {!logoError ? (
              <img
                src="/assets/aistudio/image_d667797f_6990aff7.jpg"
                alt="شعار وصلني"
                referrerPolicy="no-referrer"
                onError={() => setLogoError(true)}
                className="w-9 h-9 rounded-xl object-cover border border-[#E5E7EB] dark:border-[#334155]"
              />
            ) : (
              <div className="w-9 h-9 rounded-xl bg-[#FF5A1F] text-white flex items-center justify-center font-extrabold">
                و
              </div>
            )}
            <span className="text-lg font-extrabold text-[#111827] dark:text-[#F8FAFC] whitespace-nowrap">
              وصلني
            </span>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            <UiverseThemeSwitch isLight={isLightTheme} onToggle={onToggleTheme} compact />
            <button
              type="button"
              onClick={startVoiceGreetingAndListen}
              aria-label="اسمع التعليمات الصوتية"
              className="interactive-control min-h-[40px] px-3.5 sm:px-4 rounded-xl bg-[#F8F9FA] dark:bg-[#0F172A] border border-[#E5E7EB] dark:border-[#334155] text-xs sm:text-sm font-semibold text-[#111827] dark:text-[#F8FAFC] inline-flex items-center gap-2 hover:bg-white dark:hover:bg-[#334155]/40 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Volume2 className="w-4 h-4 text-[#FF5A1F]" strokeWidth={1.75} aria-hidden="true" />
              <span>اسمع التعليمات</span>
            </button>
          </div>
        </div>
      </header>

      {/* Asymmetric Split Onboarding Stage */}
      <main
        onClick={() => {
          if (!isListeningName && !hasCompletedRef.current) {
            startVoiceGreetingAndListen();
          }
        }}
        className="flex-1 max-w-5xl w-full mx-auto px-5 sm:px-8 py-6 sm:py-10 flex items-center cursor-pointer"
      >
        <div className="w-full grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-start">
          {/* Editorial Intro Column + Live Dialect & Voice Chooser */}
          <section
            onClick={(e) => e.stopPropagation()}
            className="lg:col-span-7 space-y-6 cursor-default"
          >
            <div className="space-y-3">
              <p className="text-sm font-bold text-[#FF5A1F]">
                مساعد بصري وصوتي بالذكاء الاصطناعي بدون لمس
              </p>
              <h1 className="text-3xl sm:text-4xl lg:text-[40px] font-extrabold text-[#111827] dark:text-[#F8FAFC] leading-[1.25] [text-wrap:balance]">
                {copy.onboardingTitle} — بلهجتك وبصوت واقعي تختاره بنفسك
              </h1>
              <p className="text-base text-[#4B5563] dark:text-[#94A3B8] leading-relaxed max-w-xl">
                بيتكلم معاك مصري بشكل افتراضي، وتقدر تغير اللهجة لأي لهجة عربية وتختار الصوت اللي يريحك بالصوت أو اللمس من الصفحة دي مباشرة.
              </p>
            </div>

            {/* Dialect Selector */}
            <div className="surface-card rounded-3xl p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-base font-extrabold text-[#111827] dark:text-[#F8FAFC] flex items-center gap-2">
                  <Globe className="w-4 h-4 text-[#FF5A1F]" strokeWidth={1.75} aria-hidden="true" />
                  <span>اختار لهجة الكلام</span>
                </h2>
                <span className="text-xs font-semibold text-[#4B5563] dark:text-[#94A3B8]">
                  أو قول اسم اللهجة بصوتك
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                {ARABIC_DIALECTS.map((d) => {
                  const active = dialect === d.id;
                  return (
                    <button
                      key={d.id}
                      type="button"
                      onClick={() => handleSelectDialect(d.id)}
                      aria-pressed={active}
                      className={`interactive-control min-h-[48px] px-3 py-2 rounded-2xl border text-center cursor-pointer transition-colors ${
                        active
                          ? 'bg-[#FF5A1F] border-[#FF5A1F] text-white font-bold shadow-xs'
                          : 'bg-[#F8F9FA] dark:bg-[#0F172A] border-[#E5E7EB] dark:border-[#334155] text-[#111827] dark:text-[#F8FAFC] font-semibold hover:border-[#FF5A1F]/50'
                      }`}
                    >
                      <span className="block text-sm">{d.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Realistic Neural Voice Picker */}
            <div className="surface-card rounded-3xl p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-base font-extrabold text-[#111827] dark:text-[#F8FAFC] flex items-center gap-2">
                  <AudioLines className="w-4 h-4 text-[#FF5A1F]" strokeWidth={1.75} aria-hidden="true" />
                  <span>اختار الصوت الواقعي</span>
                </h2>
                <span className="text-xs font-semibold text-[#4B5563] dark:text-[#94A3B8]">
                  أصوات طبيعية بالذكاء الاصطناعي
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {VOICE_PERSONAS.map((v) => {
                  const active = voiceName === v.id;
                  return (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => handleSelectVoice(v.id)}
                      aria-pressed={active}
                      className={`interactive-control min-h-[54px] px-3.5 py-2.5 rounded-2xl border text-right flex items-center justify-between gap-2 cursor-pointer ${
                        active
                          ? 'bg-[#FFF5F0] dark:bg-[#FF5A1F]/15 border-[#FF5A1F] text-[#111827] dark:text-[#F8FAFC]'
                          : 'bg-[#F8F9FA] dark:bg-[#0F172A] border-[#E5E7EB] dark:border-[#334155] text-[#111827] dark:text-[#F8FAFC] hover:border-[#FF5A1F]/50'
                      }`}
                    >
                      <div>
                        <p className="text-sm font-extrabold">{v.nameAr}</p>
                        <p className="text-xs text-[#4B5563] dark:text-[#94A3B8]">{v.roleAr}</p>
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
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
              <div className="flex items-start gap-3">
                <Eye
                  className="w-5 h-5 text-[#111827] dark:text-[#F8FAFC] shrink-0 mt-1"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
                <div className="space-y-0.5">
                  <h3 className="text-sm font-bold text-[#111827] dark:text-[#F8FAFC]">
                    وصف فوري من غير لمس
                  </h3>
                  <p className="text-xs text-[#4B5563] dark:text-[#94A3B8] leading-relaxed">
                    ينبهك لو في عائق قدامك يمين أو شمال على طول.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <Phone
                  className="w-5 h-5 text-[#111827] dark:text-[#F8FAFC] shrink-0 mt-1"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
                <div className="space-y-0.5">
                  <h3 className="text-sm font-bold text-[#111827] dark:text-[#F8FAFC]">
                    تحكم واتصال بالصوت بس
                  </h3>
                  <p className="text-xs text-[#4B5563] dark:text-[#94A3B8] leading-relaxed">
                    سجّل أرقامك واتصل بأهلك بأمر صوتي مباشر.
                  </p>
                </div>
              </div>
            </div>

            <div
              role="note"
              className="flex items-start gap-2.5 text-xs text-[#4B5563] dark:text-[#94A3B8]"
            >
              <ShieldAlert
                className="w-4 h-4 text-[#FF5A1F] shrink-0 mt-0.5"
                strokeWidth={1.75}
                aria-hidden="true"
              />
              <p>وصلني أداة مساعدة ذكية ولا تغني عن العصا البيضاء أو كلب الإرشاد.</p>
            </div>
          </section>

          {/* Name Capture Card (Hands-Free First) */}
          <section className="lg:col-span-5">
            <form
              onSubmit={handleSubmit}
              onClick={(e) => e.stopPropagation()}
              className="surface-card rounded-3xl p-6 sm:p-8 space-y-5"
            >
              <div className="space-y-1.5">
                <h2 className="text-2xl font-extrabold text-[#111827] dark:text-[#F8FAFC]">
                  خلينا نتعرف عليك
                </h2>
                <p className="text-sm text-[#4B5563] dark:text-[#94A3B8]">
                  الميكروفون بيسمعك تلقائي بدون ضغط — قول اسمك الأول أو لهجتك، أو اكتبه هنا.
                </p>
              </div>

              <button
                type="button"
                onClick={startVoiceNameCapture}
                aria-label="قول اسمك أو لهجتك بالميكروفون"
                aria-pressed={isListeningName}
                className={`interactive-control w-full min-h-[60px] px-4 rounded-2xl font-bold text-base inline-flex items-center justify-center gap-2.5 cursor-pointer border ${
                  isListeningName
                    ? 'bg-[#FFF5F0] dark:bg-[#FF5A1F]/15 border-[#FF5A1F] text-[#FF5A1F] animate-subtle-pulse'
                    : 'bg-[#F8F9FA] dark:bg-[#0F172A] border-[#E5E7EB] dark:border-[#334155] text-[#111827] dark:text-[#F8FAFC] hover:bg-white dark:hover:bg-[#334155]/40'
                }`}
              >
                <Mic className="w-5 h-5 shrink-0 text-[#FF5A1F]" strokeWidth={1.75} aria-hidden="true" />
                <span>{isListeningName ? 'سامعك دلوقتي... قول اسمك' : 'قول اسمك ولهجتك بصوتك'}</span>
              </button>

              <div className="pt-1">
                <UiverseAnimatedInput
                  id="onboarding-name-input"
                  label="أو اكتب اسمك الأول (مثال: أحمد)"
                  value={nameInput}
                  onChange={setNameInput}
                  inputMode="text"
                  autoComplete="given-name"
                  maxLength={30}
                  required={false}
                />
              </div>

              <p
                role="status"
                aria-live="polite"
                className="text-sm font-medium text-[#1E293B] dark:text-[#E2E8F0] bg-[#F8F9FA] dark:bg-[#0F172A] border border-[#E5E7EB] dark:border-[#334155] rounded-2xl px-4 py-3 leading-relaxed"
              >
                {voiceFeedback}
              </p>

              <button
                type="submit"
                aria-label="ابدأ رحلتك الآن في وصلني"
                className="interactive-control w-full min-h-[56px] rounded-2xl bg-[#FF5A1F] text-white font-bold text-lg inline-flex items-center justify-center gap-2 hover:bg-[#E04810] cursor-pointer"
              >
                <span>ابدأ دلوقتي</span>
                <ArrowLeft className="w-5 h-5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
              </button>
            </form>
          </section>
        </div>
      </main>
    </div>
  );
};
