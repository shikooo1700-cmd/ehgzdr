import { useEffect, useState } from 'react';
import { Check, Copy, MessageCircle, RotateCcw, X } from 'lucide-react';
import type { PatientBooking } from '../types/dental.ts';
import {
  buildAppointmentReminderMessage,
  buildWhatsAppUrl,
  CLINIC_INFO,
  formatWhatsAppPhone,
} from '../utils/whatsapp.ts';

interface WhatsAppReminderModalProps {
  booking: PatientBooking | null;
  isConfirmation?: boolean;
  onClose: () => void;
  onMarkSent: (bookingId: string) => Promise<void>;
}

export function WhatsAppReminderModal({
  booking,
  isConfirmation = true,
  onClose,
  onMarkSent,
}: WhatsAppReminderModalProps) {
  const [message, setMessage] = useState('');
  const [copied, setCopied] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!booking) return;
    setMessage(
      buildAppointmentReminderMessage({
        patientName: booking.patientName,
        date: booking.date,
        timeSlot: booking.timeSlot,
        doctorName: booking.doctorName,
        chairNumber: booking.chairNumber,
        procedure: booking.procedure,
        isConfirmation,
      })
    );
    setCopied(false);
  }, [booking, isConfirmation]);

  if (!booking) return null;

  const waUrl = buildWhatsAppUrl(booking.patientPhone, message);
  const formattedPhone = formatWhatsAppPhone(booking.patientPhone);

  function handleResetTemplate() {
    if (!booking) return;
    setMessage(
      buildAppointmentReminderMessage({
        patientName: booking.patientName,
        date: booking.date,
        timeSlot: booking.timeSlot,
        doctorName: booking.doctorName,
        chairNumber: booking.chairNumber,
        procedure: booking.procedure,
        isConfirmation,
      })
    );
  }

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(message);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  async function handleConfirmSent() {
    if (!booking) return;
    setSaving(true);
    try {
      await onMarkSent(booking.id);
      onClose();
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="whatsapp-modal-title"
    >
      <div className="w-full max-w-xl rounded-xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <MessageCircle className="h-5 w-5 text-emerald-700" />
            <div>
              <h2 id="whatsapp-modal-title" className="text-base font-bold text-slate-900">
                إرسال تذكير واتساب للمريض
              </h2>
              <p className="text-xs text-slate-500">
                {booking.patientName} · <span className="font-mono tabular-nums">{booking.patientPhone}</span>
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
          <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-700">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-semibold text-slate-900">{CLINIC_INFO.name}</span>
              <span className="font-mono tabular-nums text-slate-600">
                {booking.date} · {booking.timeSlot}
              </span>
            </div>
            <p className="mt-1 text-slate-500">
              الرقم الدولي المستهدف: <span className="font-mono tabular-nums">+{formattedPhone || booking.patientPhone}</span>
            </p>
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label className="text-xs font-medium text-slate-700">
                نص الرسالة التلقائية (يمكنك التعديل قبل الإرسال)
              </label>
              <button
                type="button"
                onClick={handleResetTemplate}
                className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-800"
              >
                <RotateCcw className="h-3 w-3" />
                <span>استعادة النص التلقائي</span>
              </button>
            </div>
            <textarea
              rows={9}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm leading-relaxed text-slate-900 outline-none transition-colors focus:border-teal-600 focus:ring-2 focus:ring-teal-600/15"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-4">
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap"
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-600" />
                  <span>تم نسخ الرسالة</span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  <span>نسخ النص</span>
                </>
              )}
            </button>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleConfirmSent}
                disabled={saving}
                className="rounded-lg border border-emerald-300 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-800 transition-colors hover:bg-emerald-100 whitespace-nowrap"
              >
                {saving ? 'جاري التحديث...' : 'حفظ كـ «تم الإرسال»'}
              </button>

              <a
                href={waUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => {
                  void onMarkSent(booking.id);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-emerald-800 whitespace-nowrap"
              >
                <MessageCircle className="h-4 w-4" />
                <span>فتح وإرسال عبر واتساب</span>
              </a>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
