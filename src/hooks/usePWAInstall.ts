import { useEffect, useState } from 'react';

export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

declare global {
  interface Window {
    __deferredPWAInstallPrompt?: BeforeInstallPromptEvent | null;
  }
}

function getCapturedPrompt(): BeforeInstallPromptEvent | null {
  if (typeof window === 'undefined') return null;
  return window.__deferredPWAInstallPrompt ?? null;
}

function detectStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    (window.navigator as unknown as { standalone?: boolean }).standalone === true
  );
}

function detectIOS(): boolean {
  if (typeof window === 'undefined') return false;
  return /iphone|ipad|ipod/.test(window.navigator.userAgent.toLowerCase());
}

function detectInIframe(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(() =>
    getCapturedPrompt()
  );
  const [isInstalled, setIsInstalled] = useState<boolean>(() => detectStandalone());
  const [isIOS] = useState<boolean>(() => detectIOS());
  const [isInIframe] = useState<boolean>(() => detectInIframe());

  useEffect(() => {
    setIsInstalled(detectStandalone());
    const existing = getCapturedPrompt();
    if (existing) {
      setDeferredPrompt(existing);
    }

    const syncFromWindow = () => {
      setDeferredPrompt(getCapturedPrompt());
      setIsInstalled(detectStandalone());
    };

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      const promptEvent = e as BeforeInstallPromptEvent;
      window.__deferredPWAInstallPrompt = promptEvent;
      setDeferredPrompt(promptEvent);
    };

    const handleAppInstalled = () => {
      window.__deferredPWAInstallPrompt = null;
      setIsInstalled(true);
      setDeferredPrompt(null);
    };

    const displayMedia = window.matchMedia('(display-mode: standalone)');
    const handleDisplayModeChange = (e: MediaQueryListEvent) => {
      if (e.matches) {
        setIsInstalled(true);
      }
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);
    window.addEventListener('pwa-installable-changed', syncFromWindow);
    displayMedia.addEventListener('change', handleDisplayModeChange);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
      window.removeEventListener('pwa-installable-changed', syncFromWindow);
      displayMedia.removeEventListener('change', handleDisplayModeChange);
    };
  }, []);

  const triggerPrompt = async (
    promptEvent: BeforeInstallPromptEvent | null
  ): Promise<'accepted' | 'dismissed' | 'unavailable'> => {
    if (!promptEvent) return 'unavailable';
    try {
      await promptEvent.prompt();
      const { outcome } = await promptEvent.userChoice;
      window.__deferredPWAInstallPrompt = null;
      setDeferredPrompt(null);
      if (outcome === 'accepted') {
        setIsInstalled(true);
        return 'accepted';
      }
      return 'dismissed';
    } catch {
      window.__deferredPWAInstallPrompt = null;
      setDeferredPrompt(null);
      return 'unavailable';
    }
  };

  const install = async (): Promise<'accepted' | 'dismissed' | 'unavailable'> => {
    const promptEvent = deferredPrompt ?? getCapturedPrompt();
    return triggerPrompt(promptEvent);
  };

  const waitAndInstall = async (
    timeoutMs = 1500
  ): Promise<'accepted' | 'dismissed' | 'unavailable'> => {
    const immediate = deferredPrompt ?? getCapturedPrompt();
    if (immediate) {
      return triggerPrompt(immediate);
    }
    if (typeof window === 'undefined' || detectIOS() || detectInIframe()) {
      return 'unavailable';
    }

    const captured = await new Promise<BeforeInstallPromptEvent | null>((resolve) => {
      let settled = false;
      const done = (ev: BeforeInstallPromptEvent | null) => {
        if (settled) return;
        settled = true;
        window.removeEventListener('beforeinstallprompt', onPrompt);
        window.removeEventListener('pwa-installable-changed', onChanged);
        clearTimeout(timer);
        resolve(ev);
      };
      const onPrompt = (e: Event) => {
        e.preventDefault();
        const promptEvent = e as BeforeInstallPromptEvent;
        window.__deferredPWAInstallPrompt = promptEvent;
        setDeferredPrompt(promptEvent);
        done(promptEvent);
      };
      const onChanged = () => {
        const p = getCapturedPrompt();
        if (p) done(p);
      };
      window.addEventListener('beforeinstallprompt', onPrompt);
      window.addEventListener('pwa-installable-changed', onChanged);
      const timer = setTimeout(() => done(getCapturedPrompt()), timeoutMs);
    });

    return triggerPrompt(captured);
  };

  return {
    isInstallable: Boolean(deferredPrompt ?? getCapturedPrompt()),
    isInstalled,
    isIOS,
    isInIframe,
    install,
    waitAndInstall,
  };
}

export function useOnlineStatus() {
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  return isOnline;
}
