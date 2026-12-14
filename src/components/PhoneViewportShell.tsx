import React from 'react';
import {UiverseConicPattern} from './uiverse/UiverseConicPattern';

interface PhoneViewportShellProps {
  enabled: boolean;
  children: React.ReactNode;
}

export const PhoneViewportShell: React.FC<PhoneViewportShellProps> = ({
  enabled,
  children,
}) => {
  if (!enabled) {
    return (
      <div className="waslni-app-container min-h-[100dvh] w-full flex flex-col">
        {children}
      </div>
    );
  }

  return (
    <div className="relative min-h-[100dvh] w-full flex items-center justify-center p-3 bg-[#F1F5F9] dark:bg-[#020617] overflow-hidden">
      <UiverseConicPattern className="fixed inset-0 z-0 opacity-25 dark:opacity-20 pointer-events-none" />
      <div className="waslni-app-container waslni-phone-frame relative z-10 w-[412px] max-w-full h-[min(calc(100dvh-24px),860px)] rounded-[28px] border border-[#E5E7EB] dark:border-[#334155] bg-[#F8F9FA] dark:bg-[#0F172A] shadow-2xl overflow-hidden flex flex-col">
        <div className="waslni-phone-scroll flex-1 min-h-0 overflow-y-auto overflow-x-hidden flex flex-col">
          {children}
        </div>
      </div>
    </div>
  );
};
