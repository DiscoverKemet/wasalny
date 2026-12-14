import React, {useEffect, useRef, useState} from 'react';
import {
  ArrowRight,
  Camera,
  CameraOff,
  MessageCircle,
  Mic,
  Send,
  Trash2,
  Volume2,
} from 'lucide-react';
import {triggerHaptic} from '../modules/storage';
import {voiceEngine} from '../modules/voice-engine';
import {UiverseAILoader} from './uiverse/UiverseAILoader';
import {UiverseNeumorphicInput} from './uiverse/UiverseNeumorphicInput';

export interface ChatUiMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  usedCamera?: boolean;
}

interface ChatViewProps {
  messages: ChatUiMessage[];
  isSending: boolean;
  attachCamera: boolean;
  voiceChatActive: boolean;
  isListeningMic: boolean;
  speechRate: number;
  vibrationEnabled: boolean;
  onToggleAttachCamera: () => void;
  onToggleVoiceChat: () => void;
  onSendMessage: (text: string) => void;
  onVoicePrompt: () => void;
  onClearChat: () => void;
  onBackToCamera: () => void;
}

const STARTER_PROMPTS = [
  'اللي قدامي ده صورة ولا حاجة حقيقية؟',
  'اقرأ وترجم كل اللي مكتوب قدامي',
  'اشرحلي أي موضوع أو ساعدني في فكرة',
  'بص بالكاميرا وقولي إيه اللي حواليا',
];

