import { useEffect, useState } from 'react';
import { Check, Copy, Headphones, Mail, Send, X } from 'lucide-react';
import type { AuthUser, UserRole } from '../types/dental.ts';

interface ContactAdminModalProps {
  isOpen: boolean;
  currentUser: AuthUser | null;
  adminEmail: string;
  onClose: () => void;
}

const CONTACT_TOPICS = [
  'استفسار عام',
  'دعم فني ومساعدة',
  'تفعيل أو تعديل بيانات الحساب',
  'اقتراح ميزة أو تطوير',
  'شكوى أو بلاغ',
] as const;

const ROLE_LABELS: Record<UserRole, string> = {
  doctor: 'طبيب',
  supplier: 'شركة خامات',
  lab: 'معمل فني',
  maintenance: 'شركة صيانة',
  company: 'شركة صيانة / معمل',
  admin: 'أدمن المنصة',
};

export function ContactAdminModal({
  isOpen,
  currentUser,
  adminEmail,
  onClose,
}: ContactAdminModalProps) {
  const [topic, setTopic] = useState<string>(CONTACT_TOPICS[0]);
  const [message, setMessage] = useState('');
  const [copiedEmail, setCopiedEmail] = useState(false);
  const [copiedMessage, setCopiedMessage] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setTopic(CONTACT_TOPICS[0]);
    setMessage('');
    setCopiedEmail(false);
    setCopiedMessage(false);
  }, [isOpen]);

  if (!isOpen) return null;

  const senderLines = [
    currentUser ? `الاسم: ${currentUser.fullName}` : '',
    currentUser ? `الجهة: ${currentUser.entityName}` : '',
    currentUser ? `نوع الحساب: ${ROLE_LABELS[currentUser.role]}` : '',
    currentUser?.phone ? `الهاتف: ${currentUser.phone}` : '',
    currentUser?.email ? `البريد: ${currentUser.email}` : '',
  ].filter(Boolean);

  const fullBody = [
    `الموضوع: ${topic}`,
    message.trim() ? `\nتفاصيل الرسالة:\n${message.trim()}` : '',
    senderLines.length > 0 ? `\n---\nبيانات المرسل:\n${senderLines.join('\n')}` : '',
  ]
    .filter(Boolean)
    .join('\n');

  const mailtoSubject = encodeURIComponent(`[منصة احجز] ${topic}`);
  const mailtoBody = encodeURIComponent(fullBody);
  const mailtoHref = `mailto:${adminEmail}?subject=${mailtoSubject}&body=${mailtoBody}`;

  async function handleCopyEmail() {
    try {
      await navigator.clipboard.writeText(adminEmail);
      setCopiedEmail(true);
      setTimeout(() => setCopiedEmail(false), 2000);
    } catch {
      setCopiedEmail(false);
    }
  }

  async function handleCopyFullMessage() {
    try {
      await navigator.clipboard.writeText(fullBody);
      setCopiedMessage(true);
      setTimeout(() => setCopiedMessage(false), 2000);
    } catch {
      setCopiedMessage(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="contact-admin-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-700">
              <Headphones className="h-5 w-5" />
            </div>
            <div>
              <h2 id="contact-admin-title" className="text-base font-bold text-slate-900">
                تواصل مع إدارة الموقع
              </h2>
              <p className="text-xs text-slate-500">
                فريق إدارة منصة «احجز» للدعم الفني وطلبات الأطباء والشركات
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900"
            aria-label="إغلاق"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-4 p-6">
          <div className="rounded-xl border border-blue-200/80 bg-blue-50/50 p-3.5">
            <p className="mb-1.5 text-xs font-semibold text-blue-950">
              البريد الرسمي لإدارة المنصة
            </p>
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <Mail className="pointer-events-none absolute right-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-blue-700" />
                <input
                  type="text"
                  readOnly
                  dir="ltr"
                  value={adminEmail}
                  className="w-full rounded-lg border border-blue-200 bg-white py-2 pr-9 pl-3 text-left font-mono text-xs text-slate-900 outline-none"
                />
              </div>
              <button
                type="button"
                onClick={handleCopyEmail}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
              >
                {copiedEmail ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-sky-600" />
                    <span>تم النسخ</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    <span>نسخ البريد</span>
                  </>
                )}
              </button>
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">
              موضوع التواصل
            </label>
            <select
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-900 outline-none focus:border-blue-600"
            >
              {CONTACT_TOPICS.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">
              نص الرسالة أو الاستفسار
            </label>
            <textarea
              rows={4}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="اكتب رسالتك لإدارة الموقع وسيتم تضمين بيانات حسابك تلقائياً..."
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm leading-relaxed text-slate-900 outline-none focus:border-blue-600"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-4">
            <button
              type="button"
              onClick={handleCopyFullMessage}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap"
            >
              {copiedMessage ? (
                <>
                  <Check className="h-3.5 w-3.5 text-sky-600" />
                  <span>تم نسخ الرسالة</span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  <span>نسخ الرسالة</span>
                </>
              )}
            </button>

            <a
              href={mailtoHref}
              className="inline-flex items-center gap-2 rounded-xl bg-blue-700 px-5 py-2.5 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-blue-800 whitespace-nowrap"
            >
              <Send className="h-3.5 w-3.5" />
              <span>إرسال عبر البريد الإلكتروني</span>
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
