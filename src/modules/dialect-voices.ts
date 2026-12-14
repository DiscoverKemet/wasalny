export type ArabicDialect = 'eg' | 'sa' | 'lb' | 'ma' | 'msa';

export type VoicePersonaId = 'Auto' | 'Zephyr' | 'Charon' | 'Kore' | 'Puck' | 'Fenrir';

export interface DialectDefinition {
  id: ArabicDialect;
  label: string;
  subtitle: string;
  recognitionLang: string;
  sampleLine: string;
  aliases: string[];
}

export interface VoicePersona {
  id: VoicePersonaId;
  nameAr: string;
  roleAr: string;
  sampleGreeting: (dialect: ArabicDialect) => string;
  aliases: string[];
}

export const ARABIC_DIALECTS: DialectDefinition[] = [
  {
    id: 'eg',
    label: 'مصري',
    subtitle: 'عامية مصرية طبيعية وواضحة',
    recognitionLang: 'ar-EG',
    sampleLine: 'أهلاً بيك في وصلني، أنا معاك خطوة بخطوة.',
    aliases: ['مصري', 'مصريه', 'المصري', 'المصريه', 'مصر', 'قاهري'],
  },
  {
    id: 'sa',
    label: 'خليجي',
    subtitle: 'لهجة خليجية واضحة ولطيفة',
    recognitionLang: 'ar-SA',
    sampleLine: 'حياك الله في وصلني، أنا معك خطوة بخطوة.',
    aliases: ['خليجي', 'خليجيه', 'سعودي', 'سعوديه', 'اماراتي', 'كويتي', 'قطري'],
  },
  {
    id: 'lb',
    label: 'شامي',
    subtitle: 'لهجة شامية سلسة وودودة',
    recognitionLang: 'ar-LB',
    sampleLine: 'أهلاً فيك بوصلني، أنا معك خطوة بخطوة.',
    aliases: ['شامي', 'شاميه', 'لبناني', 'سوري', 'اردني', 'فلسطيني'],
  },
  {
    id: 'ma',
    label: 'مغربي',
    subtitle: 'دارجة مغربية واضحة وسلسة',
    recognitionLang: 'ar-MA',
    sampleLine: 'مرحبا بيك فـ وصلني، أنا معاك خطوة بخطوة.',
    aliases: ['مغربي', 'مغربيه', 'دارجه', 'المغربي', 'تونسي', 'جزائري'],
  },
  {
    id: 'msa',
    label: 'فصحى',
    subtitle: 'عربية فصحى مبسطة وواضحة',
    recognitionLang: 'ar-SA',
    sampleLine: 'أهلاً بك في وصلني، أنا معك خطوة بخطوة.',
    aliases: ['فصحي', 'الفصحي', 'عربي فصيح', 'العربيه الفصحي'],
  },
];

