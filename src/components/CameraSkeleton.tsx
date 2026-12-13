import React from 'react';
import {Camera, Mic} from 'lucide-react';
import {UiverseAILoader} from './uiverse/UiverseAILoader';

interface CameraSkeletonProps {
  isLoading: boolean;
  loadingLabel?: string;
}

export const CameraSkeleton: React.FC<CameraSkeletonProps> = ({isLoading, loadingLabel}) => {
  return (
    <div
      aria-busy={isLoading}
      className="relative z-10 w-full h-full flex flex-col justify-between p-6 select-none bg-[#F8F9FA] dark:bg-[#0F172A]"
    >
      {/* Subtle Viewfinder Corner Guides */}
      <div className="flex items-center justify-between">
        <span
          className={`w-5 h-5 border-t-2 border-r-2 rounded-tr-lg ${
            isLoading ? 'border-[#FF5A1F]' : 'border-[#D1D5DB] dark:border-[#334155]'
          }`}
        />
        <span
          className={`w-5 h-5 border-t-2 border-l-2 rounded-tl-lg ${
            isLoading ? 'border-[#FF5A1F]' : 'border-[#D1D5DB] dark:border-[#334155]'
          }`}
        />
      </div>

      {/* Center Standby / Loading State */}
      <div className="my-auto flex flex-col items-center text-center space-y-4 py-6">
        {isLoading ? (
          <div className="py-1">
            <UiverseAILoader
              scale={0.85}
              ariaLabel={loadingLabel ?? 'ثواني بنشغّل الكاميرا ونموذج الرؤية...'}
            />
          </div>
        ) : (
          <div className="w-16 h-16 rounded-2xl bg-white dark:bg-[#1E293B] border border-[#E5E7EB] dark:border-[#334155] flex items-center justify-center shadow-xs">
            <Camera
              className="w-7 h-7 text-[#111827] dark:text-[#F8FAFC]"
              strokeWidth={1.75}
              aria-hidden="true"
            />
          </div>
        )}

        <div className="space-y-1.5 max-w-[290px]">
          {isLoading ? (
            <p className="text-sm font-bold text-[#FF5A1F]">
              {loadingLabel ?? 'ثواني بنشغّل الكاميرا ونموذج الرؤية...'}
            </p>
          ) : (
            <>
              <p className="text-base font-bold text-[#111827] dark:text-[#F8FAFC]">
                الكاميرا جاهزة ومستنياك
              </p>
              <p className="text-sm text-[#4B5563] dark:text-[#94A3B8] leading-relaxed flex items-center justify-center gap-1.5">
                <Mic className="w-4 h-4 text-[#FF5A1F] shrink-0" strokeWidth={1.75} aria-hidden="true" />
                <span>قول: شغّل المساعد، أو المس الشاشة</span>
              </p>
            </>
          )}
        </div>
      </div>

      {/* Bottom Viewfinder Corner Guides */}
      <div className="flex items-center justify-between">
        <span
          className={`w-5 h-5 border-b-2 border-r-2 rounded-br-lg ${
            isLoading ? 'border-[#FF5A1F]' : 'border-[#D1D5DB] dark:border-[#334155]'
          }`}
        />
        <span
          className={`w-5 h-5 border-b-2 border-l-2 rounded-bl-lg ${
            isLoading ? 'border-[#FF5A1F]' : 'border-[#D1D5DB] dark:border-[#334155]'
          }`}
        />
      </div>
    </div>
  );
};