export const ChatView: React.FC<ChatViewProps> = ({
  messages,
  isSending,
  attachCamera,
  voiceChatActive,
  isListeningMic,
  speechRate,
  vibrationEnabled,
  onToggleAttachCamera,
  onToggleVoiceChat,
  onSendMessage,
  onVoicePrompt,
  onClearChat,
  onBackToCamera,
}) => {
  const [inputText, setInputText] = useState('');
  const listEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    listEndRef.current?.scrollIntoView({behavior: 'smooth'});
  }, [messages, isSending]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = inputText.trim();
    if (!trimmed || isSending) return;
    triggerHaptic(35, vibrationEnabled);
    setInputText('');
    onSendMessage(trimmed);
  };

  return (
    <div className="space-y-4 flex flex-col flex-1 min-h-0">
      {/* Top Action Row */}
      <div className="flex flex-wrap items-center justify-between gap-2 shrink-0">
        <button
          type="button"
          onClick={() => {
            triggerHaptic(30, vibrationEnabled);
            onBackToCamera();
          }}
          className="interactive-control min-h-[44px] px-4 rounded-xl bg-white dark:bg-[#1E293B] border border-[#E5E7EB] dark:border-[#334155] text-sm font-bold text-[#111827] dark:text-[#F8FAFC] inline-flex items-center gap-2 hover:border-[#FF5A1F] cursor-pointer"
        >
          <ArrowRight className="w-4 h-4 text-[#FF5A1F]" strokeWidth={2} aria-hidden="true" />
          <span>الرجوع للكاميرا</span>
        </button>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              triggerHaptic(35, vibrationEnabled);
              onToggleVoiceChat();
            }}
            aria-pressed={voiceChatActive}
            className={`interactive-control min-h-[44px] px-3.5 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ${
              voiceChatActive
                ? 'bg-[#FF5A1F] border-[#FF5A1F] text-white'
                : 'bg-white dark:bg-[#1E293B] border-[#E5E7EB] dark:border-[#334155] text-[#111827] dark:text-[#F8FAFC] hover:border-[#FF5A1F]'
            }`}
          >
            <Mic className="w-4 h-4 shrink-0" strokeWidth={1.9} aria-hidden="true" />
            <span className="whitespace-nowrap">
              {voiceChatActive ? 'إيقاف المحادثة الصوتية' : 'محادثة صوتية حرة'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              triggerHaptic(30, vibrationEnabled);
              onToggleAttachCamera();
            }}
            aria-pressed={attachCamera}
            className={`interactive-control min-h-[44px] px-3.5 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ${
              attachCamera
                ? 'bg-[#FFF5F0] dark:bg-[#FF5A1F]/15 border-[#FF5A1F] text-[#FF5A1F]'
                : 'bg-white dark:bg-[#1E293B] border-[#E5E7EB] dark:border-[#334155] text-[#4B5563] dark:text-[#94A3B8]'
            }`}
          >
            {attachCamera ? (
              <Camera className="w-4 h-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
            ) : (
              <CameraOff className="w-4 h-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
            )}
            <span className="whitespace-nowrap">
              {attachCamera ? 'بيشوف بالكاميرا' : 'دردشة بدون كاميرا'}
            </span>
          </button>

          {messages.length > 0 && (
            <button
              type="button"
              onClick={() => {
                triggerHaptic(35, vibrationEnabled);
                onClearChat();
              }}
              aria-label="مسح المحادثة"
              className="interactive-control min-h-[44px] min-w-[44px] px-3 rounded-xl bg-white dark:bg-[#1E293B] border border-[#E5E7EB] dark:border-[#334155] text-[#4B5563] dark:text-[#94A3B8] hover:text-[#FF5A1F] hover:border-[#FF5A1F] inline-flex items-center justify-center gap-1.5 text-xs font-bold cursor-pointer"
            >
              <Trash2 className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
              <span className="hidden sm:inline">مسح</span>
            </button>
          )}
        </div>
      </div>

      {/* Main Conversation Card */}
      <section
        aria-label="محادثة وصلني الذكية"
        className="surface-card waslni-chat-card rounded-3xl flex flex-col flex-1 min-h-[320px] overflow-hidden"
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-[#E5E7EB] dark:border-[#334155] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-[#FFF5F0] dark:bg-[#FF5A1F]/15 border border-[#FF5A1F]/30 flex items-center justify-center shrink-0">
              <MessageCircle className="w-5 h-5 text-[#FF5A1F]" strokeWidth={1.8} aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-extrabold text-[#111827] dark:text-[#F8FAFC]">
                دردش واسأل وصلني
              </h2>
              <p className="text-xs text-[#4B5563] dark:text-[#94A3B8] truncate">
                بيفهم كل الأسئلة، وبيفرق بين الصورة والحقيقة قدام الكاميرا
              </p>
            </div>
          </div>
        </div>

        {/* Messages Scroll Area */}
        <div className="flex-1 overflow-y-auto px-4 sm:px-5 py-4 space-y-3">
          {messages.length === 0 ? (
            <div className="space-y-4 py-2">
              <p className="text-sm font-semibold text-[#4B5563] dark:text-[#94A3B8] leading-relaxed">
                اسألني أي حاجة بصوتك أو بالكتابة — سواء عن اللي قدام الكاميرا (ولو صورة على شاشة أو
                ورق أو حاجة حقيقية) أو أي سؤال عام.
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {STARTER_PROMPTS.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    disabled={isSending}
                    onClick={() => {
                      triggerHaptic(35, vibrationEnabled);
                      onSendMessage(prompt);
                    }}
                    className="interactive-control min-h-[48px] px-4 py-2.5 rounded-2xl bg-[#F8F9FA] dark:bg-[#0F172A] border border-[#E5E7EB] dark:border-[#334155] text-right text-xs sm:text-sm font-bold text-[#111827] dark:text-[#F8FAFC] hover:border-[#FF5A1F] cursor-pointer disabled:opacity-50"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((msg) => {
              const isUser = msg.role === 'user';
              return (
                <div
                  key={msg.id}
                  className={`flex ${isUser ? 'justify-start' : 'justify-end'}`}
                >
                  <div
                    className={`max-w-[88%] sm:max-w-[78%] rounded-2xl px-4 py-3 space-y-1.5 ${
                      isUser
                        ? 'bg-[#FF5A1F] text-white'
                        : 'bg-[#F8F9FA] dark:bg-[#0F172A] border border-[#E5E7EB] dark:border-[#334155] text-[#111827] dark:text-[#F8FAFC]'
                    }`}
                  >
                    <p className="text-sm sm:text-base font-semibold leading-relaxed whitespace-pre-wrap">
                      {msg.text}
                    </p>
                    {!isUser && (
                      <div className="flex items-center justify-between gap-3 pt-1">
                        <span className="text-[11px] font-medium text-[#4B5563] dark:text-[#94A3B8]">
                          {msg.usedCamera ? 'شاف الكاميرا · وصلني' : 'وصلني'}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            triggerHaptic(25, vibrationEnabled);
                            voiceEngine.speak(msg.text, {rate: speechRate});
                          }}
                          aria-label="سماع الرد مرة تانية"
                          className="interactive-control min-h-[36px] min-w-[36px] px-2 rounded-lg text-[#FF5A1F] hover:bg-white dark:hover:bg-[#1E293B] inline-flex items-center gap-1 text-xs font-bold cursor-pointer"
                        >
                          <Volume2 className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                          <span>اسمع</span>
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })
          )}

          {isSending && (
            <div className="flex justify-end">
              <div className="rounded-2xl bg-[#F8F9FA] dark:bg-[#0F172A] border border-[#E5E7EB] dark:border-[#334155] px-4 py-2.5 inline-flex items-center gap-2.5 text-xs font-bold text-[#111827] dark:text-[#F8FAFC]">
                <div className="w-7 h-7 flex items-center justify-center overflow-hidden">
                  <UiverseAILoader scale={0.28} ariaLabel="جاري التفكير والرد" />
                </div>
                <span>بيفكر وبيرد عليك...</span>
              </div>
            </div>
          )}

          <div ref={listEndRef} />
        </div>

        {/* Bottom Composer */}
        <form
          onSubmit={handleSubmit}
          className="px-4 sm:px-5 py-3.5 bg-white dark:bg-[#1E293B] border-t border-[#E5E7EB] dark:border-[#334155] flex flex-col sm:flex-row items-stretch sm:items-center gap-3 shrink-0"
        >
          <UiverseNeumorphicInput
            value={inputText}
            onChange={setInputText}
            maxLength={500}
            placeholder="اكتب أي سؤال أو دردش مع وصلني..."
            ariaLabel="رسالة الدردشة"
            className="flex-1 text-sm font-bold"
          />

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                triggerHaptic(35, vibrationEnabled);
                onVoicePrompt();
              }}
              aria-pressed={isListeningMic}
              aria-label="سؤال بالصوت"
              className={`interactive-control h-[54px] min-w-[54px] px-4 rounded-2xl border font-bold text-sm inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                isListeningMic
                  ? 'bg-[#FFF5F0] dark:bg-[#FF5A1F]/15 border-[#FF5A1F] text-[#FF5A1F]'
                  : 'bg-[#F8F9FA] dark:bg-[#0F172A] border-[#E5E7EB] dark:border-[#334155] text-[#111827] dark:text-[#F8FAFC]'
              }`}
            >
              <Mic className="w-5 h-5 text-[#FF5A1F]" strokeWidth={1.75} aria-hidden="true" />
              <span>{isListeningMic ? 'سامعك' : 'اتكلم'}</span>
            </button>

            <button
              type="submit"
              disabled={!inputText.trim() || isSending}
              className="interactive-control flex-1 sm:flex-initial h-[54px] min-w-[110px] px-5 rounded-2xl bg-[#FF5A1F] text-white font-bold text-sm inline-flex items-center justify-center gap-2 hover:bg-[#E04810] disabled:opacity-50 cursor-pointer"
            >
              <Send className="w-4 h-4" strokeWidth={2} aria-hidden="true" />
              <span>إرسال</span>
            </button>
          </div>
        </form>
      </section>
    </div>
  );
};