export const VOICE_PERSONAS: VoicePersona[] = [
  {
    id: 'Auto',
    nameAr: 'صوت وصلني الرئيسي',
    roleAr: 'صوت ذكاء اصطناعي سريع وطبيعي',
    sampleGreeting: (d) =>
      d === 'sa'
        ? 'مرحبا، أنا صوت وصلني الرئيسي، جاهز أساعدك بوضوح.'
        : d === 'lb'
          ? 'مرحبا، أنا صوت وصلني الرئيسي، جاهز ساعدك بوضوح.'
          : d === 'ma'
            ? 'أهلاً، أنا صوت وصلني الرئيسي، واجد نعاونك بوضوح.'
            : d === 'msa'
              ? 'أهلاً بك، أنا صوت وصلني الرئيسي، جاهز لمساعدتك بوضوح.'
              : 'أهلاً بيك، أنا صوت وصلني الرئيسي وهساعدك في كل حاجة.',
    aliases: ['وصلني', 'الرئيسي', 'تلقائي', 'الاساسي'],
  },
  {
    id: 'Zephyr',
    nameAr: 'زيفير (دافئ وواضح)',
    roleAr: 'صوت Gemini الطبيعي',
    sampleGreeting: (d) =>
      d === 'sa'
        ? 'أهلاً بك، أنا زيفير، صوت طبيعي وواضح لمساعدتك.'
        : d === 'msa'
          ? 'أهلاً بك، أنا زيفير، صوت ذكاء اصطناعي واضح وهادئ.'
          : 'أهلاً بيك، أنا زيفير، صوتي واضح وهادي وهساعدك في كل حاجة.',
    aliases: ['زيفير', 'زهير'],
  },
  {
    id: 'Charon',
    nameAr: 'شارون (رجولي هادئ)',
    roleAr: 'صوت Gemini الرجولي',
    sampleGreeting: (d) =>
      d === 'sa'
        ? 'حياك الله، أنا شارون، جاهز أساعدك بصوت واضح.'
        : d === 'msa'
          ? 'أهلاً بك، أنا شارون، مستعد لمساعدتك بصوت واضح ومريح.'
          : 'أهلاً بيك، أنا شارون، جاهز أساعدك بصوت واضح ومريح.',
    aliases: ['شارون', 'رجولي', 'رجل'],
  },
  {
    id: 'Kore',
    nameAr: 'كوري (ناعم ومريح)',
    roleAr: 'صوت Gemini الهادئ',
    sampleGreeting: (d) =>
      d === 'sa'
        ? 'مرحبا، أنا كوري، جاهزة أساعدك بكل وضوح.'
        : d === 'msa'
          ? 'أهلاً بك، أنا كوري، جاهزة لمساعدتك بكل وضوح.'
          : 'أهلاً بيك، أنا كوري، جاهزة أساعدك بصوت ناعم وواضح.',
    aliases: ['كوري', 'ناعم'],
  },
];

export interface DialectCopy {
  onboardingTitle: string;
  onboardingSubtitle: string;
  onboardingGreeting: string;
  onboardingHeardNothing: string;
  onboardingSwitchDialectPromptName: (dialectLabel: string) => string;
  onboardingSwitchVoicePromptName: (voiceName: string) => string;
  welcomeBack: (userName: string) => string;
  welcomeFirstTime: (userName: string) => string;
  handsFreeIdleCaption: string;
  cameraPermissionError: string;
  torchOn: string;
  torchOff: string;
  torchUnsupported: string;
  stoppedAll: string;
  stoppedLive: string;
  loadingVision: string;
  visionModelError: string;
  analyzingOnce: string;
  describeError: string;
  readingOCR: string;
  ocrError: string;
  ocrNoText: string;
  ocrResultPrefix: string;
  cameraNotReady: string;
  calling: (name: string) => string;
  sendingSms: (name: string) => string;
  openingWhatsApp: (name: string) => string;
  preloadingOffline: string;
  preloadDone: string;
  preloadFail: string;
  backHome: string;
  openedSettings: string;
  openedContacts: string;
  saveContactGuide: string;
  contactSaved: (name: string) => string;
  nameChanged: (name: string) => string;
  dialectChanged: (label: string) => string;
  voiceChanged: (voiceName: string) => string;
  contactNotFound: (query: string) => string;
  askContactName: string;
  contactMissingShort: string;
  speedUp: string;
  speedDown: string;
  help: string;
  unknownCommand: (transcript: string) => string;
  listeningOnceCaption: string;
  handsFreeOn: string;
  handsFreeOff: string;
  modeLive: string;
  modeOcr: string;
  modeDescribe: string;
  dirRight: string;
  dirLeft: string;
  dirAhead: string;
  proxClose: string;
  proxMedium: string;
  proxFar: string;
  lowLightWarning: string;
  clearPath: string;
  approachingWarning: (label: string, dirPhrase: string) => string;
  closeObstaclePrefix: string;
  aheadPrefix: string;
  checkingMoney: string;
  checkingMedicine: string;
  checkingColor: string;
  sendingSos: string;
  sosNoContacts: string;
  smartVisionError: string;
  saveFaceSuccess: (name: string) => string;
  recognizingFace: string;
  noFacesSaved: string;
}

