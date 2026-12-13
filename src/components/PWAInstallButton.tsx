import { useState } from 'react';
import { createPortal } from 'react-dom';
import { Download, ExternalLink, Loader2, Share, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall.ts';

interface PWAInstallButtonProps {
  variant?: 'header' | 'sidebar' | 'compact';
  label?: string;
  onActionStart?: () => void;
}

export function PWAInstallButton({
  variant = 'header',
  label,
  onActionStart,
}: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, isInIframe, install, waitAndInstall } = usePWAInstall();
  const [guideOpen, setGuideOpen] = useState(false);
  const [checkingPrompt, setCheckingPrompt] = useState(false);

  const handleClick = async () => {
    if (isInstalled || checkingPrompt) return;

    if (isInstallable) {
      onActionStart?.();
      const outcome = await install();
      if (outcome !== 'unavailable') {
        return;
      }
    }

    if (!isIOS && !isInIframe) {
      setCheckingPrompt(true);
      const outcome = await waitAndInstall(900);
      setCheckingPrompt(false);
      if (outcome !== 'unavailable') {
        onActionStart?.();
        return;
      }
    }

    setGuideOpen(true);
  };

  if (variant === 'header' && isInstalled) {
    return null;
  }

  if (variant === 'compact' && (!isInstallable || isInstalled)) {
    return null;
  }

  const defaultText =
    variant === 'sidebar'
      ? 'تثبيت الأبليكيشن'
      : variant === 'compact'
        ? 'تثبيت'
        : 'تثبيت التطبيق';
  const buttonText = checkingPrompt ? 'جاري التثبيت...' : (label ?? defaultText);

  const buttonClass =
    variant === 'sidebar'
      ? 'flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium text-slate-700 transition-all duration-150 hover:bg-teal-50/70 hover:text-teal-900 whitespace-nowrap'
      : variant === 'compact'
        ? 'inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 font-semibold text-teal-700 transition-colors hover:bg-teal-50 whitespace-nowrap'
        : 'inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-teal-600/30 bg-teal-50 px-3.5 py-2 text-xs font-semibold text-teal-800 shadow-2xs transition-all duration-150 hover:bg-teal-100 whitespace-nowrap';

  const currentUrl = typeof window !== 'undefined' ? window.location.href : '/';

  const modal =
    guideOpen && typeof document !== 'undefined'
      ? createPortal(
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
            role="dialog"
            aria-modal="true"
            aria-labelledby="pwa-install-guide-title"
          >
            <div className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Smartphone className="h-5 w-5 text-teal-700" />
                  <h3 id="pwa-install-guide-title" className="text-base font-bold text-slate-900">
                    {isIOS
                      ? 'تثبيت احجز على iPhone / iPad'
                      : isInIframe
                        ? 'افتح التطبيق للتثبيت الفوري'
                        : 'تثبيت تطبيق احجز'}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setGuideOpen(false);
                    onActionStart?.();
                  }}
                  aria-label="إغلاق"
                  className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {isInstallable ? (
                <div className="mt-3 space-y-3 text-xs leading-relaxed text-slate-600">
                  <p>التطبيق جاهز الآن للتثبيت التلقائي على جهازك بضغطة واحدة.</p>
                  <button
                    type="button"
                    onClick={() => {
                      setGuideOpen(false);
                      onActionStart?.();
                      void install();
                    }}
                    className="flex w-full items-center justify-center gap-2 rounded-xl bg-teal-700 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-teal-800"
                  >
                    <Download className="h-4 w-4" />
                    <span>تثبيت الآن</span>
                  </button>
                </div>
              ) : isIOS ? (
                <ol className="mt-3 space-y-2 text-xs leading-relaxed text-slate-600">
                  <li className="flex items-center gap-2">
                    <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-teal-50 font-bold text-teal-700">
                      1
                    </span>
                    <span>
                      اضغط زر <strong>المشاركة</strong>{' '}
                      <Share className="inline h-3.5 w-3.5 text-teal-700" /> في شريط متصفح Safari.
                    </span>
                  </li>
                  <li className="flex items-center gap-2">
                    <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-teal-50 font-bold text-teal-700">
                      2
                    </span>
                    <span>
                      اختر <strong>إضافة إلى الشاشة الرئيسية</strong> ثم اضغط إضافة.
                    </span>
                  </li>
                </ol>
              ) : isInIframe ? (
                <div className="mt-3 space-y-3 text-xs leading-relaxed text-slate-600">
                  <p>
                    لبدء التثبيت الفوري على جهازك، افتح التطبيق في نافذة متصفح مستقلة ثم اضغط{' '}
                    <strong>تثبيت التطبيق</strong>.
                  </p>
                  <a
                    href={currentUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => {
                      setGuideOpen(false);
                      onActionStart?.();
                    }}
                    className="flex w-full items-center justify-center gap-2 rounded-xl bg-teal-700 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-teal-800"
                  >
                    <ExternalLink className="h-4 w-4" />
                    <span>فتح في المتصفح للتثبيت</span>
                  </a>
                </div>
              ) : (
                <ol className="mt-3 space-y-2 text-xs leading-relaxed text-slate-600">
                  <li className="flex items-center gap-2">
                    <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-teal-50 font-bold text-teal-700">
                      1
                    </span>
                    <span>
                      افتح قائمة المتصفح (<strong>⋮</strong>) أو اضغط أيقونة التثبيت في شريط العنوان.
                    </span>
                  </li>
                  <li className="flex items-center gap-2">
                    <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-teal-50 font-bold text-teal-700">
                      2
                    </span>
                    <span>
                      اختر <strong>تثبيت التطبيق (Install App)</strong> ليظهر على جهازك فوراً.
                    </span>
                  </li>
                </ol>
              )}

              <button
                type="button"
                onClick={() => {
                  setGuideOpen(false);
                  onActionStart?.();
                }}
                className="mt-4 w-full rounded-xl bg-slate-100 py-2.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-200"
              >
                إغلاق
              </button>
            </div>
          </div>,
          document.body
        )
      : null;

  return (
    <>
      <button
        type="button"
        onClick={() => void handleClick()}
        disabled={isInstalled || checkingPrompt}
        className={buttonClass}
      >
        {checkingPrompt ? (
          <Loader2
            className={
              variant === 'sidebar'
                ? 'h-4 w-4 shrink-0 animate-spin text-teal-700'
                : 'h-3.5 w-3.5 animate-spin text-teal-700'
            }
          />
        ) : (
          <Download
            className={
              variant === 'sidebar' ? 'h-4 w-4 shrink-0 text-teal-700' : 'h-3.5 w-3.5 text-teal-700'
            }
          />
        )}
        <span>{buttonText}</span>
        {variant === 'sidebar' && isInstalled && (
          <span className="mr-auto text-[11px] font-semibold text-emerald-700">مثبّت</span>
        )}
      </button>
      {modal}
    </>
  );
}

