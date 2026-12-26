import { useEffect, useState } from 'react';
import { Button } from './ui';

interface InstallEvent extends Event { prompt(): Promise<void> }
const KEY = 'kd-install-dismissed';
const safe = {
  get: () => { try { return localStorage.getItem(KEY); } catch { return null; } },
  set: () => { try { localStorage.setItem(KEY, '1'); } catch { /* storage unavailable */ } },
};

export function registerServiceWorker() {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  window.addEventListener('load', () => {
    navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).then((reg) => {
      const announce = () => reg.waiting && window.dispatchEvent(new CustomEvent('sw-update', { detail: reg.waiting }));
      announce();
      reg.addEventListener('updatefound', () => reg.installing?.addEventListener('statechange', function () {
        if (this.state === 'installed' && navigator.serviceWorker.controller) announce();
      }));
    }).catch(() => undefined);
  });
}

const standalone = () => window.matchMedia('(display-mode: standalone)').matches || (navigator as any).standalone === true;
const iosSafari = () => /iphone|ipad|ipod/i.test(navigator.userAgent) && !/crios|fxios/i.test(navigator.userAgent);

/** Install prompt (Android/Chrome), Add-to-Home-Screen hint (iPhone), and "update available" notice. */
export function PwaPrompts() {
  const [install, setInstall] = useState<InstallEvent | null>(null);
  const [ios, setIos] = useState(false);
  const [waiting, setWaiting] = useState<ServiceWorker | null>(null);

  useEffect(() => {
    const onInstall = (e: Event) => { e.preventDefault(); if (!safe.get() && !standalone()) setTimeout(() => setInstall(e as InstallEvent), 20_000); };
    const onUpdate = (e: Event) => setWaiting((e as CustomEvent<ServiceWorker>).detail);
    window.addEventListener('beforeinstallprompt', onInstall);
    window.addEventListener('sw-update', onUpdate);
    if (iosSafari() && !standalone() && !safe.get()) setTimeout(() => setIos(true), 20_000);
    return () => { window.removeEventListener('beforeinstallprompt', onInstall); window.removeEventListener('sw-update', onUpdate); };
  }, []);

  const dismiss = () => { safe.set(); setInstall(null); setIos(false); };
  const box = 'fixed inset-x-3 bottom-3 z-50 mx-auto flex max-w-md flex-wrap items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 text-sm shadow-xl print:hidden';
  if (waiting) {
    return (
      <div role="status" className={box}>
        <span className="flex-1">A new version is available.</span>
        <Button onClick={() => { navigator.serviceWorker.addEventListener('controllerchange', () => location.reload(), { once: true }); waiting.postMessage('SKIP_WAITING'); }}>Refresh</Button>
      </div>
    );
  }
  if (install) {
    return (
      <div role="dialog" aria-label="Install the app" className={box}>
        <span className="flex-1">Install this app on your phone for quick access.</span>
        <Button onClick={() => { void install.prompt(); dismiss(); }}>Install</Button>
        <Button variant="ghost" onClick={dismiss}>Not now</Button>
      </div>
    );
  }
  if (ios) {
    return (
      <div role="dialog" aria-label="Add to Home Screen" className={box}>
        <span className="flex-1">To install: tap the <b>Share</b> button in Safari, then <b>Add to Home Screen</b>.</span>
        <Button variant="ghost" onClick={dismiss}>Got it</Button>
      </div>
    );
  }
  return null;
}