const EG_COPY: DialectCopy = {
  onboardingTitle: 'أهلاً بيك في وصلني',
  onboardingSubtitle: 'قولي لهجتك واسمك الأول بصوتك ومن غير ما تدوس على حاجة',
  onboardingGreeting:
    'أهلاً بيك في وصلني، مساعدك البصري اللي بيتكلم مصري وتقدر تختار أي لهجة تحبها زي مصري أو خليجي أو شامي أو مغربي أو فصحى. قولي لهجتك واسمك الأول دلوقتي عشان نبدأ على طول.',
  onboardingHeardNothing: 'مسمعتش اسمك بوضوح، المس أي مكان على الشاشة وقولي اسمك الأول.',
  onboardingSwitchDialectPromptName: (label) =>
    `تمام، خليت اللهجة ${label}. دلوقتي قولي اسمك الأول عشان نبدأ.`,
  onboardingSwitchVoicePromptName: (voice) =>
    `تمام، بنستخدم ${voice}. دلوقتي قولي اسمك الأول عشان نبدأ.`,
  welcomeBack: (u) =>
    `أهلاً بيك يا ${u} في وصلني. أنا سامعك دلوقتي من غير ما تلمس حاجة. قولي: شغّل المساعد، أو إيه اللي قدامي، أو اقرأ النص، أو اتصل بـ...`,
  welcomeFirstTime: (u) =>
    `أهلاً بيك يا ${u} في وصلني. خلي بالك: وصلني أداة مساعدة ذكية ومبيغنيش عن العصا البيضاء. قولي: شغّل المساعد، أو إيه اللي قدامي، أو اقرأ النص، أو اتصل بـ...`,
  handsFreeIdleCaption:
    'أنا سامعك دلوقتي من غير لمس. قول: شغّل المساعد، أو إيه اللي قدامي، أو اقرأ النص، أو اتصل بـ...',
  cameraPermissionError: 'معرفتش أشغّل الكاميرا الخلفية، ياريت تسمح بصلاحية الكاميرا من المتصفح.',
  torchOn: 'شغّلت الكشاف.',
  torchOff: 'طفيت الكشاف.',
  torchUnsupported: 'فلاش الكاميرا مش مدعوم على الجهاز أو المتصفح ده.',
  stoppedAll: 'تم الإيقاف على طول.',
  stoppedLive: 'وقفت المساعد المباشر.',
  loadingVision: 'ثواني بشغّل الكاميرا ونموذج الرؤية...',
  visionModelError:
    'معرفتش أحمّل نموذج التعرف على الحاجات. اتأكد إن في نت أول مرة بس عشان يتحفظ على جهازك.',
  analyzingOnce: 'ببص على اللي قدامك دلوقتي...',
  describeError: 'معرفتش أوصف المشهد دلوقتي، جرب تاني.',
  readingOCR: 'ثواني بقرا الكلام اللي قدام الكاميرا...',
  ocrError: 'معرفتش أشغّل قارئ الكلام. لو دي أول مرة، وصّل النت ثواني عشان اللغة تتحفظ على جهازك.',
  ocrNoText: 'ملقتش كلام واضح أقراه. حاول تثبت الكاميرا قدام الكلام.',
  ocrResultPrefix: 'الكلام المكتوب هو:',
  cameraNotReady: 'الكاميرا لسه بتفتح، جرب بعد ثانية.',
  calling: (n) => `بتصل دلوقتي بـ ${n}.`,
  sendingSms: (n) => `بفتح الرسايل عشان تبعت لـ ${n}.`,
  openingWhatsApp: (n) => `بفتح محادثة واتساب مع ${n}.`,
  preloadingOffline: 'بحمّل وبحفظ النماذج على جهازك عشان التطبيق يشتغل من غير نت خالص.',
  preloadDone: 'كله تمام واتحفظ على جهازك! تقدر تستخدم التطبيق دلوقتي في وضع الطيران.',
  preloadFail: 'معرفتش أكمل التحميل دلوقتي، اتأكد إن في نت أثناء التجهيز الأول بس.',
  backHome: 'رجعنا للشاشة الرئيسية.',
  openedSettings: 'فتحت الإعدادات. قولي رجوع لما تحب ترجع.',
  openedContacts: 'فتحت الأرقام. قولي احفظ رقم وبعدين الاسم والرقم، أو اتصل بـ...',
  saveContactGuide: 'عشان تحفظ رقم بالصوت، قول: احفظ رقم أمي 01012345678.',
  contactSaved: (n) => `تمام، حفظت رقم ${n}. تقدر تقولي دلوقتي: اتصل بـ ${n}.`,
  nameChanged: (n) => `تمام، غيرت اسمك وبقى ${n}.`,
  dialectChanged: (label) => `تمام، بقيت بتكلم ${label} دلوقتي.`,
  voiceChanged: (voice) => `تمام، غيرت الصوت وبقى صوت ${voice}.`,
  contactNotFound: (q) => `ملقتش «${q}» في أرقامك. قول: احفظ رقم ${q} وبعدين الرقم، عشان أسجله.`,
  askContactName: 'قول اسم الشخص أو الرقم اللي عايز تتصل بيه.',
  contactMissingShort: 'ملقتش الاسم ده، قول احفظ رقم وبعدين الاسم والرقم عشان أضيفه.',
  speedUp: 'سرّعت الصوت شوية.',
  speedDown: 'بطّأت الصوت شوية.',
  help: 'كل حاجة هنا بالصوت: قول شغّل المساعد، إيه اللي قدامي، اقرأ النص، ده أحمد لحفظ الوجه، مين قدامي للتعرف، كام دي للفلوس، اقرأ الدواء، اللون إيه، أو كلمة الطوارئ.',
  unknownCommand: (t) =>
    `سمعت: «${t}». قول: شغّل المساعد، إيه اللي قدامي، ده أحمد لحفظ الوجه، مين قدامي، اقرأ النص، كام دي، أو كلمة الطوارئ.`,
  listeningOnceCaption: 'أنا سامعك دلوقتي... قول: إيه اللي قدامي، ده أحمد، مين قدامي، اقرأ النص، أو كلمة الطوارئ.',
  handsFreeOn: 'الاستماع المستمر شغال دلوقتي من غير لمس.',
  handsFreeOff: 'وقفت الاستماع المستمر.',
  modeLive: 'وضع المساعد المباشر. قول شغّل المساعد أو دوس تشغيل.',
  modeOcr: 'وضع قراءة الكلام. قول اقرأ النص.',
  modeDescribe: 'وضع الوصف السريع. قول إيه اللي قدامي.',
  dirRight: 'على يمينك',
  dirLeft: 'على شمالك',
  dirAhead: 'قدامك على طول',
  proxClose: 'قريب قوي منك',
  proxMedium: 'على مسافة متوسطة',
  proxFar: 'بعيد شوية',
  lowLightWarning: 'الإضاءة ضعيفة قوي، قولي شغّل الكشاف عشان أشوف أحسن.',
  clearPath: 'الطريق قدامك فاضي ومفيش عوائق واضحة.',
  approachingWarning: (label, dir) => `حاسب! في ${label} بيقرب بسرعة ${dir}.`,
  closeObstaclePrefix: 'خلي بالك،',
  aheadPrefix: 'قدامك',
  checkingMoney: 'بفحص العملة اللي قدام الكاميرا دلوقتي...',
  checkingMedicine: 'بقرا علبة الدواء وتاريخ الصلاحية...',
  checkingColor: 'بشوف اللون وحالة الإضاءة دلوقتي...',
  sendingSos: 'بحدد موقعك الحالي وبجهز رسالة الطوارئ...',
  sosNoContacts: 'مفيش أرقام طوارئ محفوظة. ضيف أرقام الطوارئ من الإعدادات أو من جهات الاتصال.',
  smartVisionError: 'معرفتش أوصل للتحليل الدقيق دلوقتي، جرب تثبت الكاميرا أو تتأكد من الإنترنت.',
  saveFaceSuccess: (name) => `تمام، حفظت صورة ${name}. لما يقف قدام الكاميرا تاني هقولك على طول.`,
  recognizingFace: 'ببص على اللي قدام الكاميرا وبشوف مين...',
  noFacesSaved: 'لسه مفيش وجوه متسجلة. قول ده فلان لما يكون قدامك، أو ضيف صورته من الإعدادات.',
};