export function PWAAutoInstallBanner() {
  const { isInstallable, isInstalled, isIOS, isInIframe, install } = usePWAInstall();
  const [iosGuideOpen, setIosGuideOpen] = useState(false);
  const [dismissed, setDismissed] = useState(() => {
    if (typeof window === 'undefined') return false;
    try {
      return window.sessionStorage.getItem('pwa-auto-banner-dismissed') === '1';
    } catch {
      return false;
    }
  });

  const showForIOS = isIOS && !isInIframe;
  if (isInstalled || dismissed || (!isInstallable && !showForIOS)) {
    return null;
  }

  const handleDismiss = () => {
    setDismissed(true);
    try {
      window.sessionStorage.setItem('pwa-auto-banner-dismissed', '1');
    } catch {
      // ignore storage quota errors
    }
  };

  return (
    <>
      <div
        role="region"
        aria-label="تثبيت التطبيق"
        className="fixed bottom-4 right-4 left-4 z-40 mx-auto flex max-w-md items-center justify-between gap-3 rounded-2xl border border-teal-700/20 bg-white/95 px-4 py-3 shadow-xl backdrop-blur-md sm:left-auto"
      >
        <div className="flex min-w-0 items-center gap-3">
          <img
            src="/pwa-192x192.png"
            alt="احجز"
            referrerPolicy="no-referrer"
            className="h-10 w-10 shrink-0 rounded-xl border border-slate-200 object-cover"
          />
          <div className="min-w-0">
            <p className="truncate text-xs font-bold text-slate-900">تثبيت تطبيق احجز</p>
            <p className="truncate text-[11px] text-slate-500">
              ثبّت التطبيق على جهازك للوصول السريع والعمل بسلاسة
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              if (isInstallable) {
                void install();
              } else {
                setIosGuideOpen(true);
              }
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-teal-800 whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" />
            <span>تثبيت</span>
          </button>
          <button
            type="button"
            onClick={handleDismiss}
            aria-label="إغلاق إشعار التثبيت"
            className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {iosGuideOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
            role="dialog"
            aria-modal="true"
            aria-labelledby="pwa-ios-banner-guide-title"
          >
            <div className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Smartphone className="h-5 w-5 text-teal-700" />
                  <h3 id="pwa-ios-banner-guide-title" className="text-base font-bold text-slate-900">
                    تثبيت احجز على iPhone / iPad
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setIosGuideOpen(false)}
                  aria-label="إغلاق"
                  className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <ol className="mt-3 space-y-2 text-xs leading-relaxed text-slate-600">
                <li className="flex items-center gap-2">
                  <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-teal-50 font-bold text-teal-700">
                    1
                  </span>
                  <span>
                    اضغط زر <strong>المشاركة</strong>{' '}
                    <Share className="inline h-3.5 w-3.5 text-teal-700" /> في شريط متصفح Safari.
                  </span>
                </li>
                <li className="flex items-center gap-2">
                  <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-teal-50 font-bold text-teal-700">
                    2
                  </span>
                  <span>
                    اختر <strong>إضافة إلى الشاشة الرئيسية</strong> ثم اضغط إضافة.
                  </span>
                </li>
              </ol>
              <button
                type="button"
                onClick={() => setIosGuideOpen(false)}
                className="mt-4 w-full rounded-xl bg-slate-100 py-2.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-200"
              >
                إغلاق
              </button>
            </div>
          </div>,
          document.body
        )}
    </>
  );
}
