import React, {useState} from 'react';
import {Download, Share, X} from 'lucide-react';
import {usePWAInstall} from '../modules/usePWAInstall';
import {triggerHaptic} from '../modules/storage';

interface PWAInstallButtonProps {
  vibrationEnabled: boolean;
  fullWidth?: boolean;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  vibrationEnabled,
  fullWidth = false,
}) => {
  const {isInstallable, isInstalled, isIOS, install} = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => {
          triggerHaptic(40, vibrationEnabled);
          void install();
        }}
        aria-label="تثبيت تطبيق وصلني على الهاتف"
        className={`${
          fullWidth ? 'w-full min-h-[64px]' : 'min-h-[48px] px-4 py-2'
        } inline-flex items-center justify-center gap-2 rounded-2xl bg-[#3A86FF] text-white font-bold text-base hover:bg-[#2F75EA] active:scale-[0.98] transition-all duration-200 whitespace-nowrap shrink-0 cursor-pointer`}
      >
        <Download className="w-5 h-5 shrink-0" aria-hidden="true" />
        <span>تثبيت التطبيق</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => {
            triggerHaptic(40, vibrationEnabled);
            setShowIOSGuide(true);
          }}
          aria-label="طريقة تثبيت وصلني على آيفون وآيباد"
          className={`${
            fullWidth ? 'w-full min-h-[64px]' : 'min-h-[48px] px-4 py-2'
          } inline-flex items-center justify-center gap-2 rounded-2xl bg-[#1C2541] border border-white/15 text-white font-bold text-base hover:bg-[#243054] active:scale-[0.98] transition-all duration-200 whitespace-nowrap shrink-0 cursor-pointer`}
        >
          <Share className="w-5 h-5 shrink-0 text-[#3A86FF]" aria-hidden="true" />
          <span>تثبيت على آيفون</span>
        </button>

        {showIOSGuide && (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="ios-install-title"
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-5 backdrop-blur-sm"
          >
            <div className="w-full max-w-md rounded-3xl bg-[#1C2541] border border-white/10 p-6 shadow-2xl text-right">
              <div className="flex items-center justify-between gap-4 mb-4">
                <h2 id="ios-install-title" className="text-xl font-bold text-white">
                  تثبيت وصلني على آيفون
                </h2>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label="إغلاق تعليمات التثبيت"
                  className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl bg-[#0B132B] text-white hover:bg-white/10 transition-colors cursor-pointer"
                >
                  <X className="w-5 h-5" aria-hidden="true" />
                </button>
              </div>
              <ol className="space-y-3 text-base text-slate-200 leading-relaxed list-decimal list-inside">
                <li>اضغط على زر المشاركة (Share) أسفل متصفح سفاري.</li>
                <li>مرر للأسفل واختر «إضافة إلى الشاشة الرئيسية» (Add to Home Screen).</li>
                <li>اضغط «إضافة» ليصبح وصلني جاهزاً للعمل بدون إنترنت.</li>
              </ol>
              <button
                type="button"
                onClick={() => {
                  triggerHaptic(40, vibrationEnabled);
                  setShowIOSGuide(false);
                }}
                className="mt-6 w-full min-h-[56px] rounded-2xl bg-[#3A86FF] text-white font-bold text-lg hover:bg-[#2F75EA] transition-colors cursor-pointer"
              >
                فهمت
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};
