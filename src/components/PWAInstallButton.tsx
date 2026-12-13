import React, {useState} from 'react';
import {Download, Share, X} from 'lucide-react';
import {triggerHaptic} from '../modules/storage';
import {usePWAInstall} from '../modules/usePWAInstall';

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
        aria-label="ثبت تطبيق وصلني على جهازك"
        className={`${
          fullWidth ? 'w-full min-h-[50px]' : 'min-h-[44px] px-4 py-2'
        } interactive-control inline-flex items-center justify-center gap-2 rounded-2xl bg-[#FF5A1F] text-white font-bold text-sm hover:bg-[#E04810] whitespace-nowrap shrink-0 cursor-pointer`}
      >
        <Download className="w-4 h-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
        <span>ثبّت التطبيق على جهازك</span>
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
            fullWidth ? 'w-full min-h-[50px]' : 'min-h-[44px] px-4 py-2'
          } interactive-control inline-flex items-center justify-center gap-2 rounded-2xl bg-[#F8F9FA] dark:bg-[#0F172A] border border-[#E5E7EB] dark:border-[#334155] text-[#111827] dark:text-[#F8FAFC] font-semibold text-sm hover:bg-white dark:hover:bg-[#334155]/40 whitespace-nowrap shrink-0 cursor-pointer`}
        >
          <Share className="w-4 h-4 shrink-0 text-[#FF5A1F]" strokeWidth={1.75} aria-hidden="true" />
          <span>ثبّت التطبيق على آيفون</span>
        </button>

        {showIOSGuide && (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="ios-install-title"
            className="fixed inset-0 z-50 flex items-center justify-center bg-[#111827]/50 dark:bg-black/70 p-5"
          >
            <div className="w-full max-w-md rounded-3xl bg-white dark:bg-[#1E293B] border border-[#E5E7EB] dark:border-[#334155] p-6 shadow-xl text-right">
              <div className="flex items-center justify-between gap-4 mb-4 pb-3 border-b border-[#E5E7EB] dark:border-[#334155]">
                <h2
                  id="ios-install-title"
                  className="text-lg font-extrabold text-[#111827] dark:text-[#F8FAFC]"
                >
                  تثبيت وصلني على آيفون
                </h2>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label="إغلاق تعليمات التثبيت"
                  className="interactive-control min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl bg-[#F8F9FA] dark:bg-[#0F172A] border border-[#E5E7EB] dark:border-[#334155] text-[#111827] dark:text-[#F8FAFC] hover:bg-white dark:hover:bg-[#334155]/40 cursor-pointer"
                >
                  <X className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />
                </button>
              </div>
              <ol className="space-y-3 text-sm text-[#4B5563] dark:text-[#94A3B8] leading-relaxed list-decimal list-inside">
                <li>دوس على زرار المشاركة (Share) تحت في متصفح سفاري.</li>
                <li>اختار «إضافة إلى الشاشة الرئيسية» (Add to Home Screen).</li>
                <li>دوس «إضافة» وهيبقى وصلني جاهز معاك من غير نت.</li>
              </ol>
              <button
                type="button"
                onClick={() => {
                  triggerHaptic(40, vibrationEnabled);
                  setShowIOSGuide(false);
                }}
                className="interactive-control mt-6 w-full min-h-[48px] rounded-2xl bg-[#FF5A1F] text-white font-bold text-base hover:bg-[#E04810] cursor-pointer"
              >
                تمام
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};