const SA_COPY: DialectCopy = {
  ...EG_COPY,
  onboardingTitle: 'حياك الله في وصلني',
  onboardingSubtitle: 'قل لهجتك واسمك الأول بصوتك بدون ما تضغط شيء',
  onboardingGreeting:
    'حياك الله في وصلني، مساعدك البصري. تقدر تختار أي لهجة تبيها مثل مصري أو خليجي أو شامي أو مغربي أو فصحى. قل لهجتك واسمك الأول الحين عشان نبدأ.',
  onboardingHeardNothing: 'ما سمعت اسمك بوضوح، المس الشاشة في أي مكان وقل اسمك.',
  onboardingSwitchDialectPromptName: (label) =>
    `أبشر، حوّلت اللهجة إلى ${label}. الحين قل اسمك الأول عشان نبدأ.`,
  onboardingSwitchVoicePromptName: (voice) =>
    `أبشر، نستخدم ${voice}. الحين قل اسمك الأول عشان نبدأ.`,
  welcomeBack: (u) =>
    `حياك الله يا ${u} في وصلني. أنا أسمعك الحين بدون لمس. قل: شغّل المساعد، أو وش قدامي، أو اقرأ النص، أو اتصل بـ...`,
  welcomeFirstTime: (u) =>
    `حياك الله يا ${u} في وصلني. تنبيه مهم: وصلني أداة مساعدة ذكية ولا يغني عن العصا البيضاء. قل: شغّل المساعد، أو وش قدامي، أو اقرأ النص.`,
  handsFreeIdleCaption: 'أسمعك الحين بدون لمس. قل: شغّل المساعد، أو وش قدامي، أو اقرأ النص، أو اتصل بـ...',
  calling: (n) => `جاري الاتصال على ${n}.`,
  dialectChanged: (label) => `أبشر، حولت اللهجة إلى ${label} الحين.`,
  voiceChanged: (voice) => `أبشر، غيرت الصوت إلى ${voice}.`,
  dirRight: 'على يمينك',
  dirLeft: 'على يسارك',
  dirAhead: 'قدامك مباشرة',
  proxClose: 'قريب مرة منك',
  proxMedium: 'على مسافة متوسطة',
  proxFar: 'بعيد شوي',
  lowLightWarning: 'الإضاءة ضعيفة مرة، قل شغّل الكشاف عشان تتحسن الرؤية.',
  clearPath: 'الطريق قدامك فاضي وما فيه عوائق واضحة.',
  approachingWarning: (label, dir) => `انتبه! ${label} يقرب بسرعة ${dir}.`,
  closeObstaclePrefix: 'انتبه،',
  aheadPrefix: 'قدامك',
};

