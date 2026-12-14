import {useCallback, useEffect, useRef, useState} from 'react';
import {
  AlertTriangle,
  ArrowRight,
  AudioLines,
  Banknote,
  Camera,
  ChevronLeft,
  Eye,
  FileText,
  Globe,
  HardDriveDownload,
  MessageCircle,
  Mic,
  MicOff,
  OctagonX,
  Palette,
  Phone,
  Pill,
  Plus,
  Settings,
  ShieldAlert,
  Siren,
  SlidersHorizontal,
  Users,
  Volume2,
  X,
  Zap,
  ZapOff,
} from 'lucide-react';
import {CameraSkeleton} from './components/CameraSkeleton';
import {ChatView, type ChatUiMessage} from './components/ChatView';
import {ContactsModal} from './components/ContactsModal';
import {OnboardingView} from './components/OnboardingView';
import {PhoneViewportShell} from './components/PhoneViewportShell';
import {PWAInstallButton} from './components/PWAInstallButton';
import {SettingsDrawer} from './components/SettingsDrawer';
import {UiverseAILoader} from './components/uiverse/UiverseAILoader';
import {UiverseConicPattern} from './components/uiverse/UiverseConicPattern';
import {UiverseGliderTabs} from './components/uiverse/UiverseGliderTabs';
import {UiverseThemeSwitch} from './components/uiverse/UiverseThemeSwitch';
import {
  ensureVisionModel,
  isVisionModelReady,
  SceneTracker,
  setCameraTorch,
  startRearCamera,
  stopCameraStream,
  type DetectedObject,
} from './modules/ai-vision';
import {
  ARABIC_DIALECTS,
  getDialectCopy,
  getDialectDefinition,
  getVoicePersona,
  type ArabicDialect,
  type VoicePersonaId,
} from './modules/dialect-voices';
import {ensureOCRWorker, isOCRWorkerReady, readTextFromVideo} from './modules/ocr-reader';
import {
  analyzeColorAndLightFromVideo,
  analyzeWithServerVision,
  captureFaceDataUrl,
  chatWithAssistant,
  detectBarcodeFromVideo,
  getCurrentLocationUrl,
  identifyFaceWithServer,
} from './modules/smart-tools';
import {
  findMatchingContact,
  loadSettings,
  normalizeArabicForMatch,
  sanitizePhone,
  sanitizeText,
  saveSettings,
  triggerHaptic,
  type KnownPerson,
  type TrustedContact,
  type UserSettings,
} from './modules/storage';
import {useShouldUsePhoneFrame} from './modules/useDeviceFrame';
import {useOnlineStatus} from './modules/usePWAInstall';
import {
  isVisualQuestionTranscript,
  voiceEngine,
  type ParsedVoiceCommand,
} from './modules/voice-engine';

type CameraMode = 'live' | 'ocr' | 'describe';
type ExtraPanelTab = 'voice' | 'shortcuts' | 'contacts' | 'offline';
type AppPage = 'camera' | 'extras' | 'chat';

