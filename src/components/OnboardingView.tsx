import React, {useState} from 'react';
import {Mic, Volume2, ArrowLeft, ShieldAlert} from 'lucide-react';
import {sanitizeText, triggerHaptic} from '../modules/storage';
import {voiceEngine} from '../modules/voice-engine';

interface OnboardingViewProps {
  onComplete: (userName: string) => void;
}

export const OnboardingView: React.FC<OnboardingViewProps> = ({onComplete}) => {
  const [nameInput, setNameInput] = useState('');
  const [isListeningName, setIsListeningName] = useState(false);
  const [voiceFeedback, setVoiceFeedback] = useState('');

  const handlePlayGreeting = () => {
    triggerHaptic(40, true);
    voiceEngine.speak(
      'أهلاً بك في تطبيق وصلني، مساعدك البصري والصوتي الذكي بدون إنترنت. اضغط على زر قل اسمك وتحدث باسمك الأول، ثم اضغط ابدأ الآن.',
      {rate: 0.95},
    );
  };

  const handleListenForName = () => {
    triggerHaptic(45, true);
    if (!voiceEngine.isSpeechRecognitionSupported()) {
      const msg = 'التعرف الصوتي غير متاح في هذا المتصفح، يرجى كتابة اسمك في الحقل المخصص.';
      setVoiceFeedback(msg);
      voiceEngine.speak(msg);
      return;
    }

    setIsListeningName(true);
    setVoiceFeedback('أستمع إليك الآن... قل اسمك الأول.');

    voiceEngine.listenOnce({
      onResult: (cmd) => {
        const cleaned = sanitizeText(cmd.rawTranscript, 30);
        if (cleaned) {
          setNameInput(cleaned);
          setVoiceFeedback(`تم تسجيل الاسم: ${cleaned}`);
          voiceEngine.speak(`أهلاً يا ${cleaned}، تم تسجيل اسمك. اضغط ابدأ الآن للدخول.`, {
            onEnd: undefined,
          });
        } else {
          setVoiceFeedback('لم أتمكن من سماع الاسم، حاول مرة أخرى.');
        }
      },
      onError: (errMsg) => {
        setVoiceFeedback(errMsg);
        voiceEngine.speak(errMsg);
      },
      onEnd: () => {
        setIsListeningName(false);
      },
    });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = sanitizeText(nameInput, 30);
    if (!cleaned) {
      triggerHaptic([40, 60, 40], true);
      const promptMsg = 'من فضلك قل اسمك عبر الميكروفون أو اكتبه أولاً.';
      setVoiceFeedback(promptMsg);
      voiceEngine.speak(promptMsg);
      return;
    }
    triggerHaptic(50, true);
    onComplete(cleaned);
  };

  return (
    <main
      dir="rtl"
      className="min-h-screen bg-[#0B132B] text-white flex flex-col justify-center px-5 py-8"
    >
      <div className="w-full max-w-xl mx-auto space-y-6">
        <div className="flex flex-col items-center text-center space-y-4">
          <img
            src="/icon.svg"
            alt="شعار تطبيق وصلني"
            className="w-24 h-24 rounded-3xl shadow-lg shadow-[#3A86FF]/20"
          />
          <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-white [text-wrap:balance]">
            وصلني — Waslni
          </h1>
          <p className="text-lg text-slate-300 max-w-md leading-relaxed">
            مساعدك الصوتي والبصري الذكي. يصف المكان ويقرأ النصوص ويتصل بأحبابك بدون إنترنت.
          </p>

          <button
            type="button"
            onClick={handlePlayGreeting}
            aria-label="استماع إلى الترحيب والتعليمات الصوتية"
            className="min-h-[56px] px-6 py-3 rounded-2xl bg-[#1C2541] border border-white/10 text-[#FFD166] font-bold text-base inline-flex items-center gap-2.5 hover:bg-[#243054] active:scale-[0.98] transition-all duration-200 cursor-pointer"
          >
            <Volume2 className="w-5 h-5 shrink-0" aria-hidden="true" />
            <span>استمع للترحيب الصوتي</span>
          </button>
        </div>

        <form
          onSubmit={handleSubmit}
          className="rounded-3xl bg-[#1C2541] border border-white/10 p-6 sm:p-8 space-y-6 shadow-xl"
        >
          <div className="space-y-3">
            <label htmlFor="onboarding-name-input" className="block text-2xl font-bold text-white">
              ما هو اسمك؟
            </label>
            <p className="text-base text-slate-300">
              اضغط على «قل اسمك» وتحدث بصوتك، أو اكتب اسمك الأول.
            </p>

            <button
              type="button"
              onClick={handleListenForName}
              aria-label="قل اسمك عبر الميكروفون"
              aria-pressed={isListeningName}
              className={`w-full min-h-[76px] px-6 rounded-3xl font-extrabold text-xl inline-flex items-center justify-center gap-3 transition-all duration-200 cursor-pointer ${
                isListeningName
                  ? 'bg-[#FFD166] text-[#0B132B] animate-breathe'
                  : 'bg-[#0B132B] border-2 border-[#3A86FF] text-white hover:bg-[#3A86FF]/15'
              }`}
            >
              <Mic className="w-7 h-7 shrink-0" aria-hidden="true" />
              <span>{isListeningName ? 'أستمع إليك... قل اسمك' : 'اضغط وقل اسمك بصوتك'}</span>
            </button>

            <input
              id="onboarding-name-input"
              type="text"
              inputMode="text"
              autoComplete="given-name"
              maxLength={30}
              value={nameInput}
              onChange={(e) => setNameInput(e.target.value)}
              placeholder="أو اكتب اسمك هنا..."
              aria-label="اكتب اسمك الأول"
              className="w-full min-h-[64px] px-5 rounded-2xl bg-[#0B132B] border border-white/15 text-xl font-bold text-white placeholder:text-slate-400 focus:border-[#3A86FF] focus:outline-none"
            />
          </div>

          {voiceFeedback && (
            <p
              role="status"
              aria-live="polite"
              className="text-base font-bold text-[#FFD166] bg-[#0B132B]/80 rounded-2xl px-4 py-3"
            >
              {voiceFeedback}
            </p>
          )}

          <button
            type="submit"
            aria-label="ابدأ الآن واستخدم وصلني"
            className="w-full min-h-[76px] rounded-3xl bg-[#3A86FF] text-white font-extrabold text-2xl inline-flex items-center justify-center gap-3 shadow-lg shadow-[#3A86FF]/25 hover:bg-[#2F75EA] active:scale-[0.98] transition-all duration-200 cursor-pointer"
          >
            <span>ابدأ الآن</span>
            <ArrowLeft className="w-7 h-7 shrink-0" aria-hidden="true" />
          </button>
        </form>

        <div
          role="note"
          className="rounded-2xl bg-[#1C2541]/70 border border-white/8 p-4 flex items-start gap-3 text-slate-200"
        >
          <ShieldAlert className="w-6 h-6 text-[#FFD166] shrink-0 mt-0.5" aria-hidden="true" />
          <p className="text-base leading-relaxed">
            تنبيه أمان: تطبيق وصلني أداة مساعدة ذكية ولا يغني أبداً عن استخدام العصا البيضاء أو كلب الإرشاد.
          </p>
        </div>
      </div>
    </main>
  );
};
