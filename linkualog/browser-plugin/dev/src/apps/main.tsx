import { createRoot } from 'react-dom/client';
import App from './App';
import { getAdapter } from '../adapters';
import { listenForCaptions } from '../adapters/captionSource';
import { isArticleTranslationSupportedPage, isOpenReviewHost } from '../services/articleTranslator';
import { injectLinkualAppStyles, injectLinkualPageStyles } from './styles';

const youtube = /(^|\.)youtube(?:-nocookie)?\.com$/i.test(location.hostname);
const page = typeof unsafeWindow !== 'undefined' ? unsafeWindow : window;

function mount() {
  if (!document.body || document.getElementById('linkual-root')) return;
  const host = document.createElement('div');
  host.id = 'linkual-root';
  host.dataset.linkualRoot = 'true';
  host.style.cssText = 'all:initial;display:block;position:fixed;left:0;top:0;width:0;height:0;overflow:visible;z-index:2147483647;pointer-events:none;contain:style';
  const shadow = host.attachShadow({ mode: 'open' });
  injectLinkualAppStyles(shadow);
  const container = document.createElement('div');
  container.id = 'linkual-root';
  shadow.append(container);
  const root = createRoot(container);
  // Keep YouTube shortcuts and click-to-pause out of the panel, including
  // when its host has to live inside the native fullscreen player.
  for (const event of ['keydown', 'keyup', 'keypress', 'click', 'dblclick', 'pointerdown', 'mousedown', 'wheel']) {
    shadow.addEventListener(event, e => e.stopPropagation());
  }

  // Keep the same React tree (including pending queue tasks) when YouTube moves
  // into a fullscreen element or replaces the player during SPA navigation.
  const recover = () => {
    const fullscreen = document.fullscreenElement || (document as Document & { webkitFullscreenElement?: Element }).webkitFullscreenElement;
    const parent = fullscreen && fullscreen !== document.documentElement && !(fullscreen instanceof HTMLVideoElement)
      ? fullscreen : document.body;
    if (parent && host.parentNode !== parent) parent.append(host);
  };
  recover();
  for (const event of ['fullscreenchange', 'webkitfullscreenchange']) document.addEventListener(event, recover, true);
  if (youtube || isOpenReviewHost() || isArticleTranslationSupportedPage()) {
    const observer = new MutationObserver(recover);
    observer.observe(document.documentElement, { childList: true });
    observer.observe(document.body, { childList: true });
  }

  function render() {
    recover();
    if (isArticleTranslationSupportedPage()) injectLinkualPageStyles();
    root.render(<App adapter={getAdapter()} />);
  }
  render();

  if (!youtube && !isOpenReviewHost()) return;
  let frame = 0;
  function refresh() {
    if (frame) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      render();
      window.dispatchEvent(new Event('linkual_navigation'));
    });
  }

  for (const event of ['popstate', 'hashchange', 'pageshow', 'yt-navigate-finish', 'yt-page-data-updated']) {
    window.addEventListener(event, refresh, true);
  }
  const navigation = (page as Window & { navigation?: EventTarget }).navigation;
  if (navigation) navigation.addEventListener('currententrychange', refresh);
  else {
    for (const method of ['pushState', 'replaceState'] as const) {
      const original = page.history[method];
      try {
        page.history[method] = function (...args) {
          original.apply(this, args);
          refresh();
        };
      } catch { /* yt-navigate-finish remains available in a restricted sandbox. */ }
    }
  }
}

if (window.self === window.top && !/(^|\.)(gemini|bard)\.google\.com$/i.test(location.hostname)) {
  if (youtube) listenForCaptions(page);
  if (document.body) mount();
  else document.addEventListener('DOMContentLoaded', mount, { once: true });
}