const LB_COPY: DialectCopy = {
  ...EG_COPY,
  onboardingTitle: 'أهلاً فيك بوصلني',
  onboardingSubtitle: 'احكي لهجتك واسمك الأول بصوتك بدون ما تكبس شي',
  onboardingGreeting:
    'أهلاً فيك بوصلني، مساعدك البصري. فيك تختار أي لهجة بدك ياها متل مصري أو خليجي أو شامي أو مغربي أو فصحى. قلي لهجتك واسمك الأول هلق لنبلّش سوا.',
  onboardingHeardNothing: 'ما سمعت اسمك منيح، المس الشاشة بأي محل وقلي اسمك.',
  onboardingSwitchDialectPromptName: (label) =>
    `تمام، صارت اللهجة ${label}. هلق قلي اسمك الأول لنبلّش.`,
  onboardingSwitchVoicePromptName: (voice) =>
    `تمام، منستخدم ${voice}. هلق قلي اسمك الأول لنبلّش.`,
  welcomeBack: (u) =>
    `أهلاً فيك يا ${u} بوصلني. أنا عم إسمعك هلق بدون لمس. قلي: شغّل المساعد، أو شو في قدامي، أو اقرا النص، أو اتصل بـ...`,
  welcomeFirstTime: (u) =>
    `أهلاً فيك يا ${u} بوصلني. تنبيه مهم: وصلني أداة مساعدة ذكية وما بتغني عن العصا البيضا. قلي: شغّل المساعد، أو شو في قدامي.`,
  handsFreeIdleCaption: 'عم إسمعك هلق بدون لمس. قل: شغّل المساعد، أو شو في قدامي، أو اقرا النص.',
  calling: (n) => `عم اتصل هلق بـ ${n}.`,
  dialectChanged: (label) => `تمام، صرت عم إحكي ${label} هلق.`,
  voiceChanged: (voice) => `تمام، الصوت هو ${voice}.`,
  dirRight: 'على يمينك',
  dirLeft: 'على شمالك',
  dirAhead: 'قدامك دغري',
  proxClose: 'قريب كتير منك',
  proxMedium: 'على مسافة متوسطة',
  proxFar: 'بعيد شوي',
  lowLightWarning: 'الضو خفيف كتير، قلي شغّل الكشاف لنشوف أحسن.',
  clearPath: 'الطريق قدامك فاضي وما في شي واضح.',
  approachingWarning: (label, dir) => `انتبه! في ${label} عم يقرب بسرعة ${dir}.`,
  closeObstaclePrefix: 'انتبه،',
  aheadPrefix: 'قدامك',
  saveFaceSuccess: (name) => `تمام، حفظت صورة ${name}. لما يوقف قدام الكاميرا رح خبرك فوراً.`,
  recognizingFace: 'عم شوف مين قدام الكاميرا هلق...',
  noFacesSaved: 'لسا ما في وجوه محفوظة. قل هيدا فلان لما يكون قدامك أو ضيف صورته من الإعدادات.',
};