export default function App() {
  const usePhoneFrame = useShouldUsePhoneFrame();
  const [settings, setSettings] = useState<UserSettings>(() => loadSettings());
  const [activeMode, setActiveMode] = useState<CameraMode>('live');
  const [activeExtraTab, setActiveExtraTab] = useState<ExtraPanelTab>('voice');
  const [activePage, setActivePage] = useState<AppPage>('camera');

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
  const [logoError, setLogoError] = useState(false);

  const [captionText, setCaptionText] = useState<string>(
    () => getDialectCopy(loadSettings().dialect).handsFreeIdleCaption,
  );
  const [sosAlertDispatch, setSosAlertDispatch] = useState<{
    numbers: string[];
    message: string;
  } | null>(null);
  const [chatMessages, setChatMessages] = useState<ChatUiMessage[]>([]);
  const [isChatSending, setIsChatSending] = useState(false);
  const [chatAttachCamera, setChatAttachCamera] = useState(true);
  const [isVoiceChatLoop, setIsVoiceChatLoop] = useState(false);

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
  const autoStartedRef = useRef(false);
  const lastFaceCheckRef = useRef(0);
  const isCheckingFaceRef = useRef(false);
  const lastAnnouncedFaceRef = useRef<{name: string; at: number}>({name: '', at: 0});
  const chatMessagesRef = useRef<ChatUiMessage[]>([]);
  const chatAttachCameraRef = useRef(true);
  const activePageRef = useRef<AppPage>('camera');
  const voiceChatLoopRef = useRef(false);
  const handleVoiceAssistantOnceRef = useRef<() => void>(() => {});
  const commandHandlerRef = useRef<(cmd: ParsedVoiceCommand) => void>(() => {});

  useEffect(() => {
    chatMessagesRef.current = chatMessages;
  }, [chatMessages]);

  useEffect(() => {
    chatAttachCameraRef.current = chatAttachCamera;
  }, [chatAttachCamera]);

  useEffect(() => {
    activePageRef.current = activePage;
    if (activePage !== 'chat' && voiceChatLoopRef.current) {
      voiceChatLoopRef.current = false;
      setIsVoiceChatLoop(false);
    }
  }, [activePage]);

  useEffect(() => {
    voiceChatLoopRef.current = isVoiceChatLoop;
  }, [isVoiceChatLoop]);

  useEffect(() => {
    settingsRef.current = settings;
    voiceEngine.setVoiceConfig(settings.dialect, settings.voiceName, settings.sosTriggerPhrase);
  }, [settings]);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', settings.theme === 'dark');
  }, [settings.theme]);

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
      const strokeColor = isClose ? '#FF5A1F' : '#FFFFFF';

      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = isClose ? 4 : 3;
      ctx.strokeRect(x, y, w, h);

      const label = `${obj.labelAr} · ${obj.direction}`;
      ctx.font = 'bold 20px Cairo, sans-serif';
      const textWidth = ctx.measureText(label).width;
      const boxY = Math.max(0, y - 34);

      ctx.fillStyle = isClose ? '#FF5A1F' : 'rgba(17, 24, 39, 0.88)';
      ctx.fillRect(x, boxY, textWidth + 20, 32);

      ctx.fillStyle = '#FFFFFF';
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
      const errMsg = getDialectCopy(settingsRef.current.dialect).cameraPermissionError;
      setCaptionText(errMsg);
      voiceEngine.speak(errMsg, {rate: settingsRef.current.speechRate});
      return false;
    }
  }, []);

  const toggleTorch = useCallback(
    async (desiredState?: boolean) => {
      const copy = getDialectCopy(settingsRef.current.dialect);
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
        voiceEngine.speak(next ? copy.torchOn : copy.torchOff, {
          rate: settingsRef.current.speechRate,
        });
      } else {
        voiceEngine.speak(copy.torchUnsupported, {
          rate: settingsRef.current.speechRate,
        });
      }
    },
    [ensureCameraRunning],
  );

  const stopAllActivity = useCallback(
    (announce = false) => {
      const copy = getDialectCopy(settingsRef.current.dialect);
      isLiveRef.current = false;
      isTorchRef.current = false;
      voiceChatLoopRef.current = false;
      setIsLiveVision(false);
      setIsTorchOn(false);
      setIsListeningMic(false);
      setIsReadingOCR(false);
      setIsLoadingModel(false);
      setHasCloseObstacle(false);
      setIsVoiceChatLoop(false);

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
        setCaptionText(copy.stoppedAll);
        voiceEngine.speak(copy.stoppedAll, {rate: settingsRef.current.speechRate});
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
        settingsRef.current.dialect,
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

      // Throttled automatic familiar-face recognition when a person enters view
      const hasPerson = analysis.objects.some((o) => o.labelEn === 'person');
      const now = Date.now();
      if (
        hasPerson &&
        settingsRef.current.knownPeople.length > 0 &&
        navigator.onLine &&
        !isCheckingFaceRef.current &&
        now - lastFaceCheckRef.current > 8000 &&
        videoRef.current
      ) {
        lastFaceCheckRef.current = now;
        isCheckingFaceRef.current = true;
        void identifyFaceWithServer(
          videoRef.current,
          settingsRef.current.knownPeople,
          settingsRef.current.dialect,
        )
          .then((faceRes) => {
            if (!isLiveRef.current || !faceRes.matchedName) return;
            const prev = lastAnnouncedFaceRef.current;
            const ts = Date.now();
            if (prev.name === faceRes.matchedName && ts - prev.at < 20000) return;
            lastAnnouncedFaceRef.current = {name: faceRes.matchedName, at: ts};
            setCaptionText(faceRes.text);
            triggerHaptic([45, 30, 45], settingsRef.current.vibrationEnabled);
            voiceEngine.speak(faceRes.text, {rate: settingsRef.current.speechRate});
          })
          .catch(() => {})
          .finally(() => {
            isCheckingFaceRef.current = false;
          });
      }
    } catch {
      // Resilient frame error recovery
    }

    if (isLiveRef.current) {
      loopTimerRef.current = window.setTimeout(() => {
        void runLiveDetectionStep();
      }, 180);
    }
  }, [drawDetectionsOverlay]);

  const startLiveVision = useCallback(async () => {
    const copy = getDialectCopy(settingsRef.current.dialect);
    triggerHaptic(45, settingsRef.current.vibrationEnabled);

    if (isLiveRef.current) {
      stopAllActivity(false);
      setCaptionText(copy.stoppedLive);
      voiceEngine.speak(copy.stoppedLive, {rate: settingsRef.current.speechRate});
      return;
    }

    setActiveMode('live');
    setIsLoadingModel(true);
    setCaptionText(copy.loadingVision);
    voiceEngine.speak(copy.loadingVision, {rate: settingsRef.current.speechRate});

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
      setCaptionText(copy.visionModelError);
      voiceEngine.speak(copy.visionModelError, {rate: settingsRef.current.speechRate});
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
        settingsRef.current.dialect,
      );
      if (isLiveRef.current) {
        setHasCloseObstacle(first.hasCloseObstacle);
        drawDetectionsOverlay(first.objects);
        setCaptionText(first.summaryAr);
        voiceEngine.speak(first.summaryAr, {rate: settingsRef.current.speechRate});
        loopTimerRef.current = window.setTimeout(() => {
          void runLiveDetectionStep();
        }, 180);
      }
    }
  }, [drawDetectionsOverlay, ensureCameraRunning, runLiveDetectionStep, stopAllActivity]);

  const handleDescribeOnce = useCallback(async () => {
    const copy = getDialectCopy(settingsRef.current.dialect);
    triggerHaptic(45, settingsRef.current.vibrationEnabled);

    const wasLive = isLiveRef.current;
    if (wasLive && loopTimerRef.current !== null) {
      window.clearTimeout(loopTimerRef.current);
      loopTimerRef.current = null;
    }

    setIsLoadingModel(true);
    setCaptionText(copy.analyzingOnce);
    voiceEngine.speak(copy.analyzingOnce, {rate: settingsRef.current.speechRate});

    const camOk = await ensureCameraRunning();
    if (!camOk) {
      setIsLoadingModel(false);
      return;
    }

    try {
      if (!wasLive) {
        await new Promise((r) => setTimeout(r, 650));
      }

      if (!videoRef.current) return;

      // Update local bounding boxes if model is already cached (fast, non-blocking)
      let localAnalysisPromise: Promise<void> | null = null;
      if (isVisionModelReady()) {
        localAnalysisPromise = trackerRef.current
          .analyzeFrame(
            videoRef.current,
            settingsRef.current.announceIntervalMs,
            true,
            settingsRef.current.dialect,
          )
          .then((analysis) => {
            setHasCloseObstacle(analysis.hasCloseObstacle);
            drawDetectionsOverlay(analysis.objects);
            if (analysis.hasCloseObstacle) {
              triggerHaptic([90, 50, 90], settingsRef.current.vibrationEnabled);
            }
          })
          .catch(() => {});
      }

      if (typeof navigator !== 'undefined' && navigator.onLine) {
        try {
          const aiDescription = await analyzeWithServerVision(
            videoRef.current,
            'describe',
            settingsRef.current.dialect,
          );
          if (localAnalysisPromise) {
            await localAnalysisPromise;
          }
          setCaptionText(aiDescription);
          triggerHaptic([40, 40], settingsRef.current.vibrationEnabled);
          voiceEngine.speak(aiDescription, {rate: settingsRef.current.speechRate});
          return;
        } catch {
          // Fall back cleanly to local COCO-SSD vision if server vision is unavailable
        }
      }

      await ensureVisionModel();
      setVisionCached(true);
      const analysis = await trackerRef.current.analyzeFrame(
        videoRef.current,
        settingsRef.current.announceIntervalMs,
        true,
        settingsRef.current.dialect,
      );
      setHasCloseObstacle(analysis.hasCloseObstacle);
      drawDetectionsOverlay(analysis.objects);
      setCaptionText(analysis.summaryAr);
      if (analysis.hasCloseObstacle) {
        triggerHaptic([90, 50, 90], settingsRef.current.vibrationEnabled);
      }
      voiceEngine.speak(analysis.summaryAr, {rate: settingsRef.current.speechRate});
    } catch {
      setCaptionText(copy.describeError);
      voiceEngine.speak(copy.describeError, {rate: settingsRef.current.speechRate});
    } finally {
      setIsLoadingModel(false);
      if (wasLive && isLiveRef.current) {
        loopTimerRef.current = window.setTimeout(() => {
          void runLiveDetectionStep();
        }, 1600);
      }
    }
  }, [drawDetectionsOverlay, ensureCameraRunning, runLiveDetectionStep]);

  const handleReadOCR = useCallback(async () => {
    const copy = getDialectCopy(settingsRef.current.dialect);
    triggerHaptic(45, settingsRef.current.vibrationEnabled);
    if (isReadingOCR) return;

    const wasLive = isLiveRef.current;
    if (wasLive && loopTimerRef.current !== null) {
      window.clearTimeout(loopTimerRef.current);
      loopTimerRef.current = null;
    }

    setIsReadingOCR(true);
    setCaptionText(copy.readingOCR);
    voiceEngine.speak(copy.readingOCR, {rate: settingsRef.current.speechRate});

    const camOk = await ensureCameraRunning();
    if (!camOk) {
      setIsReadingOCR(false);
      return;
    }

    try {
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        await ensureOCRWorker();
        setOcrCached(true);
      }

      if (!wasLive) {
        await new Promise((r) => setTimeout(r, 650));
      }

      if (videoRef.current) {
        const result = await readTextFromVideo(videoRef.current, settingsRef.current.dialect);
        if (isOCRWorkerReady()) {
          setOcrCached(true);
        }
        setCaptionText(result.spokenMessageAr);
        triggerHaptic(result.hasText ? [40, 40] : 40, settingsRef.current.vibrationEnabled);
        voiceEngine.speak(result.spokenMessageAr, {rate: settingsRef.current.speechRate});
      }
    } catch {
      setCaptionText(copy.ocrError);
      voiceEngine.speak(copy.ocrError, {rate: settingsRef.current.speechRate});
    } finally {
      setIsReadingOCR(false);
      if (wasLive && isLiveRef.current) {
        loopTimerRef.current = window.setTimeout(() => {
          void runLiveDetectionStep();
        }, 1400);
      }
    }
  }, [ensureCameraRunning, isReadingOCR, runLiveDetectionStep]);

  const handleSmartVision = useCallback(
    async (mode: 'money' | 'medicine') => {
      const copy = getDialectCopy(settingsRef.current.dialect);
      triggerHaptic(45, settingsRef.current.vibrationEnabled);
      setActivePage('camera');

      const wasLive = isLiveRef.current;
      if (wasLive && loopTimerRef.current !== null) {
        window.clearTimeout(loopTimerRef.current);
        loopTimerRef.current = null;
      }

      const startLabel = mode === 'money' ? copy.checkingMoney : copy.checkingMedicine;
      setIsLoadingModel(true);
      setCaptionText(startLabel);
      voiceEngine.speak(startLabel, {rate: settingsRef.current.speechRate});

      const camOk = await ensureCameraRunning();
      if (!camOk) {
        setIsLoadingModel(false);
        return;
      }

      try {
        if (!wasLive) {
          await new Promise((r) => setTimeout(r, 650));
        }

        if (!videoRef.current) return;

        let barcodeInfo = '';
        if (mode === 'medicine') {
          const code = await detectBarcodeFromVideo(videoRef.current);
          if (code) {
            barcodeInfo = `الباركود رقم ${code}. `;
          }
        }

        if (navigator.onLine) {
          const resultText = await analyzeWithServerVision(
            videoRef.current,
            mode,
            settingsRef.current.dialect,
          );
          const fullMsg = `${barcodeInfo}${resultText}`.trim();
          setCaptionText(fullMsg);
          triggerHaptic([40, 40], settingsRef.current.vibrationEnabled);
          voiceEngine.speak(fullMsg, {rate: settingsRef.current.speechRate});
        } else if (mode === 'medicine') {
          await ensureOCRWorker();
          setOcrCached(true);
          const ocrResult = await readTextFromVideo(videoRef.current, settingsRef.current.dialect);
          const fullMsg = `${barcodeInfo}${ocrResult.spokenMessageAr}`.trim();
          setCaptionText(fullMsg);
          voiceEngine.speak(fullMsg, {rate: settingsRef.current.speechRate});
        } else {
          setCaptionText(copy.smartVisionError);
          voiceEngine.speak(copy.smartVisionError, {rate: settingsRef.current.speechRate});
        }
      } catch (err) {
        const msg = err instanceof Error && err.message ? err.message : copy.smartVisionError;
        setCaptionText(msg);
        voiceEngine.speak(msg, {rate: settingsRef.current.speechRate});
      } finally {
        setIsLoadingModel(false);
        if (wasLive && isLiveRef.current) {
          loopTimerRef.current = window.setTimeout(() => {
            void runLiveDetectionStep();
          }, 800);
        }
      }
    },
    [ensureCameraRunning, runLiveDetectionStep],
  );

  const handleDetectColorAndLight = useCallback(async () => {
    const copy = getDialectCopy(settingsRef.current.dialect);
    triggerHaptic(35, settingsRef.current.vibrationEnabled);
    setActivePage('camera');
    setCaptionText(copy.checkingColor);

    const camOk = await ensureCameraRunning();
    if (!camOk || !videoRef.current) return;

    await new Promise((r) => setTimeout(r, 150));
    try {
      const msg = analyzeColorAndLightFromVideo(videoRef.current, settingsRef.current.dialect);
      setCaptionText(msg);
      voiceEngine.speak(msg, {rate: settingsRef.current.speechRate});
    } catch {
      setCaptionText(copy.describeError);
      voiceEngine.speak(copy.describeError, {rate: settingsRef.current.speechRate});
    }
  }, [ensureCameraRunning]);

  const handleSaveFace = useCallback(
    async (rawName: string) => {
      const copy = getDialectCopy(settingsRef.current.dialect);
      const cleanName = sanitizeText(rawName, 36);
      if (!cleanName) return;

      triggerHaptic(40, settingsRef.current.vibrationEnabled);
      const wasActive = Boolean(streamRef.current && videoRef.current && videoRef.current.readyState >= 2);
      const camOk = await ensureCameraRunning();
      if (!camOk || !videoRef.current) return;

      if (!wasActive) {
        await new Promise((r) => setTimeout(r, 260));
      }

      try {
        const photoDataUrl = captureFaceDataUrl(videoRef.current);
        const newPerson: KnownPerson = {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          name: cleanName,
          photoDataUrl,
          createdAt: Date.now(),
        };
        const normTarget = normalizeArabicForMatch(cleanName);
        const filtered = settingsRef.current.knownPeople.filter(
          (p) => normalizeArabicForMatch(p.name) !== normTarget,
        );
        const updated = saveSettings({
          ...settingsRef.current,
          knownPeople: [newPerson, ...filtered].slice(0, 12),
        });
        setSettings(updated);
        const okMsg = copy.saveFaceSuccess(cleanName);
        setCaptionText(okMsg);
        triggerHaptic([50, 35, 50], updated.vibrationEnabled);
        voiceEngine.speak(okMsg, {rate: updated.speechRate});
      } catch {
        setCaptionText(copy.describeError);
        voiceEngine.speak(copy.describeError, {rate: settingsRef.current.speechRate});
      }
    },
    [ensureCameraRunning],
  );

  const handleRecognizeFace = useCallback(
    async (silentIfUnknown = false) => {
      const copy = getDialectCopy(settingsRef.current.dialect);
      const people = settingsRef.current.knownPeople;
      if (people.length === 0) {
        if (!silentIfUnknown) {
          setCaptionText(copy.noFacesSaved);
          voiceEngine.speak(copy.noFacesSaved, {rate: settingsRef.current.speechRate});
        }
        return;
      }

      if (!silentIfUnknown) {
        triggerHaptic(45, settingsRef.current.vibrationEnabled);
        setActivePage('camera');
        setIsLoadingModel(true);
        setCaptionText(copy.recognizingFace);
        voiceEngine.speak(copy.recognizingFace, {rate: settingsRef.current.speechRate});
      }

      const wasActive = Boolean(streamRef.current && videoRef.current && videoRef.current.readyState >= 2);
      const camOk = await ensureCameraRunning();
      if (!camOk || !videoRef.current) {
        if (!silentIfUnknown) setIsLoadingModel(false);
        return;
      }

      if (!wasActive) {
        await new Promise((r) => setTimeout(r, 260));
      }

      try {
        if (!navigator.onLine) {
          if (!silentIfUnknown) {
            setCaptionText(copy.smartVisionError);
            voiceEngine.speak(copy.smartVisionError, {rate: settingsRef.current.speechRate});
          }
          return;
        }
        const result = await identifyFaceWithServer(
          videoRef.current,
          people,
          settingsRef.current.dialect,
        );
        if (result.matchedName || !silentIfUnknown) {
          setCaptionText(result.text);
          triggerHaptic([45, 35, 45], settingsRef.current.vibrationEnabled);
          voiceEngine.speak(result.text, {rate: settingsRef.current.speechRate});
        }
      } catch {
        if (!silentIfUnknown) {
          setCaptionText(copy.smartVisionError);
          voiceEngine.speak(copy.smartVisionError, {rate: settingsRef.current.speechRate});
        }
      } finally {
        if (!silentIfUnknown) setIsLoadingModel(false);
      }
    },
    [ensureCameraRunning],
  );

  const handleEmergencySOS = useCallback(async () => {
    const copy = getDialectCopy(settingsRef.current.dialect);
    triggerHaptic([120, 60, 120, 60, 200], settingsRef.current.vibrationEnabled);

    const configuredNumbers =
      settingsRef.current.sosNumbers.length > 0
        ? settingsRef.current.sosNumbers
        : settingsRef.current.contacts.map((c) => c.phone);

    if (configuredNumbers.length === 0) {
      setCaptionText(copy.sosNoContacts);
      voiceEngine.speak(copy.sosNoContacts, {rate: settingsRef.current.speechRate});
      setIsSettingsOpen(true);
      return;
    }

    setCaptionText(copy.sendingSos);
    voiceEngine.speak(copy.sendingSos, {rate: settingsRef.current.speechRate});

    const sender = settingsRef.current.userName || 'مستخدم وصلني';
    const primaryPhone = sanitizePhone(configuredNumbers[0]);
    const primaryDigits = primaryPhone.replace(/\+/g, '');

    try {
      const {mapsUrl} = await getCurrentLocationUrl();
      const sosText = `طوارئ من ${sender} عبر تطبيق وصلني! أحتاج مساعدة، ده موقعي الحالي: ${mapsUrl}`;
      setSosAlertDispatch({numbers: configuredNumbers, message: sosText});

      const confirmMsg =
        configuredNumbers.length > 1
          ? `تم تحديد موقعك، جاري إرسال رسالة الطوارئ للأرقام المحفوظة (${configuredNumbers.length} أرقام).`
          : `تم تحديد موقعك، وبفتح رسالة الطوارئ لرقم ${primaryPhone}.`;
      setCaptionText(confirmMsg);
      voiceEngine.speak(confirmMsg, {
        rate: settingsRef.current.speechRate,
        onEnd: () => {
          window.location.href = `https://wa.me/${primaryDigits}?text=${encodeURIComponent(sosText)}`;
        },
      });
    } catch {
      const fallbackMsg = `معرفتش أحدد الموقع بدقة، هتصل دلوقتي بالرقم ${primaryPhone}.`;
      setCaptionText(fallbackMsg);
      voiceEngine.speak(fallbackMsg, {
        rate: settingsRef.current.speechRate,
        onEnd: () => {
          window.location.href = `tel:${primaryPhone}`;
        },
      });
    }
  }, []);

  const initiatePhoneCall = useCallback((contactName: string, phone: string) => {
    const cleanPhone = sanitizePhone(phone);
    if (!cleanPhone) return;
    triggerHaptic([50, 40, 50], settingsRef.current.vibrationEnabled);
    const msg = getDialectCopy(settingsRef.current.dialect).calling(contactName);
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
    const msg = getDialectCopy(settingsRef.current.dialect).sendingSms(contactName);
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
    const msg = getDialectCopy(settingsRef.current.dialect).openingWhatsApp(contactName);
    setCaptionText(msg);
    voiceEngine.speak(msg, {
      rate: settingsRef.current.speechRate,
      onEnd: () => {
        window.location.href = `https://wa.me/${digitsOnly}`;
      },
    });
  }, []);

  const handlePreloadOfflineModels = useCallback(async () => {
    const copy = getDialectCopy(settingsRef.current.dialect);
    setIsCachingModels(true);
    setCaptionText(copy.preloadingOffline);
    voiceEngine.speak(copy.preloadingOffline, {rate: settingsRef.current.speechRate});

    try {
      await ensureVisionModel();
      setVisionCached(true);
      await ensureOCRWorker();
      setOcrCached(true);
      setCaptionText(copy.preloadDone);
      triggerHaptic([40, 40, 60], settingsRef.current.vibrationEnabled);
      voiceEngine.speak(copy.preloadDone, {rate: settingsRef.current.speechRate});
    } catch {
      setCaptionText(copy.preloadFail);
      voiceEngine.speak(copy.preloadFail, {rate: settingsRef.current.speechRate});
    } finally {
      setIsCachingModels(false);
    }
  }, []);

  const handleSelectDialect = useCallback((nextDialect: ArabicDialect) => {
    triggerHaptic(35, settingsRef.current.vibrationEnabled);
    const updated = saveSettings({...settingsRef.current, dialect: nextDialect});
    setSettings(updated);
    voiceEngine.setVoiceConfig(nextDialect, updated.voiceName, updated.sosTriggerPhrase);
    const label = getDialectDefinition(nextDialect).label;
    const msg = getDialectCopy(nextDialect).dialectChanged(label);
    setCaptionText(msg);
    voiceEngine.speak(msg, {
      rate: updated.speechRate,
      dialect: nextDialect,
      voiceName: updated.voiceName,
    });
  }, []);

  const handleSendChatMessage = useCallback(
    async (rawText: string, options?: {speakReply?: boolean; forceCamera?: boolean}) => {
      const cleanText = rawText
        .replace(/[\u0000-\u001F\u007F]/g, ' ')
        .trim()
        .slice(0, 1200);
      if (!cleanText) return;

      const userMsg: ChatUiMessage = {
        id: `u-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        role: 'user',
        text: cleanText,
      };
      const updatedHistory = [...chatMessagesRef.current, userMsg].slice(-24);
      chatMessagesRef.current = updatedHistory;
      setChatMessages(updatedHistory);

      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        const offlineReply = 'محتاجين إنترنت للدردشة والأسئلة الذكية. الأوامر الأساسية والمساعدة بدون نت شغالين عادي.';
        const botMsg: ChatUiMessage = {
          id: `a-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          role: 'assistant',
          text: offlineReply,
        };
        const withBot = [...chatMessagesRef.current, botMsg].slice(-24);
        chatMessagesRef.current = withBot;
        setChatMessages(withBot);
        setCaptionText(offlineReply);
        if (options?.speakReply !== false) {
          voiceEngine.speak(offlineReply, {rate: settingsRef.current.speechRate});
        }
        return;
      }

      const wasLive = isLiveRef.current;
      if (wasLive && loopTimerRef.current !== null) {
        window.clearTimeout(loopTimerRef.current);
        loopTimerRef.current = null;
      }

      setIsChatSending(true);
      setIsLoadingModel(true);
      try {
        const wantCamera = options?.forceCamera ?? chatAttachCameraRef.current;
        let cameraEl: HTMLVideoElement | null = null;

        if (wantCamera) {
          const alreadyActive = Boolean(
            streamRef.current && videoRef.current && videoRef.current.readyState >= 2,
          );
          if (alreadyActive) {
            cameraEl = videoRef.current;
          } else if (options?.forceCamera || isVisualQuestionTranscript(cleanText)) {
            const camOk = await ensureCameraRunning();
            if (camOk && videoRef.current) {
              await new Promise((r) => setTimeout(r, 650));
              cameraEl = videoRef.current;
            }
          }
        }

        const {reply, usedCamera} = await chatWithAssistant({
          messages: updatedHistory.map((m) => ({role: m.role, text: m.text})),
          dialect: settingsRef.current.dialect,
          userName: settingsRef.current.userName,
          videoElement: cameraEl,
        });

        const botMsg: ChatUiMessage = {
          id: `a-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          role: 'assistant',
          text: reply,
          usedCamera,
        };
        const withBot = [...chatMessagesRef.current, botMsg].slice(-24);
        chatMessagesRef.current = withBot;
        setChatMessages(withBot);
        setCaptionText(reply);
        triggerHaptic([35, 30], settingsRef.current.vibrationEnabled);
        if (options?.speakReply !== false) {
          voiceEngine.speak(reply, {
            rate: settingsRef.current.speechRate,
            onEnd: () => {
              if (
                voiceChatLoopRef.current &&
                activePageRef.current === 'chat' &&
                !voiceEngine.isContinuousActive()
              ) {
                window.setTimeout(() => {
                  if (voiceChatLoopRef.current && activePageRef.current === 'chat') {
                    handleVoiceAssistantOnceRef.current();
                  }
                }, 260);
              }
            },
          });
        }
      } catch {
        const errReply = 'معرفتش أوصل للرد دلوقتي، جرب تسألني تاني بعد لحظة.';
        setCaptionText(errReply);
        if (options?.speakReply !== false) {
          voiceEngine.speak(errReply, {rate: settingsRef.current.speechRate});
        }
      } finally {
        setIsChatSending(false);
        setIsLoadingModel(false);
        if (wasLive && isLiveRef.current) {
          loopTimerRef.current = window.setTimeout(() => {
            void runLiveDetectionStep();
          }, 1600);
        }
      }
    },
    [ensureCameraRunning, runLiveDetectionStep],
  );

  const executeVoiceCommand = useCallback(
    (cmd: ParsedVoiceCommand) => {
      const copy = getDialectCopy(settingsRef.current.dialect);
      const chatSafeTypes = new Set<ParsedVoiceCommand['type']>([
        'stop',
        'close_modal',
        'open_settings',
        'change_dialect',
        'change_voice',
        'speed_up',
        'speed_down',
        'emergency_sos',
      ]);
      if (
        activePageRef.current === 'chat' &&
        !chatSafeTypes.has(cmd.type) &&
        cmd.rawTranscript.trim()
      ) {
        void handleSendChatMessage(cmd.rawTranscript, {
          speakReply: true,
          forceCamera:
            chatAttachCameraRef.current && isVisualQuestionTranscript(cmd.rawTranscript),
        });
        return;
      }

      switch (cmd.type) {
        case 'stop':
          stopAllActivity(true);
          if (settingsRef.current.handsFreeVoice && voiceEngine.isSpeechRecognitionSupported()) {
            window.setTimeout(() => {
              voiceEngine.startContinuousListening({
                onCommand: (nextCmd) => commandHandlerRef.current(nextCmd),
                onListeningChange: (listening) => setIsListeningMic(listening),
                onError: () => {},
              });
            }, 1400);
          }
          return;
        case 'close_modal':
          setIsContactsOpen(false);
          setIsSettingsOpen(false);
          setActivePage('camera');
          voiceEngine.speak(copy.backHome, {rate: settingsRef.current.speechRate});
          return;
        case 'open_settings':
          setIsSettingsOpen(true);
          voiceEngine.speak(copy.openedSettings, {
            rate: settingsRef.current.speechRate,
          });
          return;
        case 'open_chat':
          setActivePage('chat');
          voiceEngine.speak('فتحت الدردشة، اسألني أي حاجة أو اتكلم معايا.', {
            rate: settingsRef.current.speechRate,
          });
          return;
        case 'change_dialect':
          if (cmd.dialect) {
            handleSelectDialect(cmd.dialect);
          }
          return;
        case 'change_voice': {
          const nextVoice = cmd.voiceName ?? settingsRef.current.voiceName;
          const updated = saveSettings({...settingsRef.current, voiceName: nextVoice});
          setSettings(updated);
          voiceEngine.setVoiceConfig(updated.dialect, nextVoice, updated.sosTriggerPhrase);
          const persona = getVoicePersona(nextVoice);
          const voiceMsg = copy.voiceChanged(persona.nameAr);
          setCaptionText(voiceMsg);
          voiceEngine.speak(voiceMsg, {
            rate: updated.speechRate,
            dialect: updated.dialect,
            voiceName: nextVoice,
          });
          return;
        }
        case 'preload_offline':
          void handlePreloadOfflineModels();
          return;
        case 'read_ocr':
          setActiveMode('ocr');
          void handleReadOCR();
          return;
        case 'identify_money':
          void handleSmartVision('money');
          return;
        case 'read_medicine':
          void handleSmartVision('medicine');
          return;
        case 'detect_color_light':
          void handleDetectColorAndLight();
          return;
        case 'emergency_sos':
          void handleEmergencySOS();
          return;
        case 'save_face':
          void handleSaveFace(cmd.targetQuery ?? '');
          return;
        case 'recognize_face':
          void handleRecognizeFace(false);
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
          voiceEngine.speak(copy.openedContacts, {
            rate: settingsRef.current.speechRate,
          });
          return;
        case 'save_contact': {
          const contactName = sanitizeText(cmd.targetQuery ?? '', 30);
          const contactPhone = cmd.phoneNumber ?? '';
          if (!contactName || contactPhone.length < 3) {
            setCaptionText(copy.saveContactGuide);
            voiceEngine.speak(copy.saveContactGuide, {rate: settingsRef.current.speechRate});
            return;
          }
          const newContact: TrustedContact = {
            id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            name: contactName,
            phone: contactPhone,
          };
          const updated = saveSettings({
            ...settingsRef.current,
            contacts: [newContact, ...settingsRef.current.contacts],
          });
          setSettings(updated);
          const okMsg = copy.contactSaved(contactName);
          setCaptionText(okMsg);
          voiceEngine.speak(okMsg, {rate: updated.speechRate});
          return;
        }
        case 'change_name': {
          const nextName = sanitizeText(cmd.targetQuery ?? '', 30);
          if (!nextName) return;
          const updated = saveSettings({...settingsRef.current, userName: nextName});
          setSettings(updated);
          const msg = copy.nameChanged(nextName);
          setCaptionText(msg);
          voiceEngine.speak(msg, {rate: updated.speechRate});
          return;
        }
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
            const notFound = cmd.targetQuery
              ? copy.contactNotFound(cmd.targetQuery)
              : copy.askContactName;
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
            setCaptionText(copy.contactMissingShort);
            voiceEngine.speak(copy.contactMissingShort, {rate: settingsRef.current.speechRate});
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
            setCaptionText(copy.contactMissingShort);
            voiceEngine.speak(copy.contactMissingShort, {rate: settingsRef.current.speechRate});
          }
          return;
        }
        case 'speed_up': {
          const faster = Math.min(1.4, Number((settingsRef.current.speechRate + 0.15).toFixed(2)));
          const updated = saveSettings({...settingsRef.current, speechRate: faster});
          setSettings(updated);
          voiceEngine.speak(copy.speedUp, {rate: faster});
          return;
        }
        case 'speed_down': {
          const slower = Math.max(0.7, Number((settingsRef.current.speechRate - 0.15).toFixed(2)));
          const updated = saveSettings({...settingsRef.current, speechRate: slower});
          setSettings(updated);
          voiceEngine.speak(copy.speedDown, {rate: slower});
          return;
        }
        case 'help': {
          setCaptionText(copy.help);
          voiceEngine.speak(copy.help, {rate: settingsRef.current.speechRate});
          return;
        }
        default: {
          if (typeof navigator !== 'undefined' && navigator.onLine && cmd.rawTranscript.trim()) {
            void handleSendChatMessage(cmd.rawTranscript, {
              speakReply: true,
              forceCamera: isVisualQuestionTranscript(cmd.rawTranscript),
            });
            return;
          }
          const unknownMsg = copy.unknownCommand(cmd.rawTranscript);
          setCaptionText(unknownMsg);
          voiceEngine.speak(unknownMsg, {rate: settingsRef.current.speechRate});
        }
      }
    },
    [
      handleDescribeOnce,
      handleDetectColorAndLight,
      handleEmergencySOS,
      handlePreloadOfflineModels,
      handleReadOCR,
      handleRecognizeFace,
      handleSaveFace,
      handleSelectDialect,
      handleSendChatMessage,
      handleSmartVision,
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

  const handleToggleHandsFree = useCallback((forceEnable?: boolean) => {
    const copy = getDialectCopy(settingsRef.current.dialect);
    const next =
      typeof forceEnable === 'boolean' ? forceEnable : !settingsRef.current.handsFreeVoice;
    const updated = saveSettings({...settingsRef.current, handsFreeVoice: next});
    setSettings(updated);

    if (!next) {
      voiceEngine.stopListening();
      setIsListeningMic(false);
      voiceEngine.speak(copy.handsFreeOff, {rate: updated.speechRate});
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
      voiceEngine.speak(copy.handsFreeOn, {rate: updated.speechRate});
    }
  }, []);

  const handleVoiceAssistantOnce = useCallback(() => {
    const copy = getDialectCopy(settingsRef.current.dialect);
    triggerHaptic(50, settingsRef.current.vibrationEnabled);

    if (!voiceEngine.isSpeechRecognitionSupported()) {
      const msg = 'الأوامر الصوتية مش مدعومة في المتصفح ده، استخدم الأزرار مباشرة.';
      setCaptionText(msg);
      voiceEngine.speak(msg, {rate: settingsRef.current.speechRate});
      return;
    }

    setIsListeningMic(true);
    setCaptionText(copy.listeningOnceCaption);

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

  useEffect(() => {
    handleVoiceAssistantOnceRef.current = handleVoiceAssistantOnce;
  }, [handleVoiceAssistantOnce]);

  const handleToggleVoiceChatLoop = useCallback(() => {
    const next = !voiceChatLoopRef.current;
    voiceChatLoopRef.current = next;
    setIsVoiceChatLoop(next);
    if (!next) {
      voiceEngine.stopSpeaking();
      voiceEngine.stopListening();
      setIsListeningMic(false);
      return;
    }
    handleVoiceAssistantOnce();
  }, [handleVoiceAssistantOnce]);

  const handlePrimaryAction = useCallback(() => {
    if (activeMode === 'live') {
      void startLiveVision();
    } else if (activeMode === 'ocr') {
      void handleReadOCR();
    } else {
      void handleDescribeOnce();
    }
  }, [activeMode, handleDescribeOnce, handleReadOCR, startLiveVision]);

  const handleModeSelect = (mode: CameraMode) => {
    const copy = getDialectCopy(settings.dialect);
    triggerHaptic(35, settings.vibrationEnabled);
    setActiveMode(mode);
    const label =
      mode === 'live' ? copy.modeLive : mode === 'ocr' ? copy.modeOcr : copy.modeDescribe;
    setCaptionText(label);
    voiceEngine.speak(label, {rate: settings.speechRate});
  };

  const handleThemeToggle = () => {
    const nextTheme = settings.theme === 'light' ? 'dark' : 'light';
    triggerHaptic(35, settings.vibrationEnabled);
    const updated = saveSettings({...settings, theme: nextTheme});
    setSettings(updated);
  };

  const handleViewfinderTap = () => {
    const now = Date.now();
    if (now - lastTapRef.current < 340) {
      lastTapRef.current = 0;
      handleVoiceAssistantOnce();
      return;
    }
    lastTapRef.current = now;
    if (!voiceEngine.isContinuousActive() && settingsRef.current.handsFreeVoice) {
      voiceEngine.startContinuousListening({
        onCommand: (cmd) => commandHandlerRef.current(cmd),
        onListeningChange: (listening) => setIsListeningMic(listening),
        onError: () => {},
      });
    }
  };

  useEffect(() => {
    if (!settings.userName || autoStartedRef.current) return;
    autoStartedRef.current = true;

    const bootVoice = () => {
      const copy = getDialectCopy(settingsRef.current.dialect);
      const welcome = copy.welcomeBack(settingsRef.current.userName);
      setCaptionText(welcome);
      voiceEngine.speak(welcome, {
        rate: settingsRef.current.speechRate,
        dialect: settingsRef.current.dialect,
        voiceName: settingsRef.current.voiceName,
        onEnd: () => {
          if (settingsRef.current.handsFreeVoice && voiceEngine.isSpeechRecognitionSupported()) {
            voiceEngine.startContinuousListening({
              onCommand: (cmd) => commandHandlerRef.current(cmd),
              onListeningChange: (listening) => setIsListeningMic(listening),
              onError: () => {},
            });
          }
        },
      });
    };

    const timer = window.setTimeout(bootVoice, 450);

    // Silently pre-warm object detection model in background for instant recognition
    const warmupTimer = window.setTimeout(() => {
      void ensureVisionModel()
        .then(() => setVisionCached(true))
        .catch(() => {});
    }, 800);

    const handleAnyTouchUnlock = () => {
      if (!voiceEngine.isContinuousActive() && settingsRef.current.handsFreeVoice) {
        voiceEngine.startContinuousListening({
          onCommand: (cmd) => commandHandlerRef.current(cmd),
          onListeningChange: (listening) => setIsListeningMic(listening),
          onError: () => {},
        });
      }
    };
    window.addEventListener('pointerdown', handleAnyTouchUnlock, {once: true});

    return () => {
      window.clearTimeout(timer);
      window.clearTimeout(warmupTimer);
      window.removeEventListener('pointerdown', handleAnyTouchUnlock);
    };
  }, [settings.userName]);

  const handleOnboardingComplete = (payload: {
    userName: string;
    dialect: ArabicDialect;
    voiceName: VoicePersonaId;
  }) => {
    autoStartedRef.current = true;
    const nextSettings = saveSettings({
      ...settings,
      userName: payload.userName,
      dialect: payload.dialect,
      voiceName: payload.voiceName,
      hasHeardSafetyNotice: true,
    });
    setSettings(nextSettings);
    voiceEngine.setVoiceConfig(payload.dialect, nextSettings.voiceName, nextSettings.sosTriggerPhrase);
    const welcome = getDialectCopy(payload.dialect).welcomeFirstTime(payload.userName);
    setCaptionText(welcome);
    voiceEngine.speak(welcome, {
      rate: nextSettings.speechRate,
      dialect: payload.dialect,
      voiceName: nextSettings.voiceName,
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
    voiceEngine.setVoiceConfig(saved.dialect, saved.voiceName, saved.sosTriggerPhrase);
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
    return (
      <PhoneViewportShell enabled={usePhoneFrame}>
        <OnboardingView
          initialDialect={settings.dialect}
          initialVoiceName={settings.voiceName}
          isLightTheme={settings.theme === 'light'}
          onToggleTheme={handleThemeToggle}
          onComplete={handleOnboardingComplete}
        />
      </PhoneViewportShell>
    );
  }

  const primaryActionLabel =
    activeMode === 'live'
      ? isLiveVision
        ? 'أوقف المساعد المباشر'
        : 'شغّل المساعد المباشر'
      : activeMode === 'ocr'
        ? 'اقرأ الكلام دلوقتي'
        : 'اوصف اللي قدامي';

  const activeDialectDef = getDialectDefinition(settings.dialect);
  const activeVoicePersona = getVoicePersona(settings.voiceName);

  return (
    <PhoneViewportShell enabled={usePhoneFrame}>
      <div
        dir="rtl"
        className="relative flex-1 min-h-full text-[#111827] dark:text-[#F8FAFC] flex flex-col"
      >
      <UiverseConicPattern className="fixed inset-0 z-0 pointer-events-none" />

      {/* Clean Top Navigation Header — Always Fits All Controls Including Extras & Settings */}
      <header className="sticky top-0 z-30 shrink-0 bg-white/95 dark:bg-[#1E293B]/95 backdrop-blur-sm border-b border-[#E5E7EB] dark:border-[#334155]">
        <div className="max-w-7xl mx-auto px-2 sm:px-5 h-13 sm:h-14 flex items-center justify-between gap-1.5 sm:gap-2">
          {/* Brand Zone */}
          <div className="flex items-center gap-2 shrink-0">
            {!logoError ? (
              <img
                src="/assets/aistudio/image_d667797f_6990aff7.jpg"
                alt="شعار وصلني"
                referrerPolicy="no-referrer"
                onError={() => setLogoError(true)}
                className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl object-cover border border-[#E5E7EB] dark:border-[#334155]"
              />
            ) : (
              <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-[#FF5A1F] text-white flex items-center justify-center font-extrabold text-sm">
                و
              </div>
            )}
            <span className="hidden sm:inline text-base sm:text-lg font-extrabold text-[#111827] dark:text-[#F8FAFC] whitespace-nowrap">
              وصلني
            </span>
          </div>

          {/* Quiet Unboxed Status Text */}
          <p className="hidden xl:block text-sm text-[#4B5563] dark:text-[#94A3B8] truncate">
            أهلاً يا <strong className="text-[#111827] dark:text-[#F8FAFC]">{settings.userName}</strong>
            {' · '}
            {activeDialectDef.label} ({activeVoicePersona.nameAr})
            {' · '}
            {isOnline
              ? swOfflineReady
                ? 'جاهز بدون نت'
                : 'صوت طبيعي معتمد'
              : 'وضع الطيران نشط'}
          </p>

          {/* Header Controls (Guaranteed Visible on Portrait & Landscape) */}
          <div className="flex items-center gap-1 sm:gap-2 shrink-0">
            <UiverseThemeSwitch
              isLight={settings.theme === 'light'}
              onToggle={handleThemeToggle}
              compact
            />

            <button
              type="button"
              onClick={() => void toggleTorch()}
              aria-pressed={isTorchOn}
              aria-label={isTorchOn ? 'إطفاء فلاش الكاميرا' : 'تشغيل فلاش الكاميرا'}
              className={`interactive-control h-9 min-w-[36px] px-2 rounded-xl border inline-flex items-center justify-center gap-1 cursor-pointer ${
                isTorchOn
                  ? 'bg-[#FF5A1F] border-[#FF5A1F] text-white'
                  : 'bg-[#F8F9FA] dark:bg-[#0F172A] border-[#E5E7EB] dark:border-[#334155] text-[#111827] dark:text-[#F8FAFC] hover:bg-white dark:hover:bg-[#334155]/40'
              }`}
            >
              {isTorchOn ? (
                <Zap className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
              ) : (
                <ZapOff
                  className="w-4 h-4 text-[#4B5563] dark:text-[#94A3B8]"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
              )}
              <span className="hidden md:inline text-xs font-semibold">الكشاف</span>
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
              className={`interactive-control h-9 min-w-[36px] px-2 sm:px-2.5 rounded-xl border inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                settings.handsFreeVoice
                  ? 'bg-[#FFF5F0] dark:bg-[#FF5A1F]/15 border-[#FF5A1F]/40 text-[#FF5A1F]'
                  : 'bg-[#F8F9FA] dark:bg-[#0F172A] border-[#E5E7EB] dark:border-[#334155] text-[#4B5563] dark:text-[#94A3B8]'
              }`}
            >
              {settings.handsFreeVoice ? (
                <Mic className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
              ) : (
                <MicOff className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
              )}
              <span className="hidden sm:inline text-xs font-semibold whitespace-nowrap">
                {settings.handsFreeVoice ? 'صوتي شغال' : 'صوتي متوقف'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                triggerHaptic(40, settings.vibrationEnabled);
                setIsContactsOpen(true);
              }}
              aria-label="فتح جهات الاتصال"
              className="interactive-control h-9 w-9 rounded-xl bg-[#F8F9FA] dark:bg-[#0F172A] border border-[#E5E7EB] dark:border-[#334155] text-[#111827] dark:text-[#F8FAFC] flex items-center justify-center hover:bg-white dark:hover:bg-[#334155]/40 cursor-pointer"
            >
              <Phone className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => {
                triggerHaptic(35, settings.vibrationEnabled);
                setActivePage((prev) => (prev === 'chat' ? 'camera' : 'chat'));
              }}
              aria-pressed={activePage === 'chat'}
              aria-label={activePage === 'chat' ? 'الرجوع لصفحة الكاميرا' : 'فتح الدردشة'}
              title="دردشة وصلني"
              className={`interactive-control h-9 px-2 sm:px-2.5 rounded-xl border inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                activePage === 'chat'
                  ? 'bg-[#FF5A1F] border-[#FF5A1F] text-white'
                  : 'bg-[#FFF5F0] dark:bg-[#FF5A1F]/15 border-[#FF5A1F]/40 text-[#FF5A1F] hover:bg-[#FF5A1F] hover:text-white'
              }`}
            >
              <MessageCircle className="w-4 h-4 shrink-0" strokeWidth={1.9} aria-hidden="true" />
              <span className="hidden sm:inline text-xs font-extrabold whitespace-nowrap">دردشة</span>
            </button>

            <button
              type="button"
              onClick={() => {
                triggerHaptic(35, settings.vibrationEnabled);
                setActivePage((prev) => (prev === 'extras' ? 'camera' : 'extras'));
              }}
              aria-pressed={activePage === 'extras'}
              aria-label={activePage === 'extras' ? 'الرجوع لصفحة الكاميرا' : 'فتح القائمة الإضافية'}
              title="القائمة الإضافية"
              className={`interactive-control h-9 px-2 sm:px-2.5 rounded-xl border inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                activePage === 'extras'
                  ? 'bg-[#FF5A1F] border-[#FF5A1F] text-white'
                  : 'bg-[#FFF5F0] dark:bg-[#FF5A1F]/15 border-[#FF5A1F]/40 text-[#FF5A1F] hover:bg-[#FF5A1F] hover:text-white'
              }`}
            >
              <SlidersHorizontal className="w-4 h-4 shrink-0" strokeWidth={1.9} aria-hidden="true" />
              <span className="text-xs font-extrabold whitespace-nowrap">الإضافات</span>
            </button>

            <button
              type="button"
              onClick={() => {
                triggerHaptic(40, settings.vibrationEnabled);
                setIsSettingsOpen(true);
              }}
              aria-label="فتح الإعدادات"
              title="الإعدادات"
              className="interactive-control h-9 min-w-[36px] px-2 rounded-xl bg-[#F8F9FA] dark:bg-[#0F172A] border border-[#E5E7EB] dark:border-[#334155] text-[#111827] dark:text-[#F8FAFC] flex items-center justify-center gap-1 hover:border-[#FF5A1F] cursor-pointer"
            >
              <Settings className="w-4 h-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
              <span className="hidden lg:inline text-xs font-semibold">الإعدادات</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Focused Workspace */}
      <main
        className={`relative z-10 flex-1 w-full flex flex-col min-h-0 ${
          activePage === 'camera'
            ? 'p-1.5 sm:p-2.5'
            : 'max-w-4xl mx-auto px-3 sm:px-6 lg:px-8 py-4 sm:py-6'
        }`}
      >
        {/* Page 1: Full-Viewport Camera & Spoken Caption Underneath */}
        <section
          aria-label="منطقة الكاميرا والرؤية المباشرة"
          className={`surface-card rounded-3xl overflow-hidden flex-col flex-1 min-h-0 ${
            activePage === 'camera' ? 'flex' : 'hidden'
          }`}
        >
            {/* Full-Bleed Camera Viewfinder */}
            <div
              onClick={handleViewfinderTap}
              role="region"
              aria-label="شاشة الكاميرا. انقر مرتين للتحدث"
              className="relative flex-1 min-h-[240px] w-full bg-[#F8F9FA] dark:bg-[#0F172A] overflow-hidden cursor-pointer select-none"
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
                <CameraSkeleton
                  isLoading={isLoadingModel || isReadingOCR}
                  loadingLabel={
                    isReadingOCR
                      ? 'ثواني بنجهّز قارئ الكلام...'
                      : 'ثواني بنشغّل الكاميرا ونموذج الرؤية...'
                  }
                />
              )}

              {/* Compact Floating Status Badge Inside Camera */}
              <div className="absolute top-3 left-3 z-20 pointer-events-none">
                {hasCloseObstacle ? (
                  <span
                    role="alert"
                    className="bg-[#FF5A1F] text-white text-xs font-bold px-3 py-1.5 rounded-xl shadow-sm inline-flex items-center gap-1.5"
                  >
                    <AlertTriangle className="w-3.5 h-3.5" strokeWidth={2} aria-hidden="true" />
                    <span>عائق قريب قدامك</span>
                  </span>
                ) : isLiveVision ? (
                  <span className="bg-white/90 dark:bg-[#1E293B]/90 backdrop-blur-xs border border-[#E5E7EB] dark:border-[#334155] text-[#111827] dark:text-[#F8FAFC] text-xs font-bold px-3 py-1.5 rounded-xl shadow-sm inline-flex items-center gap-1.5">
                    <Camera className="w-3.5 h-3.5 text-[#FF5A1F]" strokeWidth={2} aria-hidden="true" />
                    <span>بث مباشر</span>
                  </span>
                ) : null}
              </div>

              {(isLoadingModel || isReadingOCR) && isCameraActive && (
                <div className="absolute top-3 right-3 z-20 bg-white/95 dark:bg-[#1E293B]/95 border border-[#E5E7EB] dark:border-[#334155] rounded-2xl px-3 py-1.5 shadow-sm inline-flex items-center gap-2 text-xs font-bold text-[#111827] dark:text-[#F8FAFC]">
                  <div className="w-7 h-7 flex items-center justify-center overflow-hidden">
                    <UiverseAILoader
                      scale={0.28}
                      ariaLabel={isReadingOCR ? 'قراءة النص...' : 'تحليل المشهد...'}
                    />
                  </div>
                  <span>{isReadingOCR ? 'بقرا الكلام...' : 'بحلل اللي قدامك...'}</span>
                </div>
              )}
            </div>

            {/* Spoken Text & Compact Single-Row Action Bar Underneath Camera */}
            <div className="shrink-0 px-3 sm:px-5 py-2.5 sm:py-3 bg-white dark:bg-[#1E293B] border-t border-[#E5E7EB] dark:border-[#334155] space-y-2.5">
              {/* Spoken Caption Text Appearing Directly Under Camera */}
              <div
                onClick={() => {
                  triggerHaptic(35, settings.vibrationEnabled);
                  voiceEngine.speak(captionText, {rate: settings.speechRate});
                }}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    voiceEngine.speak(captionText, {rate: settings.speechRate});
                  }
                }}
                aria-label="إعادة سماع الرسالة الحالية"
                className="rounded-2xl bg-[#F8F9FA] dark:bg-[#0F172A] border border-[#E5E7EB] dark:border-[#334155] px-3.5 py-2.5 flex items-center justify-between gap-3 cursor-pointer hover:border-[#D1D5DB] dark:hover:border-[#475569]"
              >
                <p
                  role="status"
                  aria-live="polite"
                  className="text-sm sm:text-base font-bold text-[#111827] dark:text-[#F8FAFC] leading-snug"
                >
                  {captionText}
                </p>
                <Volume2
                  className="w-5 h-5 text-[#FF5A1F] shrink-0"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
              </div>

              {sosAlertDispatch && (
                <div className="rounded-2xl bg-[#FFF5F0] dark:bg-[#FF5A1F]/15 border border-[#FF5A1F]/40 px-3 py-2 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-xs font-extrabold text-[#FF5A1F]">
                      إرسال الموقع لأرقام الطوارئ:
                    </span>
                    {sosAlertDispatch.numbers.map((phone) => {
                      const cleanDigits = sanitizePhone(phone).replace(/\+/g, '');
                      return (
                        <a
                          key={phone}
                          href={`https://wa.me/${cleanDigits}?text=${encodeURIComponent(sosAlertDispatch.message)}`}
                          className="text-xs font-bold px-2.5 py-1 rounded-lg bg-[#FF5A1F] text-white"
                          dir="ltr"
                        >
                          واتساب {phone}
                        </a>
                      );
                    })}
                    <a
                      href={`sms:${sanitizePhone(sosAlertDispatch.numbers[0])}?body=${encodeURIComponent(sosAlertDispatch.message)}`}
                      className="text-xs font-bold px-2.5 py-1 rounded-lg bg-[#111827] text-white"
                    >
                      رسالة SMS
                    </a>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSosAlertDispatch(null)}
                    aria-label="إخفاء شريط الطوارئ"
                    className="min-h-[30px] min-w-[30px] flex items-center justify-center rounded-lg text-[#FF5A1F] cursor-pointer"
                  >
                    <X className="w-4 h-4" strokeWidth={2} aria-hidden="true" />
                  </button>
                </div>
              )}

              {/* Compact Bottom Controls Row */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <UiverseGliderTabs
                  ariaLabel="أوضاع الكاميرا والمساعدة"
                  value={activeMode}
                  onChange={handleModeSelect}
                  options={[
                    {
                      id: 'live',
                      label: 'مباشر',
                      badge: isLiveVision ? '!' : undefined,
                    },
                    {id: 'ocr', label: 'اقرأ النص'},
                    {id: 'describe', label: 'وصف'},
                  ]}
                />

                <div className="flex items-center gap-2 flex-1 sm:flex-initial justify-end">
                  <button
                    type="button"
                    onClick={handlePrimaryAction}
                    className={`interactive-control flex-1 sm:flex-initial min-h-[42px] px-4 rounded-xl font-bold text-xs sm:text-sm inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap ${
                      isLiveVision && activeMode === 'live'
                        ? 'bg-[#111827] dark:bg-[#334155] text-white hover:bg-[#1E293B]'
                        : 'bg-[#FF5A1F] text-white hover:bg-[#E04810]'
                    }`}
                  >
                    {activeMode === 'ocr' ? (
                      <FileText className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                    ) : (
                      <Camera className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                    )}
                    <span>{primaryActionLabel}</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleVoiceAssistantOnce}
                    aria-pressed={isListeningMic}
                    aria-label={isListeningMic ? 'سامعك دلوقتي' : 'اتكلم دلوقتي'}
                    className={`interactive-control min-h-[42px] min-w-[42px] px-3 rounded-xl border font-bold text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap ${
                      isListeningMic
                        ? 'bg-[#FFF5F0] dark:bg-[#FF5A1F]/15 border-[#FF5A1F] text-[#FF5A1F]'
                        : 'bg-[#F8F9FA] dark:bg-[#0F172A] border-[#E5E7EB] dark:border-[#334155] text-[#111827] dark:text-[#F8FAFC]'
                    }`}
                  >
                    <Mic className="w-4 h-4 text-[#FF5A1F]" strokeWidth={1.75} aria-hidden="true" />
                    <span className="hidden sm:inline">
                      {isListeningMic ? 'سامعك...' : 'اتكلم'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => stopAllActivity(true)}
                    aria-label="إيقاف فوري لجميع الأصوات والكاميرا"
                    className="interactive-control min-h-[42px] min-w-[42px] px-3 rounded-xl bg-white dark:bg-[#0F172A] border border-[#E5E7EB] dark:border-[#334155] text-[#111827] dark:text-[#F8FAFC] font-bold text-xs inline-flex items-center justify-center gap-1 hover:border-[#FF5A1F] hover:text-[#FF5A1F] cursor-pointer whitespace-nowrap"
                  >
                    <OctagonX className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                    <span className="hidden sm:inline">إيقاف</span>
                  </button>
                </div>
              </div>
            </div>
          </section>

        {/* Page 2: Separate Dedicated Page for Extra Menu Above Settings */}
        {activePage === 'extras' && (
          <div className="space-y-5">
            <div className="flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => {
                  triggerHaptic(30, settings.vibrationEnabled);
                  setActivePage('camera');
                }}
                className="interactive-control min-h-[42px] px-4 rounded-xl bg-white dark:bg-[#1E293B] border border-[#E5E7EB] dark:border-[#334155] text-sm font-bold text-[#111827] dark:text-[#F8FAFC] inline-flex items-center gap-2 hover:border-[#FF5A1F] cursor-pointer"
              >
                <ArrowRight className="w-4 h-4 text-[#FF5A1F]" strokeWidth={2} aria-hidden="true" />
                <span>الرجوع للكاميرا</span>
              </button>

              <span className="text-xs font-bold text-[#4B5563] dark:text-[#94A3B8]">
                القائمة الإضافية
              </span>
            </div>

            {/* Unified Extra Tools Hub (Directly Above Settings) */}
            <section
              aria-label="الأدوات الإضافية"
              className="surface-card rounded-3xl overflow-hidden"
            >
              <div className="p-5 sm:p-6 space-y-4">
                {/* Hub Header with Uiverse Conic Pattern Accent */}
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="relative w-10 h-10 rounded-2xl overflow-hidden shrink-0 flex items-center justify-center border border-[#FF5A1F]/25">
                      <UiverseConicPattern className="absolute inset-0" />
                      <SlidersHorizontal
                        className="w-4 h-4 text-white relative z-10"
                        strokeWidth={2}
                        aria-hidden="true"
                      />
                    </div>
                    <div>
                      <h2 className="text-base font-extrabold text-[#111827] dark:text-[#F8FAFC]">
                        أدوات إضافية
                      </h2>
                      <p className="text-xs text-[#4B5563] dark:text-[#94A3B8]">
                        الصوت واللهجة، الاختصارات، الأرقام، ووضع بدون نت
                      </p>
                    </div>
                  </div>
                </div>

                {/* Clean 4-Tab Switcher Inside Extra Hub */}
                <div
                  role="tablist"
                  aria-label="أقسام الأدوات الإضافية"
                  className="grid grid-cols-4 gap-1.5 p-1 rounded-2xl bg-[#F8F9FA] dark:bg-[#0F172A] border border-[#E5E7EB] dark:border-[#334155]"
                >
                  {[
                    {id: 'voice' as const, label: 'الصوت'},
                    {id: 'shortcuts' as const, label: 'الأوامر'},
                    {id: 'contacts' as const, label: 'الأرقام'},
                    {id: 'offline' as const, label: 'بدون نت'},
                  ].map((tab) => {
                    const selected = activeExtraTab === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        role="tab"
                        aria-selected={selected}
                        onClick={() => {
                          triggerHaptic(25, settings.vibrationEnabled);
                          setActiveExtraTab(tab.id);
                        }}
                        className={`interactive-control min-h-[38px] px-2 rounded-xl text-xs font-extrabold cursor-pointer transition-colors ${
                          selected
                            ? 'bg-white dark:bg-[#1E293B] text-[#FF5A1F] shadow-sm border border-[#E5E7EB] dark:border-[#334155]'
                            : 'text-[#4B5563] dark:text-[#94A3B8] hover:text-[#111827] dark:hover:text-[#F8FAFC]'
                        }`}
                      >
                        {tab.label}
                      </button>
                    );
                  })}
                </div>

                {/* Tab 1: Single Approved Fish Audio Voice & Arabic Dialects */}
                {activeExtraTab === 'voice' && (
                  <div className="space-y-4 pt-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[#4B5563] dark:text-[#94A3B8] flex items-center gap-1.5">
                        <AudioLines
                          className="w-3.5 h-3.5 text-[#FF5A1F]"
                          strokeWidth={1.75}
                          aria-hidden="true"
                        />
                        <span>الصوت المعتمد واللهجات</span>
                      </span>
                      <span className="text-xs font-bold text-[#FF5A1F]">
                        {activeDialectDef.label} · {activeVoicePersona.nameAr}
                      </span>
                    </div>

                    <div className="space-y-2">
                      <p className="text-xs font-bold text-[#4B5563] dark:text-[#94A3B8] flex items-center gap-1.5">
                        <Globe className="w-3.5 h-3.5 text-[#FF5A1F]" strokeWidth={1.75} aria-hidden="true" />
                        <span>اختار اللهجة (أو قول: خليه خليجي / شامي / مصري):</span>
                      </p>
                      <div className="grid grid-cols-5 gap-1.5">
                        {ARABIC_DIALECTS.map((d) => {
                          const active = settings.dialect === d.id;
                          return (
                            <button
                              key={d.id}
                              type="button"
                              onClick={() => handleSelectDialect(d.id)}
                              aria-pressed={active}
                              className={`interactive-control min-h-[38px] px-1.5 rounded-xl border text-xs font-bold cursor-pointer ${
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
                    </div>

                    <div className="rounded-2xl bg-[#FFF5F0] dark:bg-[#FF5A1F]/15 border border-[#FF5A1F]/30 px-3.5 py-2.5 flex items-center justify-between gap-2">
                      <div>
                        <p className="text-xs font-extrabold text-[#111827] dark:text-[#F8FAFC]">
                          {activeVoicePersona.nameAr}
                        </p>
                        <p className="text-[11px] text-[#4B5563] dark:text-[#94A3B8]">
                          تم اعتماد صوت واحد ثابت وواضح في التطبيق بالكامل.
                        </p>
                      </div>
                      <Volume2 className="w-4 h-4 text-[#FF5A1F] shrink-0" strokeWidth={1.75} aria-hidden="true" />
                    </div>
                  </div>
                )}

                {/* Tab 2: Quick Voice Command Shortcuts */}
                {activeExtraTab === 'shortcuts' && (
                  <div className="space-y-3 pt-1">
                    <div className="flex items-center justify-between gap-3">
                      <p className="text-xs text-[#4B5563] dark:text-[#94A3B8]">
                        وصلني شغال بصوتك من غير ما تدوس على حاجة، وتقدر تنفذ سريع من هنا:
                      </p>
                      <span className="text-xs font-bold text-[#FF5A1F] shrink-0">
                        {isListeningMic
                          ? 'بيسمع'
                          : settings.handsFreeVoice
                            ? 'تلقائي'
                            : 'يدوي'}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <button
                        type="button"
                        onClick={() => void handleDescribeOnce()}
                        className="interactive-control min-h-[54px] p-3 rounded-2xl bg-[#F8F9FA] dark:bg-[#0F172A] border border-[#E5E7EB] dark:border-[#334155] text-right hover:bg-white dark:hover:bg-[#334155]/40 hover:border-[#FF5A1F]/40 cursor-pointer flex items-center gap-2.5"
                      >
                        <Eye className="w-4 h-4 text-[#FF5A1F] shrink-0" strokeWidth={1.75} aria-hidden="true" />
                        <span className="text-sm font-bold text-[#111827] dark:text-[#F8FAFC]">
                          إيه اللي قدامي
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => void handleReadOCR()}
                        className="interactive-control min-h-[54px] p-3 rounded-2xl bg-[#F8F9FA] dark:bg-[#0F172A] border border-[#E5E7EB] dark:border-[#334155] text-right hover:bg-white dark:hover:bg-[#334155]/40 hover:border-[#FF5A1F]/40 cursor-pointer flex items-center gap-2.5"
                      >
                        <FileText
                          className="w-4 h-4 text-[#111827] dark:text-[#F8FAFC] shrink-0"
                          strokeWidth={1.75}
                          aria-hidden="true"
                        />
                        <span className="text-sm font-bold text-[#111827] dark:text-[#F8FAFC]">
                          اقرأ الكلام
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => void toggleTorch()}
                        className="interactive-control min-h-[54px] p-3 rounded-2xl bg-[#F8F9FA] dark:bg-[#0F172A] border border-[#E5E7EB] dark:border-[#334155] text-right hover:bg-white dark:hover:bg-[#334155]/40 hover:border-[#FF5A1F]/40 cursor-pointer flex items-center gap-2.5"
                      >
                        <Zap
                          className="w-4 h-4 text-[#111827] dark:text-[#F8FAFC] shrink-0"
                          strokeWidth={1.75}
                          aria-hidden="true"
                        />
                        <span className="text-sm font-bold text-[#111827] dark:text-[#F8FAFC]">
                          {isTorchOn ? 'اطفي الكشاف' : 'شغّل الكشاف'}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setIsContactsOpen(true)}
                        className="interactive-control min-h-[54px] p-3 rounded-2xl bg-[#F8F9FA] dark:bg-[#0F172A] border border-[#E5E7EB] dark:border-[#334155] text-right hover:bg-white dark:hover:bg-[#334155]/40 hover:border-[#FF5A1F]/40 cursor-pointer flex items-center gap-2.5"
                      >
                        <Phone
                          className="w-4 h-4 text-[#111827] dark:text-[#F8FAFC] shrink-0"
                          strokeWidth={1.75}
                          aria-hidden="true"
                        />
                        <span className="text-sm font-bold text-[#111827] dark:text-[#F8FAFC]">
                          اتصل بحد قريب
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => void handleSmartVision('money')}
                        className="interactive-control min-h-[54px] p-3 rounded-2xl bg-[#F8F9FA] dark:bg-[#0F172A] border border-[#E5E7EB] dark:border-[#334155] text-right hover:bg-white dark:hover:bg-[#334155]/40 hover:border-[#FF5A1F]/40 cursor-pointer flex items-center gap-2.5"
                      >
                        <Banknote className="w-4 h-4 text-[#FF5A1F] shrink-0" strokeWidth={1.75} aria-hidden="true" />
                        <span className="text-sm font-bold text-[#111827] dark:text-[#F8FAFC]">
                          تعرّف على الفلوس
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => void handleSmartVision('medicine')}
                        className="interactive-control min-h-[54px] p-3 rounded-2xl bg-[#F8F9FA] dark:bg-[#0F172A] border border-[#E5E7EB] dark:border-[#334155] text-right hover:bg-white dark:hover:bg-[#334155]/40 hover:border-[#FF5A1F]/40 cursor-pointer flex items-center gap-2.5"
                      >
                        <Pill className="w-4 h-4 text-[#111827] dark:text-[#F8FAFC] shrink-0" strokeWidth={1.75} aria-hidden="true" />
                        <span className="text-sm font-bold text-[#111827] dark:text-[#F8FAFC]">
                          اقرأ الدواء والصلاحية
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => void handleDetectColorAndLight()}
                        className="interactive-control min-h-[54px] p-3 rounded-2xl bg-[#F8F9FA] dark:bg-[#0F172A] border border-[#E5E7EB] dark:border-[#334155] text-right hover:bg-white dark:hover:bg-[#334155]/40 hover:border-[#FF5A1F]/40 cursor-pointer flex items-center gap-2.5"
                      >
                        <Palette className="w-4 h-4 text-[#111827] dark:text-[#F8FAFC] shrink-0" strokeWidth={1.75} aria-hidden="true" />
                        <span className="text-sm font-bold text-[#111827] dark:text-[#F8FAFC]">
                          اللون والإضاءة
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => void handleRecognizeFace(false)}
                        className="interactive-control min-h-[54px] p-3 rounded-2xl bg-[#F8F9FA] dark:bg-[#0F172A] border border-[#E5E7EB] dark:border-[#334155] text-right hover:bg-white dark:hover:bg-[#334155]/40 hover:border-[#FF5A1F]/40 cursor-pointer flex items-center gap-2.5"
                      >
                        <Users className="w-4 h-4 text-[#FF5A1F] shrink-0" strokeWidth={1.75} aria-hidden="true" />
                        <span className="text-sm font-bold text-[#111827] dark:text-[#F8FAFC]">
                          مين قدامي (الوجوه)
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setActivePage('chat')}
                        className="interactive-control min-h-[54px] p-3 rounded-2xl bg-[#FFF5F0] dark:bg-[#FF5A1F]/15 border border-[#FF5A1F]/40 text-right hover:bg-[#FF5A1F] hover:text-white cursor-pointer flex items-center gap-2.5 group"
                      >
                        <MessageCircle className="w-4 h-4 text-[#FF5A1F] group-hover:text-white shrink-0" strokeWidth={1.75} aria-hidden="true" />
                        <span className="text-sm font-bold text-[#FF5A1F] group-hover:text-white">
                          دردشة مع وصلني
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => void handleEmergencySOS()}
                        className="interactive-control min-h-[54px] p-3 rounded-2xl bg-[#FFF5F0] dark:bg-[#FF5A1F]/15 border border-[#FF5A1F]/40 text-right hover:bg-[#FF5A1F] hover:text-white cursor-pointer flex items-center gap-2.5 group"
                      >
                        <Siren className="w-4 h-4 text-[#FF5A1F] group-hover:text-white shrink-0" strokeWidth={1.75} aria-hidden="true" />
                        <span className="text-sm font-bold text-[#FF5A1F] group-hover:text-white">
                          طوارئ ({settings.sosTriggerPhrase || 'نجدة'})
                        </span>
                      </button>
                    </div>
                  </div>
                )}

                {/* Tab 3: Trusted Contacts */}
                {activeExtraTab === 'contacts' && (
                  <div className="space-y-3 pt-1">
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-xs font-bold text-[#4B5563] dark:text-[#94A3B8]">
                        جهات الاتصال السريعة
                      </span>
                      <button
                        type="button"
                        onClick={() => setIsContactsOpen(true)}
                        className="interactive-control text-xs font-bold text-[#FF5A1F] hover:text-[#E04810] inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                        <span>إدارة الأرقام</span>
                      </button>
                    </div>

                    {settings.contacts.length === 0 ? (
                      <div className="rounded-2xl bg-[#F8F9FA] dark:bg-[#0F172A] border border-[#E5E7EB] dark:border-[#334155] p-4 space-y-3">
                        <p className="text-sm text-[#4B5563] dark:text-[#94A3B8] leading-relaxed">
                          لسه محفظتش أرقام. قول:{' '}
                          <strong className="text-[#111827] dark:text-[#F8FAFC]">
                            «احفظ رقم أمي والرقم»
                          </strong>
                          ، أو ضيفهم هنا للاتصال السريع.
                        </p>
                        <button
                          type="button"
                          onClick={() => setIsContactsOpen(true)}
                          className="interactive-control min-h-[42px] px-4 rounded-xl bg-white dark:bg-[#1E293B] border border-[#E5E7EB] dark:border-[#334155] text-sm font-bold text-[#111827] dark:text-[#F8FAFC] hover:border-[#FF5A1F] cursor-pointer"
                        >
                          ضيف أول رقم
                        </button>
                      </div>
                    ) : (
                      <div className="divide-y divide-[#E5E7EB] dark:divide-[#334155]">
                        {settings.contacts.slice(0, 3).map((contact) => (
                          <div
                            key={contact.id}
                            className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-3"
                          >
                            <div className="min-w-0">
                              <p className="text-sm font-bold text-[#111827] dark:text-[#F8FAFC] truncate">
                                {contact.name}
                              </p>
                              <p
                                className="text-xs text-[#4B5563] dark:text-[#94A3B8] tabular-nums"
                                dir="ltr"
                              >
                                {contact.phone}
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => initiatePhoneCall(contact.name, contact.phone)}
                              aria-label={`اتصال بـ ${contact.name}`}
                              className="interactive-control min-h-[40px] px-3.5 rounded-xl bg-[#FF5A1F] text-white font-bold text-xs inline-flex items-center gap-1.5 hover:bg-[#E04810] cursor-pointer shrink-0"
                            >
                              <Phone className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                              <span>اتصل دلوقتي</span>
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* Tab 4: Offline Readiness & Safety Notice */}
                {activeExtraTab === 'offline' && (
                  <div className="space-y-4 pt-1">
                    <div className="space-y-1.5">
                      <p className="text-xs font-bold text-[#111827] dark:text-[#F8FAFC] flex items-center gap-2">
                        <HardDriveDownload
                          className="w-4 h-4 text-[#FF5A1F]"
                          strokeWidth={1.75}
                          aria-hidden="true"
                        />
                        <span>حالة التشغيل بدون إنترنت</span>
                      </p>
                      <p className="text-xs text-[#4B5563] dark:text-[#94A3B8]">
                        نموذج الرؤية:{' '}
                        <strong
                          className={
                            visionCached ? 'text-[#111827] dark:text-[#F8FAFC]' : 'text-[#FF5A1F]'
                          }
                        >
                          {visionCached ? 'جاهز' : 'بيتحمّل عند البدء'}
                        </strong>
                        {' · '}
                        قارئ الكلام:{' '}
                        <strong
                          className={
                            ocrCached ? 'text-[#111827] dark:text-[#F8FAFC]' : 'text-[#FF5A1F]'
                          }
                        >
                          {ocrCached ? 'جاهز' : 'بيتحمّل عند القراءة'}
                        </strong>
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2.5">
                      <button
                        type="button"
                        disabled={isCachingModels}
                        onClick={() => void handlePreloadOfflineModels()}
                        className="interactive-control min-h-[44px] px-4 rounded-xl bg-[#F8F9FA] dark:bg-[#0F172A] border border-[#E5E7EB] dark:border-[#334155] text-xs font-bold text-[#111827] dark:text-[#F8FAFC] hover:bg-white dark:hover:bg-[#334155]/40 disabled:opacity-60 cursor-pointer"
                      >
                        {isCachingModels ? 'جاري تجهيز النماذج...' : 'جهّز للشغل بدون نت'}
                      </button>
                      <PWAInstallButton vibrationEnabled={settings.vibrationEnabled} />
                    </div>

                    <div className="pt-3 border-t border-[#E5E7EB] dark:border-[#334155] flex items-start gap-2 text-xs text-[#4B5563] dark:text-[#94A3B8]">
                      <ShieldAlert
                        className="w-4 h-4 text-[#FF5A1F] shrink-0 mt-0.5"
                        strokeWidth={1.75}
                        aria-hidden="true"
                      />
                      <p className="leading-relaxed">
                        وصلني أداة مساعدة ذكية ومبيغنيش عن العصا البيضاء أو كلب الإرشاد.
                      </p>
                    </div>
                  </div>
                )}
              </div>
            </section>

            {/* Dedicated Settings Card (Placed Directly Below Extra Tools) */}
            <section
              aria-label="الإعدادات"
              className="surface-card rounded-3xl p-5 sm:p-6 flex items-center justify-between gap-4"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-2xl bg-[#F8F9FA] dark:bg-[#0F172A] border border-[#E5E7EB] dark:border-[#334155] flex items-center justify-center shrink-0">
                  <Settings
                    className="w-5 h-5 text-[#111827] dark:text-[#F8FAFC]"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                </div>
                <div className="min-w-0">
                  <h2 className="text-base font-extrabold text-[#111827] dark:text-[#F8FAFC]">
                    الإعدادات
                  </h2>
                  <p className="text-xs text-[#4B5563] dark:text-[#94A3B8] truncate">
                    كلمة وأرقام الطوارئ، صور الوجوه، سرعة الصوت، الفلاش التلقائي
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  triggerHaptic(35, settings.vibrationEnabled);
                  setIsSettingsOpen(true);
                }}
                className="interactive-control min-h-[42px] px-4 rounded-xl bg-[#FF5A1F] text-white text-xs font-bold inline-flex items-center gap-1.5 hover:bg-[#E04810] cursor-pointer shrink-0"
              >
                <span>فتح الإعدادات</span>
                <ChevronLeft className="w-4 h-4" strokeWidth={2} aria-hidden="true" />
              </button>
            </section>
          </div>
        )}

        {/* Page 3: Conversational Multimodal Chat */}
        {activePage === 'chat' && (
          <ChatView
            messages={chatMessages}
            isSending={isChatSending}
            attachCamera={chatAttachCamera}
            voiceChatActive={isVoiceChatLoop}
            isListeningMic={isListeningMic}
            speechRate={settings.speechRate}
            vibrationEnabled={settings.vibrationEnabled}
            onToggleAttachCamera={() => setChatAttachCamera((prev) => !prev)}
            onToggleVoiceChat={handleToggleVoiceChatLoop}
            onSendMessage={(text) => void handleSendChatMessage(text, {speakReply: true})}
            onVoicePrompt={handleVoiceAssistantOnce}
            onClearChat={() => {
              chatMessagesRef.current = [];
              setChatMessages([]);
            }}
            onBackToCamera={() => setActivePage('camera')}
          />
        )}
      </main>

      <ContactsModal
        isOpen={isContactsOpen}
        contacts={settings.contacts}
        dialect={settings.dialect}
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
    </PhoneViewportShell>
  );
}
