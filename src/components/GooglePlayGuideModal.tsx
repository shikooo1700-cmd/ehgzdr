import { useState } from 'react';
import { Check, Copy, Download, ExternalLink, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall.ts';

interface GooglePlayGuideModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const SHARED_PROD_URL =
  'https://ais-pre-xrsqv3bkgftuh7pai2kax7-660031424895.europe-west3.run.app';

export function GooglePlayGuideModal({ isOpen, onClose }: GooglePlayGuideModalProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [copiedCmd, setCopiedCmd] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);

  if (!isOpen) return null;

  const currentOrigin =
    typeof window !== 'undefined' && !window.location.origin.includes('localhost')
      ? window.location.origin
      : SHARED_PROD_URL;

  const bubblewrapCmd = `npx @bubblewrap/cli init --manifest ${SHARED_PROD_URL}/manifest.webmanifest`;

  async function copyText(text: string, setter: (v: boolean) => void) {
    try {
      await navigator.clipboard.writeText(text);
      setter(true);
      setTimeout(() => setter(false), 2000);
    } catch {
      setter(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="play-publish-title"
    >
      <div className="w-full max-w-2xl rounded-xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <Smartphone className="h-5 w-5 text-teal-700" />
            <div>
              <h2 id="play-publish-title" className="text-base font-bold text-slate-900">
                تشغيل التطبيق على الموبايل (APK / تثبيت مباشر) والنشر
              </h2>
              <p className="text-xs text-slate-500">
                يمكنك تثبيت التطبيق فوراً على أندرويد أو استخراج ملف APK جاهز للتثبيت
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

        <div className="max-h-[75vh] space-y-4 overflow-y-auto p-6">
          {/* Direct Mobile Install Option */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-teal-200 bg-teal-50/70 px-4 py-3">
            <div className="min-w-0">
              <p className="text-xs font-bold text-teal-900">
                أسرع طريقة للموبايل (بدون ملف APK)
              </p>
              <p className="mt-0.5 text-xs text-teal-800">
                {isInstalled
                  ? 'التطبيق مثبت ويعمل حالياً بوضع التطبيق المستقل على جهازك.'
                  : isIOS
                    ? 'على آيفون: افتح الرابط في Safari واضغط زر المشاركة ثم «إضافة إلى الشاشة الرئيسية».'
                    : 'افتح الرابط في متصفح Chrome على موبايلك واضغط «تثبيت التطبيق / Add to Home Screen» ليظهر بأيقونة العيادة ويعمل كتطبيق أندرويد كامل.'}
              </p>
            </div>
            {isInstallable && !isInstalled && (
              <button
                type="button"
                onClick={() => void install()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-teal-800 whitespace-nowrap"
              >
                <Download className="h-3.5 w-3.5" />
                <span>تثبيت الآن</span>
              </button>
            )}
          </div>

          {/* Published URL to package */}
          <div>
            <p className="mb-1.5 text-xs font-semibold text-slate-800">
              1. رابط التطبيق المنشور لتحويله إلى APK
            </p>
            <div className="flex items-center gap-2">
              <input
                type="text"
                readOnly
                dir="ltr"
                value={currentOrigin}
                className="flex-1 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-left font-mono text-xs text-slate-800"
              />
              <button
                type="button"
                onClick={() => void copyText(currentOrigin, setCopiedUrl)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
              >
                {copiedUrl ? (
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

          {/* Steps List */}
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white divide-y divide-slate-100">
            <div className="px-4 py-3">
              <p className="text-xs font-bold text-slate-900">
                2. تحميل ملف APK جاهز للموبايل خلال دقيقة عبر PWABuilder
              </p>
              <p className="mt-1 text-xs leading-relaxed text-slate-600">
                انسخ الرابط أعلاه وافتح موقع <span className="font-mono">pwabuilder.com</span> ← الصق الرابط واضغط{' '}
                <strong>Start</strong> ← اختر <strong>Package for Stores → Android</strong> ثم <strong>Download Package</strong>.
                سيتم تنزيل ملف مضغوط (<span className="font-mono">.zip</span>) يحتوي مباشرة على ملف{' '}
                <strong><span className="font-mono">app-release-signed.apk</span></strong> للتثبيت على موبايلك بالإضافة إلى ملف{' '}
                <span className="font-mono">.aab</span> لمتجر Google Play.
              </p>
            </div>

            <div className="px-4 py-3 space-y-2">
              <p className="text-xs font-bold text-slate-900">
                3. أو بناء ملف APK محلياً باستخدام Bubblewrap (يتطلب Java و Android SDK):
              </p>
              <div className="flex items-center gap-2">
                <code
                  dir="ltr"
                  className="flex-1 overflow-x-auto rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-left font-mono text-[11px] text-slate-800"
                >
                  {bubblewrapCmd}
                </code>
                <button
                  type="button"
                  onClick={() => void copyText(bubblewrapCmd, setCopiedCmd)}
                  className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                >
                  {copiedCmd ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                  <span>{copiedCmd ? 'نسخ' : 'نسخ الأمر'}</span>
                </button>
              </div>
              <p className="text-[11px] text-slate-500">
                بعد التهيئة نفّذ الأمر <span dir="ltr" className="font-mono">npx @bubblewrap/cli build</span> للحصول على ملف الـ APK الموقع.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-3">
            <a
              href="https://www.pwabuilder.com/"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg bg-teal-600 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-700"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              <span>فتح PWABuilder لتحميل APK</span>
            </a>
            <a
              href="https://play.google.com/console/"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              <span>Google Play Console</span>
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