const MA_COPY: DialectCopy = {
  ...EG_COPY,
  onboardingTitle: 'مرحبا بيك فـ وصلني',
  onboardingSubtitle: 'قول اللهجة وسميتك الأولى بصوتك بلا ما تبرك على والو',
  onboardingGreeting:
    'مرحبا بيك فـ وصلني، المساعد ديالك. تقدر تختار أي لهجة بغيتي بحال مصري أو خليجي أو شامي أو مغربي أو فصحى. قول ليا اللهجة ديالك وسميتك الأولى دابا باش نبداو.',
  onboardingHeardNothing: 'ما سمعتش سميتك مزيان، قيس الشاشة فأي بلاصة وقول سميتك.',
  onboardingSwitchDialectPromptName: (label) =>
    `واخا، بدلت اللهجة لـ ${label}. دابا قول ليا سميتك الأولى باش نبداو.`,
  onboardingSwitchVoicePromptName: (voice) =>
    `واخا، كنستعملو ${voice}. دابا قول ليا سميتك الأولى باش نبداو.`,
  welcomeBack: (u) =>
    `مرحبا بيك يا ${u} فـ وصلني. أنا كنسمعك دابا بلا لمس. قول: شغّل المساعد، ولا شنو قدامي، ولا قرا النص، ولا عيط لـ...`,
  welcomeFirstTime: (u) =>
    `مرحبا بيك يا ${u} فـ وصلني. تنبيه مهم: وصلني غير وسيلة مساعدة وما كيعوضش العصا البيضاء. قول: شغّل المساعد، ولا شنو قدامي.`,
  handsFreeIdleCaption: 'كنسمعك دابا بلا لمس. قول: شغّل المساعد، ولا شنو قدامي، ولا قرا النص.',
  calling: (n) => `كنعيط دابا لـ ${n}.`,
  dialectChanged: (label) => `واخا، وليت كنهضر بـ ${label} دابا.`,
  voiceChanged: (voice) => `واخا، الصوت هو ${voice}.`,
  dirRight: 'على ليمن ديالك',
  dirLeft: 'على ليسر ديالك',
  dirAhead: 'قدامك نيشان',
  proxClose: 'قريب بزاف منك',
  proxMedium: 'على مسافة متوسطة',
  proxFar: 'بعيد شوية',
  lowLightWarning: 'الضو قليل بزاف، قول ليا شغّل الكشاف باش نشوف مزيان.',
  clearPath: 'الطريق قدامك خاوي وما كاين والو.',
  approachingWarning: (label, dir) => `رد البال! كاين ${label} كيقرب بالزربة ${dir}.`,
  closeObstaclePrefix: 'رد البال،',
  aheadPrefix: 'قدامك',
};

