import React, {useState} from 'react';
import {Phone, MessageSquare, MessageCircle, Plus, Trash2, Users, X, UserPlus} from 'lucide-react';
import {
  sanitizePhone,
  sanitizeText,
  triggerHaptic,
  type TrustedContact,
} from '../modules/storage';
import {voiceEngine} from '../modules/voice-engine';

interface ContactsModalProps {
  isOpen: boolean;
  contacts: TrustedContact[];
  speechRate: number;
  vibrationEnabled: boolean;
  onClose: () => void;
  onSaveContacts: (contacts: TrustedContact[]) => void;
  onTriggerCall: (contact: TrustedContact) => void;
  onTriggerSMS: (contact: TrustedContact) => void;
  onTriggerWhatsApp: (contact: TrustedContact) => void;
}

interface NativeContactResult {
  name?: string[];
  tel?: string[];
}

export const ContactsModal: React.FC<ContactsModalProps> = ({
  isOpen,
  contacts,
  speechRate,
  vibrationEnabled,
  onClose,
  onSaveContacts,
  onTriggerCall,
  onTriggerSMS,
  onTriggerWhatsApp,
}) => {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [feedback, setFeedback] = useState('');

  if (!isOpen) return null;

  const supportsContactPicker =
    typeof navigator !== 'undefined' &&
    'contacts' in navigator &&
    typeof (navigator as unknown as {contacts?: {select?: unknown}}).contacts?.select === 'function';

  const handleAddContact = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = sanitizeText(name, 40);
    const cleanPhone = sanitizePhone(phone);

    if (!cleanName || cleanPhone.length < 3) {
      triggerHaptic([40, 40], vibrationEnabled);
      const errMsg = 'يرجى إدخال اسم واضح ورقم هاتف صحيح.';
      setFeedback(errMsg);
      voiceEngine.speak(errMsg, {rate: speechRate});
      return;
    }

    const nextContact: TrustedContact = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      name: cleanName,
      phone: cleanPhone,
    };

    const updated = [nextContact, ...contacts];
    onSaveContacts(updated);
    setName('');
    setPhone('');
    triggerHaptic(50, vibrationEnabled);
    const okMsg = `تم حفظ ${cleanName}. يمكنك الآن قول: اتصل بـ ${cleanName}.`;
    setFeedback(okMsg);
    voiceEngine.speak(okMsg, {rate: speechRate});
  };

  const handleImportFromPhone = async () => {
    triggerHaptic(40, vibrationEnabled);
    try {
      const contactsApi = (
        navigator as unknown as {
          contacts: {
            select: (
              props: string[],
              opts?: {multiple?: boolean},
            ) => Promise<NativeContactResult[]>;
          };
        }
      ).contacts;

      const selected = await contactsApi.select(['name', 'tel'], {multiple: true});
      if (!selected || selected.length === 0) return;

      const imported: TrustedContact[] = [];
      for (const item of selected) {
        const cName = sanitizeText(item.name?.[0] ?? '', 40);
        const cPhone = sanitizePhone(item.tel?.[0] ?? '');
        if (cName && cPhone.length >= 3) {
          imported.push({
            id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            name: cName,
            phone: cPhone,
          });
        }
      }

      if (imported.length > 0) {
        onSaveContacts([...imported, ...contacts]);
        const msg = `تم استيراد ${imported.length} من جهات الاتصال بنجاح.`;
        setFeedback(msg);
        voiceEngine.speak(msg, {rate: speechRate});
      }
    } catch {
      const msg = 'تعذر استيراد جهات الاتصال من الهاتف، يمكنك إضافتها يدوياً أدناه.';
      setFeedback(msg);
      voiceEngine.speak(msg, {rate: speechRate});
    }
  };

  const handleDelete = (id: string, contactName: string) => {
    triggerHaptic(40, vibrationEnabled);
    onSaveContacts(contacts.filter((c) => c.id !== id));
    voiceEngine.speak(`تم حذف ${contactName}.`, {rate: speechRate});
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="contacts-modal-title"
      dir="rtl"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/80 backdrop-blur-sm p-0 sm:p-5"
    >
      <div className="w-full max-w-xl max-h-[92vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-[#0B132B] border border-white/15 p-6 space-y-5 shadow-2xl">
        <div className="flex items-center justify-between gap-4 pb-3 border-b border-white/10">
          <div className="flex items-center gap-3">
            <Users className="w-6 h-6 text-[#3A86FF]" aria-hidden="true" />
            <h2 id="contacts-modal-title" className="text-2xl font-extrabold text-white">
              الاتصال الصوتي السريع
            </h2>
          </div>
          <button
            type="button"
            onClick={() => {
              triggerHaptic(40, vibrationEnabled);
              onClose();
            }}
            aria-label="إغلاق جهات الاتصال"
            className="min-h-[48px] min-w-[48px] rounded-2xl bg-[#1C2541] border border-white/10 flex items-center justify-center text-white hover:bg-[#243054] cursor-pointer"
          >
            <X className="w-6 h-6" aria-hidden="true" />
          </button>
        </div>

        <p className="text-base text-slate-300 leading-relaxed">
          أضف الأرقام المهمة (مثل: أمي، أبي، الطوارئ) لتتمكن من قول:{' '}
          <strong className="text-[#FFD166]">«اتصل بأمي»</strong> أو{' '}
          <strong className="text-[#FFD166]">«ابعت رسالة لأحمد»</strong> بالصوت مباشرة.
        </p>

        {supportsContactPicker && (
          <button
            type="button"
            onClick={() => void handleImportFromPhone()}
            className="w-full min-h-[60px] rounded-2xl bg-[#1C2541] border border-[#3A86FF]/40 text-white font-bold text-lg flex items-center justify-center gap-2 hover:bg-[#243054] cursor-pointer"
          >
            <UserPlus className="w-5 h-5 text-[#3A86FF]" aria-hidden="true" />
            <span>استيراد من جهات اتصال الهاتف</span>
          </button>
        )}

        <form
          onSubmit={handleAddContact}
          className="rounded-3xl bg-[#1C2541] border border-white/10 p-5 space-y-4"
        >
          <h3 className="text-lg font-bold text-white">إضافة جهة اتصال جديدة</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="الاسم (مثل: أمي)"
              aria-label="اسم جهة الاتصال"
              maxLength={40}
              className="min-h-[56px] px-4 rounded-2xl bg-[#0B132B] border border-white/15 text-lg text-white placeholder:text-slate-400 focus:border-[#3A86FF] focus:outline-none"
            />
            <input
              type="tel"
              inputMode="tel"
              dir="ltr"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="010xxxxxxxx"
              aria-label="رقم الهاتف"
              maxLength={18}
              className="min-h-[56px] px-4 rounded-2xl bg-[#0B132B] border border-white/15 text-lg text-white text-right placeholder:text-slate-400 focus:border-[#3A86FF] focus:outline-none"
            />
          </div>
          <button
            type="submit"
            className="w-full min-h-[60px] rounded-2xl bg-[#3A86FF] text-white font-bold text-lg flex items-center justify-center gap-2 hover:bg-[#2F75EA] cursor-pointer"
          >
            <Plus className="w-5 h-5" aria-hidden="true" />
            <span>حفظ الرقم للاتصال الصوتي</span>
          </button>
        </form>

        {feedback && (
          <p
            role="status"
            aria-live="polite"
            className="text-base font-bold text-[#FFD166] bg-[#1C2541] rounded-2xl px-4 py-3"
          >
            {feedback}
          </p>
        )}

        <div className="space-y-3">
          {contacts.length === 0 ? (
            <p className="text-center text-slate-400 py-4 text-base">
              لا توجد أرقام محفوظة بعد. أضف أول رقم بالأعلى.
            </p>
          ) : (
            contacts.map((contact) => (
              <div
                key={contact.id}
                className="rounded-2xl bg-[#1C2541] border border-white/10 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div>
                  <p className="text-xl font-extrabold text-white">{contact.name}</p>
                  <p className="text-base text-slate-300 tabular-nums" dir="ltr">
                    {contact.phone}
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => onTriggerCall(contact)}
                    aria-label={`اتصال بـ ${contact.name}`}
                    className="min-h-[52px] px-4 rounded-2xl bg-emerald-600 text-white font-bold text-base inline-flex items-center gap-1.5 hover:bg-emerald-500 cursor-pointer"
                  >
                    <Phone className="w-5 h-5" aria-hidden="true" />
                    <span>اتصال</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onTriggerSMS(contact)}
                    aria-label={`رسالة نصية إلى ${contact.name}`}
                    className="min-h-[52px] min-w-[52px] rounded-2xl bg-[#0B132B] border border-white/15 text-white flex items-center justify-center hover:bg-white/10 cursor-pointer"
                  >
                    <MessageSquare className="w-5 h-5 text-[#3A86FF]" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onTriggerWhatsApp(contact)}
                    aria-label={`واتساب إلى ${contact.name}`}
                    className="min-h-[52px] min-w-[52px] rounded-2xl bg-[#0B132B] border border-white/15 text-white flex items-center justify-center hover:bg-white/10 cursor-pointer"
                  >
                    <MessageCircle className="w-5 h-5 text-emerald-400" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(contact.id, contact.name)}
                    aria-label={`حذف ${contact.name}`}
                    className="min-h-[52px] min-w-[52px] rounded-2xl bg-[#0B132B] border border-white/10 text-slate-300 flex items-center justify-center hover:text-red-400 cursor-pointer"
                  >
                    <Trash2 className="w-5 h-5" aria-hidden="true" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
