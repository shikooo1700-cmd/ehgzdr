import { useEffect, useState } from 'react';
import { Check, Copy, Link2, MessageCircle, RotateCcw, Share2, X } from 'lucide-react';
import { buildAppShareMessage, buildWhatsAppUrl } from '../utils/whatsapp.ts';

interface ShareAppModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function ShareAppModal({ isOpen, onClose }: ShareAppModalProps) {
  const defaultUrl =
    typeof window !== 'undefined'
      ? window.location.origin
      : 'https://ais-pre-xrsqv3bkgftuh7pai2kax7-660031424895.europe-west3.run.app';

  const [shareUrl, setShareUrl] = useState(defaultUrl);
  const [recipientPhone, setRecipientPhone] = useState('');
  const [message, setMessage] = useState(() => buildAppShareMessage(defaultUrl));
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedMessage, setCopiedMessage] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    const currentUrl = typeof window !== 'undefined' ? window.location.origin : defaultUrl;
    setShareUrl(currentUrl);
    setMessage(buildAppShareMessage(currentUrl));
    setCopiedLink(false);
    setCopiedMessage(false);
  }, [isOpen, defaultUrl]);

  if (!isOpen) return null;

  const waUrl = buildWhatsAppUrl(recipientPhone, message);

  function handleUrlChange(nextUrl: string) {
    setShareUrl(nextUrl);
    setMessage(buildAppShareMessage(nextUrl));
  }

  async function handleCopyLink() {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      setCopiedLink(false);
    }
  }

  async function handleCopyMessage() {
    try {
      await navigator.clipboard.writeText(message);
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
      aria-labelledby="share-whatsapp-title"
    >
      <div className="w-full max-w-xl rounded-xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <Share2 className="h-5 w-5 text-emerald-700" />
            <div>
              <h2 id="share-whatsapp-title" className="text-base font-bold text-slate-900">
                مشاركة التطبيق عبر واتساب
              </h2>
              <p className="text-xs text-slate-500">
                أرسل رابط منصة «دكتورى» للزملاء أو الأطباء أو فريق العيادة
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
          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-700">
              رابط التطبيق للمشاركة
            </label>
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <Link2 className="pointer-events-none absolute right-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="url"
                  dir="ltr"
                  value={shareUrl}
                  onChange={(e) => handleUrlChange(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-slate-50 py-2 pr-9 pl-3 text-left font-mono text-xs text-slate-900 outline-none focus:border-teal-600 focus:bg-white"
                />
              </div>
              <button
                type="button"
                onClick={handleCopyLink}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
              >
                {copiedLink ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-600" />
                    <span>تم النسخ</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    <span>نسخ الرابط</span>
                  </>
                )}
              </button>
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-700">
              رقم واتساب المستلم (اختياري — اتركه فارغاً لاختيار جهة الاتصال داخل واتساب)
            </label>
            <input
              type="tel"
              dir="ltr"
              value={recipientPhone}
              onChange={(e) => setRecipientPhone(e.target.value)}
              placeholder="010XXXXXXXX"
              className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-right font-mono text-xs tabular-nums text-slate-900 outline-none focus:border-teal-600"
            />
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label className="text-xs font-medium text-slate-700">نص رسالة المشاركة</label>
              <button
                type="button"
                onClick={() => setMessage(buildAppShareMessage(shareUrl))}
                className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-800"
              >
                <RotateCcw className="h-3 w-3" />
                <span>استعادة النص الافتراضي</span>
              </button>
            </div>
            <textarea
              rows={8}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm leading-relaxed text-slate-900 outline-none focus:border-teal-600"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-4">
            <button
              type="button"
              onClick={handleCopyMessage}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap"
            >
              {copiedMessage ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-600" />
                  <span>تم نسخ الرسالة</span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  <span>نسخ نص المشاركة</span>
                </>
              )}
            </button>

            <a
              href={waUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 rounded-lg bg-emerald-700 px-5 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-emerald-800 whitespace-nowrap"
            >
              <MessageCircle className="h-4 w-4" />
              <span>فتح واتساب للمشاركة</span>
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
