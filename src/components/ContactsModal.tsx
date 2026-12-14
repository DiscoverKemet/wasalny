import React, {useState} from 'react';
import {MessageCircle, MessageSquare, Phone, Plus, Trash2, UserPlus, Users, X} from 'lucide-react';
import {getDialectCopy, type ArabicDialect} from '../modules/dialect-voices';
import {
  sanitizePhone,
  sanitizeText,
  triggerHaptic,
  type TrustedContact,
} from '../modules/storage';
import {voiceEngine} from '../modules/voice-engine';
import {UiverseNeumorphicInput} from './uiverse/UiverseNeumorphicInput';

interface ContactsModalProps {
  isOpen: boolean;
  contacts: TrustedContact[];
  dialect: ArabicDialect;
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
  dialect,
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

  const copy = getDialectCopy(dialect);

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
      const errMsg = 'اكتب اسم واضح ورقم تليفون صح.';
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
    const okMsg = copy.contactSaved(cleanName);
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
      const msg = 'معرفتش أستورد الأرقام من الموبايل، تقدر تضيفهم هنا.';
      setFeedback(msg);
      voiceEngine.speak(msg, {rate: speechRate});
    }
  };

  const handleDelete = (id: string, contactName: string) => {
    triggerHaptic(40, vibrationEnabled);
    onSaveContacts(contacts.filter((c) => c.id !== id));
    voiceEngine.speak(`اتمسح رقم ${contactName}.`, {rate: speechRate});
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="contacts-modal-title"
      dir="rtl"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#111827]/50 dark:bg-black/70 p-0 sm:p-4"
    >
      <div className="w-full max-w-lg max-h-[92dvh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-white dark:bg-[#1E293B] border border-[#E5E7EB] dark:border-[#334155] p-6 space-y-5 shadow-xl">
        <div className="flex items-center justify-between gap-4 pb-4 border-b border-[#E5E7EB] dark:border-[#334155]">
          <div className="flex items-center gap-2.5">
            <Users className="w-5 h-5 text-[#FF5A1F]" strokeWidth={1.75} aria-hidden="true" />
            <h2
              id="contacts-modal-title"
              className="text-xl font-extrabold text-[#111827] dark:text-[#F8FAFC]"
            >
              جهات الاتصال السريعة
            </h2>
          </div>
          <button
            type="button"
            onClick={() => {
              triggerHaptic(40, vibrationEnabled);
              onClose();
            }}
            aria-label="إغلاق جهات الاتصال"
            className="interactive-control min-h-[44px] min-w-[44px] rounded-xl bg-[#F8F9FA] dark:bg-[#0F172A] border border-[#E5E7EB] dark:border-[#334155] flex items-center justify-center text-[#111827] dark:text-[#F8FAFC] hover:bg-white dark:hover:bg-[#334155]/40 cursor-pointer"
          >
            <X className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>

        <p className="text-sm text-[#4B5563] dark:text-[#94A3B8] leading-relaxed">
          سجّل الأرقام المهمة عشان تقدر تقول{' '}
          <strong className="text-[#111827] dark:text-[#F8FAFC]">«اتصل بأمي»</strong> أو{' '}
          <strong className="text-[#111827] dark:text-[#F8FAFC]">«احفظ رقم أمي 010...»</strong> بصوتك من غير لمس.
        </p>

        {supportsContactPicker && (
          <button
            type="button"
            onClick={() => void handleImportFromPhone()}
            className="interactive-control w-full min-h-[50px] rounded-2xl bg-[#F8F9FA] dark:bg-[#0F172A] border border-[#E5E7EB] dark:border-[#334155] text-[#111827] dark:text-[#F8FAFC] font-semibold text-sm flex items-center justify-center gap-2 hover:bg-white dark:hover:bg-[#334155]/40 cursor-pointer"
          >
            <UserPlus className="w-4 h-4 text-[#FF5A1F]" strokeWidth={1.75} aria-hidden="true" />
            <span>استيراد من دفتر التليفون</span>
          </button>
        )}

        <form onSubmit={handleAddContact} className="space-y-4 pt-1">
          <h3 className="text-sm font-bold text-[#111827] dark:text-[#F8FAFC]">إضافة رقم جديد</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <UiverseNeumorphicInput
              label="الاسم"
              placeholder="مثال: أمي"
              value={name}
              onChange={setName}
              maxLength={40}
              required={false}
              ariaLabel="اسم جهة الاتصال"
            />
            <UiverseNeumorphicInput
              type="tel"
              inputMode="tel"
              dir="ltr"
              label="رقم التليفون"
              placeholder="01012345678"
              value={phone}
              onChange={setPhone}
              maxLength={18}
              required={false}
              ariaLabel="رقم الهاتف"
            />
          </div>
          <button
            type="submit"
            className="interactive-control w-full min-h-[52px] rounded-2xl bg-[#FF5A1F] text-white font-bold text-base flex items-center justify-center gap-2 hover:bg-[#E04810] cursor-pointer"
          >
            <Plus className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />
            <span>احفظ الرقم دلوقتي</span>
          </button>
        </form>

        {feedback && (
          <p
            role="status"
            aria-live="polite"
            className="text-sm font-semibold text-[#111827] dark:text-[#F8FAFC] bg-[#FFF5F0] dark:bg-[#FF5A1F]/15 border border-[#FF5A1F]/25 rounded-2xl px-4 py-3"
          >
            {feedback}
          </p>
        )}

        <div className="pt-3 border-t border-[#E5E7EB] dark:border-[#334155] divide-y divide-[#E5E7EB] dark:divide-[#334155]">
          {contacts.length === 0 ? (
            <p className="text-center text-[#6B7280] dark:text-[#94A3B8] py-5 text-sm">
              مفيش أرقام محفوظة لسه. قول: احفظ رقم أمي متبوعاً بالرقم، أو ضيفه هنا.
            </p>
          ) : (
            contacts.map((contact) => (
              <div
                key={contact.id}
                className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div>
                  <p className="text-base font-bold text-[#111827] dark:text-[#F8FAFC]">
                    {contact.name}
                  </p>
                  <p className="text-sm text-[#4B5563] dark:text-[#94A3B8] tabular-nums" dir="ltr">
                    {contact.phone}
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => onTriggerCall(contact)}
                    aria-label={`اتصال بـ ${contact.name}`}
                    className="interactive-control min-h-[44px] px-4 rounded-xl bg-[#FF5A1F] text-white font-bold text-sm inline-flex items-center gap-1.5 hover:bg-[#E04810] cursor-pointer"
                  >
                    <Phone className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                    <span>اتصل دلوقتي</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onTriggerSMS(contact)}
                    aria-label={`رسالة نصية إلى ${contact.name}`}
                    className="interactive-control min-h-[44px] min-w-[44px] rounded-xl bg-[#F8F9FA] dark:bg-[#0F172A] border border-[#E5E7EB] dark:border-[#334155] text-[#111827] dark:text-[#F8FAFC] flex items-center justify-center hover:bg-white dark:hover:bg-[#334155]/40 cursor-pointer"
                  >
                    <MessageSquare className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onTriggerWhatsApp(contact)}
                    aria-label={`واتساب إلى ${contact.name}`}
                    className="interactive-control min-h-[44px] min-w-[44px] rounded-xl bg-[#F8F9FA] dark:bg-[#0F172A] border border-[#E5E7EB] dark:border-[#334155] text-[#111827] dark:text-[#F8FAFC] flex items-center justify-center hover:bg-white dark:hover:bg-[#334155]/40 cursor-pointer"
                  >
                    <MessageCircle className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(contact.id, contact.name)}
                    aria-label={`حذف ${contact.name}`}
                    className="interactive-control min-h-[44px] min-w-[44px] rounded-xl bg-[#F8F9FA] dark:bg-[#0F172A] border border-[#E5E7EB] dark:border-[#334155] text-[#6B7280] dark:text-[#94A3B8] flex items-center justify-center hover:text-red-600 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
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
