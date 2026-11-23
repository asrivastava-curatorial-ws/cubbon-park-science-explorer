import { Capacitor, SystemBars, SystemBarsStyle } from '@capacitor/core';
import { App } from '@capacitor/app';
import { Geolocation, type Position } from '@capacitor/geolocation';
import { Directory, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { effect } from '@preact/signals';
import { canGoBack } from './router';
import { theme } from './store';

/**
 * Everything that differs between the native shells and the browser lives here.
 * Screens call these functions and never touch a Capacitor plugin directly.
 */
export const isNative = Capacitor.isNativePlatform();
export const platformName = Capacitor.getPlatform(); // 'android' | 'ios' | 'web'

/** Overlays (sheets, dialogs) register here so Android's back button closes them first. */
const backHandlers: (() => boolean)[] = [];

export function onBack(handler: () => boolean): () => void {
  backHandlers.push(handler);
  return () => {
    const i = backHandlers.indexOf(handler);
    if (i !== -1) backHandlers.splice(i, 1);
  };
}

export function initPlatform() {
  if (isNative) {
    void App.addListener('backButton', () => {
      for (let i = backHandlers.length - 1; i >= 0; i--) {
        if (backHandlers[i]!()) return;
      }
      if (canGoBack()) history.back();
      else void App.minimizeApp();
    });
    effect(() => {
      // Light themes need dark status-bar icons, dark themes need light ones.
      const style = theme.value === 'park' ? SystemBarsStyle.Light : SystemBarsStyle.Dark;
      SystemBars.setStyle({ style }).catch(() => undefined);
    });
  } else if ('serviceWorker' in navigator && import.meta.env.PROD) {
    // Installed-PWA offline support. Skipped in the native shells, which load from the app bundle.
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js', { scope: './' }).catch(() => undefined);
    });
  }
}

/* ---------- Location ---------- */

export type LocationFailure = 'denied' | 'unavailable';

export interface Fix {
  lat: number;
  lon: number;
  accuracy: number;
  at: number;
}

function toFix(p: Position): Fix {
  return { lat: p.coords.latitude, lon: p.coords.longitude, accuracy: p.coords.accuracy, at: p.timestamp };
}

async function ensureLocationPermission(): Promise<boolean> {
  if (!isNative) return true; // the browser asks when the position is requested
  try {
    let status = await Geolocation.checkPermissions();
    if (status.location === 'granted' || status.coarseLocation === 'granted') return true;
    status = await Geolocation.requestPermissions();
    return status.location === 'granted' || status.coarseLocation === 'granted';
  } catch {
    return false;
  }
}

function classify(err: unknown): LocationFailure {
  const e = err as { code?: number | string; message?: string };
  const text = `${e?.code ?? ''} ${e?.message ?? ''}`.toLowerCase();
  if (e?.code === 1 || text.includes('denied') || text.includes('permission')) return 'denied';
  return 'unavailable';
}

export async function getFix(): Promise<Fix | LocationFailure> {
  if (!(await ensureLocationPermission())) return 'denied';
  try {
    return toFix(await Geolocation.getCurrentPosition({ enableHighAccuracy: true, timeout: 15000, maximumAge: 10000 }));
  } catch (err) {
    return classify(err);
  }
}

/** Starts watching the position. Returns a function that stops the watch. */
export async function watchFix(onFix: (fix: Fix) => void, onFail: (why: LocationFailure) => void): Promise<() => void> {
  if (!(await ensureLocationPermission())) {
    onFail('denied');
    return () => undefined;
  }
  try {
    const id = await Geolocation.watchPosition(
      { enableHighAccuracy: true, timeout: 20000, maximumAge: 5000 },
      (position, err) => {
        if (position) onFix(toFix(position));
        else if (err) onFail(classify(err));
      },
    );
    return () => {
      Geolocation.clearWatch({ id }).catch(() => undefined);
    };
  } catch (err) {
    onFail(classify(err));
    return () => undefined;
  }
}

/* ---------- Sharing files ---------- */

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(reader.error);
    reader.onload = () => resolve(String(reader.result).split(',')[1] ?? '');
    reader.readAsDataURL(blob);
  });
}

export type ShareOutcome = 'shared' | 'saved' | 'copied' | 'cancelled' | 'failed';

/**
 * Hand a file to the visitor: the system share sheet where there is one,
 * a normal download otherwise. Used for journal and research exports.
 */
export async function shareFile(name: string, blob: Blob, text?: string): Promise<ShareOutcome> {
  if (isNative) {
    try {
      const written = await Filesystem.writeFile({
        path: name,
        data: await blobToBase64(blob),
        directory: Directory.Cache,
      });
      await Share.share({ title: name, text, files: [written.uri], dialogTitle: name });
      return 'shared';
    } catch (err) {
      return /cancel/i.test(String((err as Error)?.message)) ? 'cancelled' : 'failed';
    }
  }
  try {
    const file = new File([blob], name, { type: blob.type });
    if (navigator.canShare?.({ files: [file] })) {
      await navigator.share({ files: [file], title: name, text });
      return 'shared';
    }
  } catch (err) {
    if ((err as Error)?.name === 'AbortError') return 'cancelled';
    // fall through to a plain download
  }
  try {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
    return 'saved';
  } catch {
    return 'failed';
  }
}

/** Share plain text. Falls back to the clipboard where there is no share sheet. */
export async function shareText(text: string): Promise<ShareOutcome> {
  if (isNative) {
    try {
      await Share.share({ text });
      return 'shared';
    } catch (err) {
      return /cancel/i.test(String((err as Error)?.message)) ? 'cancelled' : 'failed';
    }
  }
  try {
    if (navigator.share) {
      await navigator.share({ text });
      return 'shared';
    }
  } catch (err) {
    if ((err as Error)?.name === 'AbortError') return 'cancelled';
  }
  try {
    await navigator.clipboard.writeText(text);
    return 'copied';
  } catch {
    return 'failed';
  }
}

// Links to other sites are plain <a target="_blank"> elements. In a browser they open a
// new tab; in the native shells Capacitor hands them to the phone's own browser.