const MSA_COPY: DialectCopy = {
  ...EG_COPY,
  onboardingTitle: 'أهلاً بك في وصلني',
  onboardingSubtitle: 'اذكر لهجتك واسمك الأول بصوتك دون الحاجة لأي ضغط',
  onboardingGreeting:
    'أهلاً بك في تطبيق وصلني، مساعدك البصري والصوتي. يمكنك اختيار اللهجة التي تفضلها سواء مصري أو خليجي أو شامي أو مغربي أو فصحى. قل لهجتك واسمك الأول الآن وسنبدأ مباشرة.',
  onboardingHeardNothing: 'لم أسمع الاسم بوضوح، المس الشاشة في أي مكان وقل اسمك.',
  onboardingSwitchDialectPromptName: (label) =>
    `تم ضبط اللهجة إلى ${label}. قل اسمك الأول الآن لنبدأ.`,
  onboardingSwitchVoicePromptName: (voice) =>
    `تم اعتماد ${voice}. قل اسمك الأول الآن لنبدأ.`,
  welcomeBack: (u) =>
    `أهلاً بك يا ${u} في وصلني. أستمع إليك الآن دون لمس. قل: شغّل المساعد، أو إيه اللي قدامي، أو اقرأ النص، أو اتصل بـ...`,
  welcomeFirstTime: (u) =>
    `أهلاً بك يا ${u} في وصلني. تنبيه مهم: وصلني أداة مساعدة ذكية ولا تغني عن العصا البيضاء. قل: شغّل المساعد، أو إيه اللي قدامي، أو اقرأ النص.`,
  handsFreeIdleCaption: 'أستمع إليك الآن دون لمس. قل: شغّل المساعد، أو إيه اللي قدامي، أو اقرأ النص، أو اتصل بـ...',
  cameraPermissionError: 'تعذر تشغيل الكاميرا الخلفية. يرجى السماح بصلاحية الكاميرا من المتصفح.',
  torchOn: 'تم تشغيل الكشاف.',
  torchOff: 'تم إطفاء الكشاف.',
  torchUnsupported: 'فلاش الكاميرا غير مدعوم على هذا الجهاز أو المتصفح.',
  stoppedAll: 'تم الإيقاف الفوري.',
  stoppedLive: 'تم إيقاف المساعد المباشر.',
  loadingVision: 'جاري تشغيل الكاميرا ونموذج الرؤية الدقيقة...',
  visionModelError:
    'تعذر تحميل نموذج التعرف على الأشياء. تأكد من الاتصال بالإنترنت في أول استخدام لحفظه محلياً.',
  analyzingOnce: 'جاري فحص المشهد أمامك...',
  describeError: 'تعذر تحليل المشهد حالياً.',
  readingOCR: 'جاري قراءة النص أمام الكاميرا...',
  ocrError:
    'تعذر تشغيل قارئ النصوص. إذا كانت هذه أول مرة، يرجى الاتصال بالإنترنت لحظة لحفظ اللغة العربية محلياً.',
  ocrNoText: 'لم أتمكن من قراءة نص واضح. حاول تثبيت الكاميرا وتوجيهها نحو النص.',
  ocrResultPrefix: 'النص المكتوب هو:',
  cameraNotReady: 'الكاميرا غير جاهزة بعد، حاول بعد لحظة.',
  calling: (n) => `جاري فتح الاتصال بـ ${n}.`,
  sendingSms: (n) => `جاري فتح الرسائل النصية إلى ${n}.`,
  openingWhatsApp: (n) => `جاري فتح محادثة واتساب مع ${n}.`,
  preloadingOffline: 'جاري تحميل وحفظ نماذج الذكاء الاصطناعي على جهازك للعمل بدون إنترنت.',
  preloadDone: 'تم حفظ جميع النماذج بنجاح! التطبيق جاهز الآن في وضع الطيران.',
  preloadFail: 'تعذر إكمال التحميل الآن، تأكد من وجود إنترنت أثناء التجهيز الأول فقط.',
  backHome: 'تم الرجوع للشاشة الرئيسية.',
  openedSettings: 'تم فتح الإعدادات. قل رجوع للعودة.',
  openedContacts: 'تم فتح جهات الاتصال. قل احفظ رقم ثم الاسم والرقم، أو قل اتصل بـ...',
  saveContactGuide: 'لحفظ رقم بالصوت، قل: احفظ رقم أمي 01012345678.',
  contactSaved: (n) => `تم حفظ رقم ${n} بنجاح. يمكنك الآن قول: اتصل بـ ${n}.`,
  nameChanged: (n) => `تم تغيير اسمك إلى ${n}.`,
  dialectChanged: (label) => `تم تغيير اللهجة إلى ${label}.`,
  voiceChanged: (voice) => `تم اعتماد ${voice}.`,
  contactNotFound: (q) =>
    `لم أجد «${q}» في أرقامك. قل: احفظ رقم ${q} متبوعاً بالرقم، لحفظه صوتياً.`,
  askContactName: 'قل اسم الشخص أو الرقم الذي تريد الاتصال به.',
  contactMissingShort: 'لم أجد هذا الاسم، قل احفظ رقم ثم الاسم والرقم لإضافته صوتياً.',
  speedUp: 'تم تسريع الصوت.',
  speedDown: 'تم تبطيء الصوت.',
  help: 'كل شيء يعمل بالصوت: قل شغّل المساعد، إيه اللي قدامي، ده أحمد لحفظ الوجه، مين قدامي للتعرف، اقرأ النص، غيّر اللهجة، اتصل بأمي، أو كلمة الطوارئ.',
  unknownCommand: (t) =>
    `سمعت: «${t}». قل: شغّل المساعد، إيه اللي قدامي، ده أحمد، مين قدامي، اقرأ النص، أو كلمة الطوارئ.`,
  listeningOnceCaption: 'أستمع إليك الآن... قل: إيه اللي قدامي، ده أحمد، مين قدامي، اقرأ النص، أو كلمة الطوارئ.',
  handsFreeOn: 'الاستماع الصوتي المستمر نشط الآن.',
  handsFreeOff: 'تم إيقاف الاستماع المستمر.',
  modeLive: 'وضع المساعد المباشر. قل شغّل المساعد أو اضغط تشغيل.',
  modeOcr: 'وضع قراءة النصوص. قل اقرأ النص.',
  modeDescribe: 'وضع الوصف السريع. قل إيه اللي قدامي.',
  dirRight: 'على يمينك',
  dirLeft: 'على يسارك',
  dirAhead: 'أمامك مباشرة',
  proxClose: 'قريب جداً منك',
  proxMedium: 'على مسافة متوسطة',
  proxFar: 'بعيد نسبياً',
  lowLightWarning: 'الإضاءة خافتة جداً، يمكنك قول شغّل الكشاف لتحسين الرؤية.',
  clearPath: 'المسار أمامك يبدو خالياً من العوائق الواضحة.',
  approachingWarning: (label, dir) => `احترس! ${label} يقترب بسرعة ${dir}.`,
  closeObstaclePrefix: 'انتبه،',
  aheadPrefix: 'أمامك',
  checkingMoney: 'جاري فحص العملة النقدية أمام الكاميرا...',
  checkingMedicine: 'جاري قراءة علبة الدواء وتاريخ الصلاحية...',
  checkingColor: 'جاري فحص اللون وحالة الإضاءة...',
  sendingSos: 'جاري تحديد موقعك الحالي لإرسال رسالة الطوارئ...',
  sosNoContacts: 'لا توجد أرقام طوارئ محفوظة. أضف أرقام الطوارئ من الإعدادات أو جهات الاتصال.',
  smartVisionError: 'تعذر إتمام الفحص الدقيق الآن، يرجى تثبيت الكاميرا أو التحقق من الاتصال.',
  saveFaceSuccess: (name) => `تم حفظ صورة ${name} بنجاح. سأخبرك فوراً عند رؤيته أمام الكاميرا.`,
  recognizingFace: 'جاري التعرف على الشخص أمام الكاميرا...',
  noFacesSaved: 'لا توجد وجوه محفوظة بعد. قل هذا فلان أمام الكاميرا أو أضف صورته من الإعدادات.',
};

export function getDialectCopy(dialect: ArabicDialect): DialectCopy {
  switch (dialect) {
    case 'sa':
      return SA_COPY;
    case 'lb':
      return LB_COPY;
    case 'ma':
      return MA_COPY;
    case 'msa':
      return MSA_COPY;
    case 'eg':
    default:
      return EG_COPY;
  }
}

export function getDialectDefinition(dialect: ArabicDialect): DialectDefinition {
  return ARABIC_DIALECTS.find((d) => d.id === dialect) ?? ARABIC_DIALECTS[0];
}

export function getVoicePersona(voiceId: VoicePersonaId): VoicePersona {
  return VOICE_PERSONAS.find((v) => v.id === voiceId) ?? VOICE_PERSONAS[0];
}
