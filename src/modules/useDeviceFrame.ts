import {useEffect, useState} from 'react';

function detectIsPhoneOrTablet(): boolean {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return true;
  }

  const ua = navigator.userAgent || '';
  const isIPad =
    /iPad/i.test(ua) ||
    (/Macintosh/i.test(ua) &&
      typeof navigator.maxTouchPoints === 'number' &&
      navigator.maxTouchPoints > 1);

  const isMobileOrTabletUA =
    /Android|webOS|iPhone|iPod|BlackBerry|IEMobile|Opera Mini|Tablet|PlayBook|Silk|Kindle|HarmonyOS/i.test(
      ua,
    ) || isIPad;

  if (isMobileOrTabletUA) {
    return true;
  }

  const isCoarsePointer =
    typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
  const hasMultiTouch =
    typeof navigator.maxTouchPoints === 'number' && navigator.maxTouchPoints > 1;

  if (isCoarsePointer && hasMultiTouch) {
    return true;
  }

  return false;
}

/**
 * Returns true when running on a non-phone / non-iPad / non-tablet device
 * (e.g., laptop or desktop PC) with enough width to display the centered
 * phone-sized interface shell.
 */
export function useShouldUsePhoneFrame(): boolean {
  const [shouldFrame, setShouldFrame] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return !detectIsPhoneOrTablet() && window.innerWidth >= 520;
  });

  useEffect(() => {
    const update = () => {
      setShouldFrame(!detectIsPhoneOrTablet() && window.innerWidth >= 520);
    };
    update();
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, []);

  return shouldFrame;
}
