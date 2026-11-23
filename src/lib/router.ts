import { signal } from '@preact/signals';

/**
 * A small hash router. Hash routes work unchanged in every place the app runs:
 * the Capacitor WebView (https://localhost on Android, capacitor://localhost on iOS),
 * an installed PWA, and any static host or sub-path.
 */
export interface Route {
  path: string;
  parts: string[];
  query: Record<string, string>;
}

export function parseRoute(hash: string): Route {
  const raw = hash.replace(/^#/, '') || '/';
  const cut = raw.indexOf('?');
  const p = cut === -1 ? raw : raw.slice(0, cut);
  const q = cut === -1 ? '' : raw.slice(cut + 1);
  const path = p.startsWith('/') ? p : `/${p}`;
  const parts = path.split('/').filter(Boolean).map(safeDecode);
  const query: Record<string, string> = {};
  new URLSearchParams(q).forEach((v, k) => {
    query[k] = v;
  });
  return { path, parts, query };
}

function safeDecode(s: string): string {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
}

export const route = signal<Route>(parseRoute(typeof location === 'undefined' ? '' : location.hash));

// Our own record of where the visitor has been, so "back" knows whether there
// is an in-app screen to return to (history.length cannot tell us that).
const stack: string[] = [route.value.path];

function apply(next: Route) {
  const prev = stack[stack.length - 2];
  if (prev === next.path) stack.pop();
  else if (stack[stack.length - 1] !== next.path) stack.push(next.path);
  route.value = next;
}

if (typeof window !== 'undefined') {
  window.addEventListener('hashchange', () => {
    const next = parseRoute(location.hash);
    type Transition = Partial<Record<'ready' | 'finished' | 'updateCallbackDone', Promise<unknown>>>;
    const doc = document as Document & { startViewTransition?: (cb: () => Promise<void>) => Transition };
    const reduce =
      document.documentElement.dataset.motion === 'reduce' || matchMedia('(prefers-reduced-motion: reduce)').matches;
    const samePage = next.path === route.value.path;
    if (doc.startViewTransition && !reduce && !samePage && document.visibilityState === 'visible') {
      const transition = doc.startViewTransition(() => {
        apply(next);
        // Preact renders in a microtask, so one timer tick later the new screen is in the DOM.
        // A timer, not requestAnimationFrame: frames are throttled in embedded and background
        // pages, and the browser freezes the old picture until this promise settles.
        return new Promise<void>((resolve) => setTimeout(resolve, 0));
      });
      // A newer navigation or a hidden page skips the animation. That is not an error.
      for (const key of ['ready', 'finished', 'updateCallbackDone'] as const) transition?.[key]?.catch(() => undefined);
    } else {
      apply(next);
    }
  });
}

export function go(to: string, opts: { replace?: boolean } = {}) {
  if (opts.replace) {
    stack.pop();
    location.replace(`#${to}`);
  } else {
    location.hash = to;
  }
}

export function canGoBack(): boolean {
  return stack.length > 1;
}

/** Go back if we came from inside the app; otherwise go to the given parent screen. */
export function back(parent = '/') {
  if (canGoBack()) history.back();
  else go(parent, { replace: true });
}

export const href = (to: string) => `#${to}`;
