import {useCallback, useEffect, useRef, useState} from 'react';
import {
  AlertTriangle,
  Camera,
  FileText,
  Loader2,
  Mic,
  MicOff,
  OctagonX,
  Phone,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Volume2,
  WifiOff,
  Zap,
  ZapOff,
} from 'lucide-react';
import {ContactsModal} from './components/ContactsModal';
import {OnboardingView} from './components/OnboardingView';
import {PWAInstallButton} from './components/PWAInstallButton';
import {SettingsDrawer} from './components/SettingsDrawer';
import {
  ensureVisionModel,
  isVisionModelReady,
  SceneTracker,
  setCameraTorch,
  startRearCamera,
  stopCameraStream,
  type DetectedObject,
} from './modules/ai-vision';
import {ensureOCRWorker, isOCRWorkerReady, readTextFromVideo} from './modules/ocr-reader';
import {
  findMatchingContact,
  loadSettings,
  sanitizePhone,
  saveSettings,
  triggerHaptic,
  type TrustedContact,
  type UserSettings,
} from './modules/storage';
import {useOnlineStatus} from './modules/usePWAInstall';
import {voiceEngine, type ParsedVoiceCommand} from './modules/voice-engine';

type CameraMode = 'live' | 'ocr' | 'describe';

export default function App() {
  const [settings, setSettings] = useState<UserSettings>(() => loadSettings());
  const [activeMode, setActiveMode] = useState<CameraMode>('live');

  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isContactsOpen, setIsContactsOpen] = useState(false);

  const [isCameraActive, setIsCameraActive] = useState(false);
  const [isLiveVision, setIsLiveVision] = useState(false);
  const [isTorchOn, setIsTorchOn] = useState(false);
  const [isLoadingModel, setIsLoadingModel] = useState(false);
  const [isReadingOCR, setIsReadingOCR] = useState(false);
  const [isListeningMic, setIsListeningMic] = useState(false);
  const [hasCloseObstacle, setHasCloseObstacle] = useState(false);

  const [visionCached, setVisionCached] = useState(() => isVisionModelReady());
  const [ocrCached, setOcrCached] = useState(() => isOCRWorkerReady());
  const [isCachingModels, setIsCachingModels] = useState(false);
  const [swOfflineReady, setSwOfflineReady] = useState(false);

  const [captionText, setCaptionText] = useState<string>(
    'انقر مرتين في أي مكان أو اضغط زر الميكروفون للتحدث، أو اضغط الزر الأوسط لبدء الرؤية.',
  );

  const isOnline = useOnlineStatus();

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const loopTimerRef = useRef<number | null>(null);
  const isLiveRef = useRef(false);
  const isTorchRef = useRef(false);
  const settingsRef = useRef(settings);
  const trackerRef = useRef(new SceneTracker());
  const lastTapRef = useRef(0);
  const commandHandlerRef = useRef<(cmd: ParsedVoiceCommand) => void>(() => {});

  useEffect(() => {
    settingsRef.current = settings;
  }, [settings]);

  useEffect(() => {
    const handleSwReady = () => setSwOfflineReady(true);
    window.addEventListener('waslni-sw-offline-ready', handleSwReady);
    return () => {
      window.removeEventListener('waslni-sw-offline-ready', handleSwReady);
    };
  }, []);

  const clearOverlayCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
  }, []);

  const drawDetectionsOverlay = useCallback((objects: DetectedObject[]) => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas || video.videoWidth === 0) return;

    if (canvas.width !== video.videoWidth || canvas.height !== video.videoHeight) {
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    for (const obj of objects) {
      const [x, y, w, h] = obj.bbox;
      const isClose = obj.proximity === 'close';
      const strokeColor = isClose ? '#FFD166' : '#3A86FF';

      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = isClose ? 4 : 3;
      ctx.strokeRect(x, y, w, h);

      const label = `${obj.labelAr} · ${obj.direction}`;
      ctx.font = 'bold 20px Cairo, sans-serif';
      const textWidth = ctx.measureText(label).width;
      const boxY = Math.max(0, y - 34);

      ctx.fillStyle = isClose ? 'rgba(255, 209, 102, 0.92)' : 'rgba(11, 19, 43, 0.86)';
      ctx.fillRect(x, boxY, textWidth + 20, 32);

      ctx.fillStyle = isClose ? '#0B132B' : '#FFFFFF';
      ctx.fillText(label, x + 10, boxY + 23);
    }
  }, []);

  const ensureCameraRunning = useCallback(async (): Promise<boolean> => {
    if (streamRef.current && videoRef.current && videoRef.current.readyState >= 2) {
      return true;
    }
    if (!videoRef.current) return false;

    try {
      const stream = await startRearCamera(videoRef.current);
      streamRef.current = stream;
      setIsCameraActive(true);
      return true;
    } catch {
      const errMsg = 'تعذر تشغيل الكاميرا الخلفية. يرجى السماح بصلاحية الكاميرا من المتصفح.';
      setCaptionText(errMsg);
      voiceEngine.speak(errMsg, {rate: settingsRef.current.speechRate});
      return false;
    }
  }, []);

  const toggleTorch = useCallback(
    async (desiredState?: boolean) => {
      const next = typeof desiredState === 'boolean' ? desiredState : !isTorchRef.current;
      triggerHaptic(35, settingsRef.current.vibrationEnabled);

      if (!streamRef.current) {
        const camOk = await ensureCameraRunning();
        if (!camOk) return;
      }

      const ok = await setCameraTorch(streamRef.current, next);
      if (ok) {
        isTorchRef.current = next;
        setIsTorchOn(next);
        voiceEngine.speak(next ? 'تم تشغيل الكشاف.' : 'تم إطفاء الكشاف.', {
          rate: settingsRef.current.speechRate,
        });
      } else {
        voiceEngine.speak('فلاش الكاميرا غير مدعوم على هذا الجهاز أو المتصفح.', {
          rate: settingsRef.current.speechRate,
        });
      }
    },
    [ensureCameraRunning],
  );

  const stopAllActivity = useCallback(
    (announce = false) => {
      isLiveRef.current = false;
      isTorchRef.current = false;
      setIsLiveVision(false);
      setIsTorchOn(false);
      setIsListeningMic(false);
      setIsReadingOCR(false);
      setIsLoadingModel(false);
      setHasCloseObstacle(false);

      if (loopTimerRef.current !== null) {
        window.clearTimeout(loopTimerRef.current);
        loopTimerRef.current = null;
      }

      voiceEngine.stopAll();
      stopCameraStream(streamRef.current, videoRef.current);
      streamRef.current = null;
      setIsCameraActive(false);
      clearOverlayCanvas();
      trackerRef.current.reset();

      if (announce) {
        triggerHaptic([60, 40, 60], settingsRef.current.vibrationEnabled);
        const msg = 'تم الإيقاف الفوري.';
        setCaptionText(msg);
        voiceEngine.speak(msg, {rate: settingsRef.current.speechRate});
      }
    },
    [clearOverlayCanvas],
  );

  useEffect(() => {
    return () => {
      stopAllActivity(false);
    };
  }, [stopAllActivity]);

  const runLiveDetectionStep = useCallback(async () => {
    if (!isLiveRef.current || !videoRef.current) return;

    try {
      const analysis = await trackerRef.current.analyzeFrame(
        videoRef.current,
        settingsRef.current.announceIntervalMs,
        false,
      );

      if (!isLiveRef.current) return;

      if (analysis.isLowLight && settingsRef.current.autoTorch && !isTorchRef.current) {
        const torchOk = await setCameraTorch(streamRef.current, true);
        if (torchOk) {
          isTorchRef.current = true;
          setIsTorchOn(true);
        }
      }

      setHasCloseObstacle(analysis.hasCloseObstacle);
      drawDetectionsOverlay(analysis.objects);

      if (analysis.shouldAnnounce) {
        setCaptionText(analysis.summaryAr);
        if (analysis.isApproachingFast) {
          triggerHaptic([120, 40, 120, 40, 120], settingsRef.current.vibrationEnabled);
        } else if (analysis.hasCloseObstacle) {
          triggerHaptic([90, 50, 90], settingsRef.current.vibrationEnabled);
        }
        voiceEngine.speak(analysis.summaryAr, {
          rate: settingsRef.current.speechRate,
          interrupt: analysis.hasCloseObstacle || analysis.isApproachingFast,
        });
      }
    } catch {
      // Keep loop resilient across transient frame errors
    }

    if (isLiveRef.current) {
      loopTimerRef.current = window.setTimeout(() => {
        void runLiveDetectionStep();
      }, 600);
    }
  }, [drawDetectionsOverlay]);

  const startLiveVision = useCallback(async () => {
    triggerHaptic(45, settingsRef.current.vibrationEnabled);

    if (isLiveRef.current) {
      stopAllActivity(false);
      const stoppedMsg = 'تم إيقاف المساعد المباشر.';
      setCaptionText(stoppedMsg);
      voiceEngine.speak(stoppedMsg, {rate: settingsRef.current.speechRate});
      return;
    }

    setActiveMode('live');
    setIsLoadingModel(true);
    const loadingMsg = 'جاري تشغيل الكاميرا ونموذج الرؤية الدقيقة...';
    setCaptionText(loadingMsg);
    voiceEngine.speak(loadingMsg, {rate: settingsRef.current.speechRate});

    const camOk = await ensureCameraRunning();
    if (!camOk) {
      setIsLoadingModel(false);
      return;
    }

    try {
      await ensureVisionModel();
      setVisionCached(true);
    } catch {
      setIsLoadingModel(false);
      const modelErr =
        'تعذر تحميل نموذج التعرف على الأشياء. تأكد من الاتصال بالإنترنت في أول استخدام لحفظه محلياً.';
      setCaptionText(modelErr);
      voiceEngine.speak(modelErr, {rate: settingsRef.current.speechRate});
      return;
    }

    setIsLoadingModel(false);
    trackerRef.current.reset();
    isLiveRef.current = true;
    setIsLiveVision(true);

    if (videoRef.current) {
      const first = await trackerRef.current.analyzeFrame(
        videoRef.current,
        settingsRef.current.announceIntervalMs,
        true,
      );
      if (isLiveRef.current) {
        setHasCloseObstacle(first.hasCloseObstacle);
        drawDetectionsOverlay(first.objects);
        setCaptionText(first.summaryAr);
        voiceEngine.speak(first.summaryAr, {rate: settingsRef.current.speechRate});
        loopTimerRef.current = window.setTimeout(() => {
          void runLiveDetectionStep();
        }, 650);
      }
    }
  }, [drawDetectionsOverlay, ensureCameraRunning, runLiveDetectionStep, stopAllActivity]);

  const handleDescribeOnce = useCallback(async () => {
    triggerHaptic(45, settingsRef.current.vibrationEnabled);
    setIsLoadingModel(true);
    const waitMsg = 'جاري فحص المشهد أمامك...';
    setCaptionText(waitMsg);
    voiceEngine.speak(waitMsg, {rate: settingsRef.current.speechRate});

    const wasLive = isLiveRef.current;
    const camOk = await ensureCameraRunning();
    if (!camOk) {
      setIsLoadingModel(false);
      return;
    }

    try {
      await ensureVisionModel();
      setVisionCached(true);
      if (videoRef.current) {
        if (!wasLive) {
          await new Promise((r) => setTimeout(r, 320));
        }
        const analysis = await trackerRef.current.analyzeFrame(
          videoRef.current,
          settingsRef.current.announceIntervalMs,
          true,
        );
        setHasCloseObstacle(analysis.hasCloseObstacle);
        drawDetectionsOverlay(analysis.objects);
        setCaptionText(analysis.summaryAr);
        if (analysis.hasCloseObstacle) {
          triggerHaptic([90, 50, 90], settingsRef.current.vibrationEnabled);
        }
        voiceEngine.speak(analysis.summaryAr, {rate: settingsRef.current.speechRate});
      }
    } catch {
      const errMsg = 'تعذر تحليل المشهد حالياً.';
      setCaptionText(errMsg);
      voiceEngine.speak(errMsg, {rate: settingsRef.current.speechRate});
    } finally {
      setIsLoadingModel(false);
    }
  }, [drawDetectionsOverlay, ensureCameraRunning]);

  const handleReadOCR = useCallback(async () => {
    triggerHaptic(45, settingsRef.current.vibrationEnabled);
    if (isReadingOCR) return;

    const wasLive = isLiveRef.current;
    if (wasLive && loopTimerRef.current !== null) {
      window.clearTimeout(loopTimerRef.current);
      loopTimerRef.current = null;
    }

    setIsReadingOCR(true);
    const scanningMsg = 'جاري قراءة النص أمام الكاميرا...';
    setCaptionText(scanningMsg);
    voiceEngine.speak(scanningMsg, {rate: settingsRef.current.speechRate});

    const camOk = await ensureCameraRunning();
    if (!camOk) {
      setIsReadingOCR(false);
      return;
    }

    try {
      await ensureOCRWorker();
      setOcrCached(true);

      if (!wasLive) {
        await new Promise((r) => setTimeout(r, 420));
      }

      if (videoRef.current) {
        const result = await readTextFromVideo(videoRef.current);
        setCaptionText(result.spokenMessageAr);
        triggerHaptic(result.hasText ? [40, 40] : 40, settingsRef.current.vibrationEnabled);
        voiceEngine.speak(result.spokenMessageAr, {rate: settingsRef.current.speechRate});
      }
    } catch {
      const ocrErr =
        'تعذر تشغيل قارئ النصوص. إذا كانت هذه أول مرة، يرجى الاتصال بالإنترنت لحظة لحفظ اللغة العربية محلياً.';
      setCaptionText(ocrErr);
      voiceEngine.speak(ocrErr, {rate: settingsRef.current.speechRate});
    } finally {
      setIsReadingOCR(false);
      if (wasLive && isLiveRef.current) {
        loopTimerRef.current = window.setTimeout(() => {
          void runLiveDetectionStep();
        }, 1000);
      }
    }
  }, [ensureCameraRunning, isReadingOCR, runLiveDetectionStep]);

  const initiatePhoneCall = useCallback((contactName: string, phone: string) => {
    const cleanPhone = sanitizePhone(phone);
    if (!cleanPhone) return;
    triggerHaptic([50, 40, 50], settingsRef.current.vibrationEnabled);
    const msg = `جاري فتح الاتصال بـ ${contactName}.`;
    setCaptionText(msg);
    voiceEngine.speak(msg, {
      rate: settingsRef.current.speechRate,
      onEnd: () => {
        window.location.href = `tel:${cleanPhone}`;
      },
    });
  }, []);

  const initiateSMS = useCallback((contactName: string, phone: string) => {
    const cleanPhone = sanitizePhone(phone);
    if (!cleanPhone) return;
    triggerHaptic(50, settingsRef.current.vibrationEnabled);
    const msg = `جاري فتح الرسائل النصية إلى ${contactName}.`;
    setCaptionText(msg);
    voiceEngine.speak(msg, {
      rate: settingsRef.current.speechRate,
      onEnd: () => {
        window.location.href = `sms:${cleanPhone}`;
      },
    });
  }, []);

  const initiateWhatsApp = useCallback((contactName: string, phone: string) => {
    const digitsOnly = sanitizePhone(phone).replace(/\+/g, '');
    if (!digitsOnly) return;
    triggerHaptic(50, settingsRef.current.vibrationEnabled);
    const msg = `جاري فتح محادثة واتساب مع ${contactName}.`;
    setCaptionText(msg);
    voiceEngine.speak(msg, {
      rate: settingsRef.current.speechRate,
      onEnd: () => {
        window.location.href = `https://wa.me/${digitsOnly}`;
      },
    });
  }, []);

  const executeVoiceCommand = useCallback(
    (cmd: ParsedVoiceCommand) => {
      switch (cmd.type) {
        case 'stop':
          stopAllActivity(true);
          return;
        case 'read_ocr':
          setActiveMode('ocr');
          void handleReadOCR();
          return;
        case 'start_live':
          setActiveMode('live');
          if (!isLiveRef.current) {
            void startLiveVision();
          } else {
            void handleDescribeOnce();
          }
          return;
        case 'describe':
          void handleDescribeOnce();
          return;
        case 'torch_on':
          void toggleTorch(true);
          return;
        case 'torch_off':
          void toggleTorch(false);
          return;
        case 'open_contacts':
          setIsContactsOpen(true);
          voiceEngine.speak('تم فتح قائمة الاتصال الصوتي السريع.', {
            rate: settingsRef.current.speechRate,
          });
          return;
        case 'call_contact': {
          if (cmd.phoneNumber) {
            initiatePhoneCall(cmd.phoneNumber, cmd.phoneNumber);
            return;
          }
          const matched = cmd.targetQuery
            ? findMatchingContact(cmd.targetQuery, settingsRef.current.contacts)
            : null;
          if (matched) {
            initiatePhoneCall(matched.name, matched.phone);
          } else {
            setIsContactsOpen(true);
            const notFound = cmd.targetQuery
              ? `لم أجد «${cmd.targetQuery}» في أرقامك المحفوظة. أضف الرقم هنا للاتصال الصوتي.`
              : 'من فضلك قل اسم الشخص الذي تريد الاتصال به، أو أضف رقمه الآن.';
            setCaptionText(notFound);
            voiceEngine.speak(notFound, {rate: settingsRef.current.speechRate});
          }
          return;
        }
        case 'sms_contact': {
          const matched = cmd.targetQuery
            ? findMatchingContact(cmd.targetQuery, settingsRef.current.contacts)
            : null;
          if (matched) {
            initiateSMS(matched.name, matched.phone);
          } else {
            setIsContactsOpen(true);
            const notFound = 'لم أجد هذا الاسم في جهات الاتصال، يمكنك إضافته هنا.';
            setCaptionText(notFound);
            voiceEngine.speak(notFound, {rate: settingsRef.current.speechRate});
          }
          return;
        }
        case 'whatsapp_contact': {
          const matched = cmd.targetQuery
            ? findMatchingContact(cmd.targetQuery, settingsRef.current.contacts)
            : null;
          if (matched) {
            initiateWhatsApp(matched.name, matched.phone);
          } else {
            setIsContactsOpen(true);
            const notFound = 'لم أجد هذا الاسم في جهات الاتصال، يمكنك إضافته هنا.';
            setCaptionText(notFound);
            voiceEngine.speak(notFound, {rate: settingsRef.current.speechRate});
          }
          return;
        }
        case 'speed_up': {
          const faster = Math.min(1.4, Number((settingsRef.current.speechRate + 0.15).toFixed(2)));
          const updated = saveSettings({...settingsRef.current, speechRate: faster});
          setSettings(updated);
          voiceEngine.speak('تم تسريع الصوت.', {rate: faster});
          return;
        }
        case 'speed_down': {
          const slower = Math.max(0.7, Number((settingsRef.current.speechRate - 0.15).toFixed(2)));
          const updated = saveSettings({...settingsRef.current, speechRate: slower});
          setSettings(updated);
          voiceEngine.speak('تم تبطيء الصوت.', {rate: slower});
          return;
        }
        case 'help': {
          const helpMsg =
            'يمكنك قول: إيه اللي قدامي، أو اقرأ النص، أو شغل المساعد، أو اتصل بأمي، أو شغل الكشاف، أو أوقف.';
          setCaptionText(helpMsg);
          voiceEngine.speak(helpMsg, {rate: settingsRef.current.speechRate});
          return;
        }
        default: {
          const unknownMsg = `سمعت: «${cmd.rawTranscript}». قل: إيه اللي قدامي، أو اقرأ النص، أو اتصل بـ...، أو أوقف.`;
          setCaptionText(unknownMsg);
          voiceEngine.speak(unknownMsg, {rate: settingsRef.current.speechRate});
        }
      }
    },
    [
      handleDescribeOnce,
      handleReadOCR,
      initiatePhoneCall,
      initiateSMS,
      initiateWhatsApp,
      startLiveVision,
      stopAllActivity,
      toggleTorch,
    ],
  );

  useEffect(() => {
    commandHandlerRef.current = executeVoiceCommand;
  }, [executeVoiceCommand]);

  const handleToggleHandsFree = useCallback(
    (forceEnable?: boolean) => {
      const next =
        typeof forceEnable === 'boolean' ? forceEnable : !settingsRef.current.handsFreeVoice;
      const updated = saveSettings({...settingsRef.current, handsFreeVoice: next});
      setSettings(updated);

      if (!next) {
        voiceEngine.stopListening();
        setIsListeningMic(false);
        voiceEngine.speak('تم إيقاف الاستماع المستمر.', {rate: updated.speechRate});
        return;
      }

      const ok = voiceEngine.startContinuousListening({
        onCommand: (cmd) => commandHandlerRef.current(cmd),
        onListeningChange: (listening) => setIsListeningMic(listening),
        onError: (msg) => {
          setCaptionText(msg);
          voiceEngine.speak(msg, {rate: settingsRef.current.speechRate});
        },
      });
      if (ok) {
        voiceEngine.speak('الاستماع الصوتي المستمر نشط الآن.', {rate: updated.speechRate});
      }
    },
    [],
  );

  const handleVoiceAssistantOnce = useCallback(() => {
    triggerHaptic(50, settingsRef.current.vibrationEnabled);

    if (!voiceEngine.isSpeechRecognitionSupported()) {
      const msg = 'الأوامر الصوتية غير مدعومة في هذا المتصفح، استخدم الأزرار الكبيرة مباشرة.';
      setCaptionText(msg);
      voiceEngine.speak(msg, {rate: settingsRef.current.speechRate});
      return;
    }

    setIsListeningMic(true);
    setCaptionText('أستمع إليك الآن... قل: إيه اللي قدامي، اقرأ النص، اتصل بـ...، أو أوقف.');

    voiceEngine.listenOnce({
      onResult: (cmd) => {
        setIsListeningMic(false);
        commandHandlerRef.current(cmd);
      },
      onError: (errMsg) => {
        setIsListeningMic(false);
        setCaptionText(errMsg);
        voiceEngine.speak(errMsg, {rate: settingsRef.current.speechRate});
      },
      onEnd: () => {
        setIsListeningMic(false);
      },
    });
  }, []);

  const handlePrimaryShutter = useCallback(() => {
    if (activeMode === 'live') {
      void startLiveVision();
    } else if (activeMode === 'ocr') {
      void handleReadOCR();
    } else {
      void handleDescribeOnce();
    }
  }, [activeMode, handleDescribeOnce, handleReadOCR, startLiveVision]);

  const handleModeSelect = (mode: CameraMode) => {
    triggerHaptic(35, settings.vibrationEnabled);
    setActiveMode(mode);
    const label =
      mode === 'live'
        ? 'وضع المساعد المباشر. اضغط الزر الأوسط للتشغيل أو الإيقاف.'
        : mode === 'ocr'
          ? 'وضع قراءة النصوص. اضغط الزر الأوسط لقراءة النص أمامك.'
          : 'وضع الوصف السريع. اضغط الزر الأوسط لوصف المشهد مرة واحدة.';
    setCaptionText(label);
    voiceEngine.speak(label, {rate: settings.speechRate});
  };

  const handleViewfinderTap = () => {
    const now = Date.now();
    if (now - lastTapRef.current < 340) {
      lastTapRef.current = 0;
      handleVoiceAssistantOnce();
    } else {
      lastTapRef.current = now;
    }
  };

  const handlePreloadOfflineModels = useCallback(async () => {
    setIsCachingModels(true);
    const startMsg = 'جاري تحميل وحفظ نماذج الذكاء الاصطناعي على جهازك للعمل بدون إنترنت.';
    setCaptionText(startMsg);
    voiceEngine.speak(startMsg, {rate: settingsRef.current.speechRate});

    try {
      await ensureVisionModel();
      setVisionCached(true);
      await ensureOCRWorker();
      setOcrCached(true);
      const doneMsg = 'تم حفظ جميع النماذج بنجاح! التطبيق جاهز الآن في وضع الطيران.';
      setCaptionText(doneMsg);
      triggerHaptic([40, 40, 60], settingsRef.current.vibrationEnabled);
      voiceEngine.speak(doneMsg, {rate: settingsRef.current.speechRate});
    } catch {
      const failMsg = 'تعذر إكمال التحميل الآن، تأكد من وجود إنترنت أثناء التجهيز الأول فقط.';
      setCaptionText(failMsg);
      voiceEngine.speak(failMsg, {rate: settingsRef.current.speechRate});
    } finally {
      setIsCachingModels(false);
    }
  }, []);

  const handleOnboardingComplete = (userName: string) => {
    const nextSettings = saveSettings({
      ...settings,
      userName,
      hasHeardSafetyNotice: true,
    });
    setSettings(nextSettings);
    const welcome = `أهلاً بك يا ${userName} في وصلني. تنبيه مهم: وصلني أداة مساعدة ذكية ولا تغني عن العصا البيضاء. قل: إيه اللي قدامي، أو اقرأ النص، أو اتصل بـ...، أو انقر مرتين للتحدث.`;
    setCaptionText(welcome);
    voiceEngine.speak(welcome, {
      rate: nextSettings.speechRate,
      onEnd: () => {
        if (nextSettings.handsFreeVoice && voiceEngine.isSpeechRecognitionSupported()) {
          voiceEngine.startContinuousListening({
            onCommand: (cmd) => commandHandlerRef.current(cmd),
            onListeningChange: (listening) => setIsListeningMic(listening),
            onError: () => {},
          });
        }
      },
    });
  };

  const handleUpdateSettings = (next: UserSettings) => {
    const prevHandsFree = settings.handsFreeVoice;
    const saved = saveSettings(next);
    setSettings(saved);
    if (prevHandsFree !== saved.handsFreeVoice) {
      if (saved.handsFreeVoice) {
        voiceEngine.startContinuousListening({
          onCommand: (cmd) => commandHandlerRef.current(cmd),
          onListeningChange: (listening) => setIsListeningMic(listening),
          onError: () => {},
        });
      } else {
        voiceEngine.stopListening();
        setIsListeningMic(false);
      }
    }
  };

  if (!settings.userName) {
    return <OnboardingView onComplete={handleOnboardingComplete} />;
  }

  return (
    <div dir="rtl" className="min-h-[100dvh] bg-[#060A17] text-white flex flex-col">
      {/* Main Studio Shell: Fullscreen mobile camera on small screens, balanced 2-column studio on desktop */}
      <div className="flex-1 w-full max-w-6xl mx-auto lg:py-6 lg:px-6 flex flex-col lg:grid lg:grid-cols-12 lg:gap-6">
        {/* Camera Frame (Mimics native mobile Camera UI) */}
        <div className="lg:col-span-7 flex-1 flex flex-col bg-[#0B132B] lg:rounded-[32px] lg:border lg:border-white/10 overflow-hidden shadow-2xl">
          {/* Top Camera Toolbar */}
          <header className="bg-[#0B132B]/95 backdrop-blur-md px-4 py-2.5 flex items-center justify-between gap-2 border-b border-white/10 shrink-0">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void toggleTorch()}
                aria-pressed={isTorchOn}
                aria-label={isTorchOn ? 'إطفاء فلاش الكاميرا' : 'تشغيل فلاش الكاميرا'}
                className={`min-h-[46px] min-w-[46px] rounded-2xl flex items-center justify-center transition-colors cursor-pointer ${
                  isTorchOn
                    ? 'bg-[#FFD166] text-[#0B132B]'
                    : 'bg-[#1C2541] text-white hover:bg-[#243054]'
                }`}
              >
                {isTorchOn ? (
                  <Zap className="w-5 h-5" aria-hidden="true" />
                ) : (
                  <ZapOff className="w-5 h-5 text-slate-300" aria-hidden="true" />
                )}
              </button>

              <button
                type="button"
                onClick={() => handleToggleHandsFree()}
                aria-pressed={settings.handsFreeVoice}
                aria-label={
                  settings.handsFreeVoice
                    ? 'إيقاف الاستماع الصوتي المستمر'
                    : 'تشغيل الاستماع الصوتي المستمر'
                }
                className={`min-h-[46px] px-3 rounded-2xl inline-flex items-center gap-1.5 text-sm font-bold transition-colors whitespace-nowrap cursor-pointer ${
                  settings.handsFreeVoice
                    ? 'bg-[#1C2541] border border-[#3A86FF]/50 text-[#3A86FF]'
                    : 'bg-[#1C2541] text-slate-300'
                }`}
              >
                {settings.handsFreeVoice ? (
                  <Mic className="w-4 h-4" aria-hidden="true" />
                ) : (
                  <MicOff className="w-4 h-4" aria-hidden="true" />
                )}
                <span className="hidden sm:inline">
                  {settings.handsFreeVoice ? 'استماع تلقائي' : 'يدوي'}
                </span>
              </button>
            </div>

            <div className="text-center min-w-0 px-1">
              <h1 className="text-base sm:text-lg font-extrabold text-white truncate">
                أهلاً يا {settings.userName}
              </h1>
              <p className="text-xs font-medium flex items-center justify-center gap-1 text-emerald-400">
                {isOnline ? (
                  <>
                    <ShieldCheck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span className="whitespace-nowrap">
                      {swOfflineReady ? 'بدون إنترنت · جاهز' : 'يعمل بدون إنترنت'}
                    </span>
                  </>
                ) : (
                  <>
                    <WifiOff className="w-3.5 h-3.5 shrink-0 text-[#FFD166]" aria-hidden="true" />
                    <span className="whitespace-nowrap text-[#FFD166]">وضع الطيران نشط</span>
                  </>
                )}
              </p>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  triggerHaptic(40, settings.vibrationEnabled);
                  setIsContactsOpen(true);
                }}
                aria-label="فتح جهات الاتصال والاتصال السريع"
                className="min-h-[46px] min-w-[46px] rounded-2xl bg-[#1C2541] text-emerald-400 flex items-center justify-center hover:bg-[#243054] cursor-pointer"
              >
                <Phone className="w-5 h-5" aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={() => {
                  triggerHaptic(40, settings.vibrationEnabled);
                  setIsSettingsOpen(true);
                }}
                aria-label="فتح الإعدادات"
                className="min-h-[46px] min-w-[46px] rounded-2xl bg-[#1C2541] text-[#3A86FF] flex items-center justify-center hover:bg-[#243054] cursor-pointer"
              >
                <Settings className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>
          </header>

          {/* Full-Bleed Camera Viewfinder */}
          <div
            onClick={handleViewfinderTap}
            role="region"
            aria-label="شاشة الكاميرا. انقر مرتين في أي مكان للتحدث مع وصلني"
            className="relative flex-1 bg-black min-h-[300px] sm:min-h-[380px] flex items-center justify-center overflow-hidden select-none cursor-pointer"
          >
            <video
              ref={videoRef}
              playsInline
              muted
              aria-label="بث الكاميرا الخلفية المباشر"
              className={`w-full h-full object-cover absolute inset-0 transition-opacity duration-200 ${
                isCameraActive ? 'opacity-100' : 'opacity-0 pointer-events-none'
              }`}
            />
            <canvas
              ref={canvasRef}
              aria-hidden="true"
              className={`w-full h-full object-cover absolute inset-0 pointer-events-none ${
                isCameraActive ? 'opacity-100' : 'opacity-0'
              }`}
            />

            {!isCameraActive && (
              <div className="relative z-10 text-center px-6 py-8 max-w-sm space-y-4">
                <div className="w-20 h-20 mx-auto rounded-full bg-[#1C2541] border border-white/15 flex items-center justify-center">
                  <Camera className="w-9 h-9 text-[#3A86FF]" aria-hidden="true" />
                </div>
                <p className="text-xl font-extrabold text-white">الكاميرا جاهزة للمساعدة</p>
                <p className="text-base text-slate-300 leading-relaxed">
                  انقر مرتين على الشاشة للتحدث، أو اضغط الزر الدائري بالأسفل لبدء الرؤية.
                </p>
              </div>
            )}

            {/* Top Viewfinder Status Overlays */}
            {(isLiveVision || hasCloseObstacle || isLoadingModel || isReadingOCR || isListeningMic) && (
              <div className="absolute top-3 right-3 left-3 z-20 flex flex-wrap items-center justify-between gap-2 pointer-events-none">
                {isLiveVision && (
                  <div className="inline-flex items-center gap-2 rounded-2xl bg-[#0B132B]/85 backdrop-blur-md border border-[#3A86FF]/50 px-3.5 py-1.5 text-sm font-bold text-white">
                    <Camera className="w-4 h-4 text-[#3A86FF] animate-breathe" aria-hidden="true" />
                    <span>رؤية مباشرة</span>
                  </div>
                )}

                {isListeningMic && (
                  <div className="inline-flex items-center gap-2 rounded-2xl bg-[#FFD166] px-3.5 py-1.5 text-sm font-extrabold text-[#0B132B] shadow-md">
                    <Mic className="w-4 h-4 animate-breathe" aria-hidden="true" />
                    <span>أستمع إليك...</span>
                  </div>
                )}

                {(isLoadingModel || isReadingOCR) && (
                  <div className="inline-flex items-center gap-2 rounded-2xl bg-[#0B132B]/85 backdrop-blur-md border border-white/15 px-3.5 py-1.5 text-sm font-bold text-[#FFD166]">
                    <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                    <span>{isReadingOCR ? 'جاري قراءة النص...' : 'جاري التحليل...'}</span>
                  </div>
                )}

                {hasCloseObstacle && (
                  <div
                    role="alert"
                    className="inline-flex items-center gap-2 rounded-2xl bg-[#FFD166] px-4 py-2 text-sm font-extrabold text-[#0B132B] shadow-lg"
                  >
                    <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>انتبه: عائق قريب جداً</span>
                  </div>
                )}
              </div>
            )}

            {/* Floating Live Caption Bar at bottom of Viewfinder */}
            <div
              onClick={(e) => {
                e.stopPropagation();
                triggerHaptic(35, settings.vibrationEnabled);
                voiceEngine.speak(captionText, {rate: settings.speechRate});
              }}
              className="absolute bottom-3 right-3 left-3 z-20 rounded-2xl bg-[#0B132B]/85 backdrop-blur-md border border-white/15 px-4 py-3 flex items-center justify-between gap-3"
            >
              <p
                role="status"
                aria-live="polite"
                className="text-base sm:text-lg font-bold text-white leading-snug flex-1"
              >
                {captionText}
              </p>
              <Volume2 className="w-5 h-5 text-[#FFD166] shrink-0" aria-hidden="true" />
            </div>
          </div>

          {/* Native Camera Bottom Control Dock */}
          <div className="bg-[#0B132B] border-t border-white/10 px-4 pt-3 pb-5 space-y-4 shrink-0">
            {/* Mode Switcher Strip (just like native camera mode dial) */}
            <div
              role="tablist"
              aria-label="أوضاع الكاميرا والمساعدة"
              className="flex items-center justify-center gap-2 overflow-x-auto"
            >
              {[
                {id: 'live' as const, label: 'المساعد المباشر'},
                {id: 'ocr' as const, label: 'اقرأ النص'},
                {id: 'describe' as const, label: 'وصف سريع'},
              ].map((m) => {
                const selected = activeMode === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    onClick={() => handleModeSelect(m.id)}
                    className={`min-h-[44px] px-4 py-2 rounded-2xl text-sm sm:text-base font-extrabold whitespace-nowrap shrink-0 transition-all cursor-pointer ${
                      selected
                        ? 'bg-[#1C2541] text-[#FFD166] border border-[#FFD166]/40'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    {m.label}
                  </button>
                );
              })}
            </div>

            {/* Iconic 3-Button Camera Shutter Row */}
            <div className="flex items-center justify-around gap-4 max-w-md mx-auto">
              {/* Voice Mic Button */}
              <button
                type="button"
                onClick={handleVoiceAssistantOnce}
                aria-pressed={isListeningMic}
                aria-label="اسأل وصلني بصوتك"
                className={`w-16 h-16 rounded-full flex flex-col items-center justify-center transition-all active:scale-95 cursor-pointer ${
                  isListeningMic
                    ? 'bg-[#FFD166] text-[#0B132B] animate-breathe shadow-lg shadow-[#FFD166]/30'
                    : 'bg-[#1C2541] border border-[#3A86FF]/60 text-white hover:bg-[#243054]'
                }`}
              >
                <Mic className="w-7 h-7" aria-hidden="true" />
              </button>

              {/* Center Iconic Shutter Trigger */}
              <button
                type="button"
                onClick={handlePrimaryShutter}
                aria-label={
                  activeMode === 'live'
                    ? isLiveVision
                      ? 'إيقاف المساعد المباشر'
                      : 'تشغيل المساعد المباشر'
                    : activeMode === 'ocr'
                      ? 'التقاط وقراءة النص الآن'
                      : 'وصف المشهد الآن'
                }
                className={`w-[86px] h-[86px] rounded-full p-1.5 transition-all active:scale-95 cursor-pointer flex items-center justify-center ${
                  isLiveVision
                    ? 'border-4 border-[#3A86FF] bg-[#3A86FF]/20 animate-breathe'
                    : 'border-4 border-white bg-transparent'
                }`}
              >
                <span
                  className={`flex items-center justify-center transition-all ${
                    isLiveVision
                      ? 'w-9 h-9 rounded-xl bg-[#3A86FF]'
                      : activeMode === 'ocr'
                        ? 'w-full h-full rounded-full bg-[#3A86FF] text-white'
                        : 'w-full h-full rounded-full bg-white text-[#0B132B]'
                  }`}
                >
                  {activeMode === 'ocr' && !isLiveVision && (
                    <FileText className="w-8 h-8" aria-hidden="true" />
                  )}
                </span>
              </button>

              {/* Emergency Stop Button */}
              <button
                type="button"
                onClick={() => stopAllActivity(true)}
                aria-label="إيقاف فوري لجميع الأصوات والكاميرا"
                className="w-16 h-16 rounded-full bg-[#FFD166] text-[#0B132B] flex flex-col items-center justify-center shadow-lg shadow-[#FFD166]/20 hover:bg-[#FFDA80] active:scale-95 transition-all cursor-pointer"
              >
                <OctagonX className="w-7 h-7" aria-hidden="true" />
              </button>
            </div>

            <div className="flex items-center justify-around text-xs font-bold text-slate-300 max-w-md mx-auto">
              <span>تحدث الآن</span>
              <span className="text-white">
                {activeMode === 'live'
                  ? isLiveVision
                    ? 'إيقاف الرؤية'
                    : 'ابدأ الرؤية'
                  : activeMode === 'ocr'
                    ? 'اقرأ النص'
                    : 'وصف المشهد'}
              </span>
              <span className="text-[#FFD166]">إيقاف فوري</span>
            </div>
          </div>
        </div>

        {/* Side Studio Panel on Desktop / Quick Voice & Contacts Guide below on mobile */}
        <aside className="lg:col-span-5 flex flex-col justify-between gap-5 px-4 py-5 lg:p-0">
          <div className="rounded-3xl bg-[#1C2541] border border-white/10 p-6 space-y-5">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-2xl font-extrabold text-white">الأوامر الصوتية السريعة</h2>
              <PWAInstallButton vibrationEnabled={settings.vibrationEnabled} />
            </div>

            <p className="text-base text-slate-300 leading-relaxed">
              تحدث مباشرة أو انقر مرتين على شاشة الكاميرا ثم قل أي أمر:
            </p>

            <ul className="space-y-3 text-base text-slate-100">
              <li className="rounded-2xl bg-[#0B132B] px-4 py-3 flex items-center justify-between gap-2">
                <span className="font-bold text-[#FFD166]">«إيه اللي قدامي؟»</span>
                <span className="text-slate-300 text-sm">وصف فوري للمكان</span>
              </li>
              <li className="rounded-2xl bg-[#0B132B] px-4 py-3 flex items-center justify-between gap-2">
                <span className="font-bold text-[#FFD166]">«اقرأ النص»</span>
                <span className="text-slate-300 text-sm">قراءة الأوراق واللافتات</span>
              </li>
              <li className="rounded-2xl bg-[#0B132B] px-4 py-3 flex items-center justify-between gap-2">
                <span className="font-bold text-[#FFD166]">«اتصل بأمي»</span>
                <span className="text-slate-300 text-sm">فتح الاتصال الهاتفي</span>
              </li>
              <li className="rounded-2xl bg-[#0B132B] px-4 py-3 flex items-center justify-between gap-2">
                <span className="font-bold text-[#FFD166]">«شغل الكشاف» / «أوقف»</span>
                <span className="text-slate-300 text-sm">تحكم كامل بالهاتف</span>
              </li>
            </ul>

            <button
              type="button"
              onClick={() => {
                triggerHaptic(40, settings.vibrationEnabled);
                setIsContactsOpen(true);
              }}
              className="w-full min-h-[64px] rounded-2xl bg-[#3A86FF] text-white font-extrabold text-lg inline-flex items-center justify-center gap-2.5 hover:bg-[#2F75EA] active:scale-[0.98] transition-all cursor-pointer"
            >
              <Phone className="w-5 h-5" aria-hidden="true" />
              <span>
                جهات الاتصال الصوتية ({settings.contacts.length})
              </span>
            </button>
          </div>

          <footer className="rounded-3xl bg-[#1C2541]/70 border border-white/10 p-5 flex items-start gap-3 text-slate-200">
            <ShieldAlert className="w-6 h-6 text-[#FFD166] shrink-0 mt-0.5" aria-hidden="true" />
            <div className="space-y-2 text-sm sm:text-base leading-relaxed">
              <p>وصلني أداة مساعدة ذكية ولا تغني عن العصا البيضاء أو كلب الإرشاد.</p>
              <button
                type="button"
                onClick={() => setIsSettingsOpen(true)}
                className="text-[#3A86FF] font-bold hover:underline cursor-pointer"
              >
                إعدادات الصوت والعمل بدون إنترنت
              </button>
            </div>
          </footer>
        </aside>
      </div>

      <ContactsModal
        isOpen={isContactsOpen}
        contacts={settings.contacts}
        speechRate={settings.speechRate}
        vibrationEnabled={settings.vibrationEnabled}
        onClose={() => setIsContactsOpen(false)}
        onSaveContacts={(contacts: TrustedContact[]) =>
          handleUpdateSettings({...settings, contacts})
        }
        onTriggerCall={(c) => initiatePhoneCall(c.name, c.phone)}
        onTriggerSMS={(c) => initiateSMS(c.name, c.phone)}
        onTriggerWhatsApp={(c) => initiateWhatsApp(c.name, c.phone)}
      />

      <SettingsDrawer
        isOpen={isSettingsOpen}
        settings={settings}
        visionCached={visionCached}
        ocrCached={ocrCached}
        isCachingModels={isCachingModels}
        onClose={() => setIsSettingsOpen(false)}
        onUpdateSettings={handleUpdateSettings}
        onPreloadOfflineModels={() => void handlePreloadOfflineModels()}
      />
    </div>
  );
}
