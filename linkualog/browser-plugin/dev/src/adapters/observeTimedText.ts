type PageWindow = Window & typeof globalThis;
type Listener = (url: string, payload: unknown) => void;

const observers = new WeakMap<PageWindow, { listeners: Set<Listener>; restore: () => void }>();

function timedTextUrl(win: PageWindow, input: RequestInfo | URL) {
  try {
    // Page objects can come from a different realm than the userscript.
    const raw = typeof input === 'string' ? input : 'url' in input ? input.url : input.href;
    if (!raw.includes('api/timedtext')) return;
    const url = new URL(raw, win.location.href);
    if (url.pathname === '/api/timedtext' && /^https?:$/.test(url.protocol) &&
      /(^|\.)youtube(?:-nocookie)?\.com$/i.test(url.hostname)) return url.href;
  } catch {
    // Never let URL inspection affect a page request.
  }
}

function install(win: PageWindow) {
  const listeners = new Set<Listener>();
  const restore: Array<() => void> = [];
  const emit = (url: string, payload: unknown) => {
    for (const listener of listeners) {
      try { listener(url, payload); } catch { /* Isolate observers from the player. */ }
    }
  };

  try {
    const fetch = win.fetch;
    if (typeof fetch === 'function') {
      const wrapped: typeof fetch = function (this: Window, ...args) {
        const request = fetch.apply(this, args);
        const url = listeners.size && timedTextUrl(win, args[0]);
        if (url) {
          // Attach immediately so we clone before the player consumes the body.
          request.then(async response => {
            if (!listeners.size || !response.ok) return;
            if (response.url && !timedTextUrl(win, response.url)) return;
            emit(url, await response.clone().text());
          }).catch(() => {});
        }
        return request;
      };
      win.fetch = wrapped;
      restore.push(() => { if (win.fetch === wrapped) win.fetch = fetch; });
    }
  } catch { /* A userscript manager may expose a read-only fetch. */ }

  try {
    const prototype = win.XMLHttpRequest.prototype;
    const open = prototype.open;
    const pending = new WeakMap<XMLHttpRequest, string>();
    function onLoad(this: XMLHttpRequest) {
      const url = pending.get(this);
      if (!url || !listeners.size || this.status < 200 || this.status >= 300) return;
      if (this.responseURL && !timedTextUrl(win, this.responseURL)) return;
      if (this.responseType === 'json') emit(url, this.response);
      else if (!this.responseType || this.responseType === 'text') emit(url, this.responseText);
    }
    const wrapped: typeof open = function (this: XMLHttpRequest, ...args: [string, string | URL, ...unknown[]]) {
      Reflect.apply(open, this, args);
      if (!listeners.size) return;
      const url = timedTextUrl(win, args[1]);
      // open() can reuse an aborted request, including for a non-caption URL.
      if (url) {
        pending.set(this, url);
        // Capture before a page onload handler can reuse this XHR.
        try {
          this.addEventListener('load', onLoad, { capture: true, once: true });
        } catch { /* Some page wrappers restrict access to event listeners. */ }
      } else {
        pending.delete(this);
      }
    };
    prototype.open = wrapped;
    restore.push(() => { if (prototype.open === wrapped) prototype.open = open; });
  } catch { /* XHR may be unavailable even when fetch works. */ }

  return {
    listeners,
    restore() {
      for (const undo of restore) {
        try { undo(); } catch { /* The page may have locked the property. */ }
      }
    },
  };
}

export function observeTimedText(win: PageWindow, onData: Listener): () => void {
  const observer = observers.get(win) ?? install(win);
  observers.set(win, observer);
  observer.listeners.add(onData);
  return () => {
    if (!observer.listeners.delete(onData) || observer.listeners.size) return;
    observers.delete(win);
    observer.restore();
  };
}
