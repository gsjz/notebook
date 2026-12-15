import layoutCss from './youtubeLayout.css?raw';

let style: HTMLStyleElement | undefined;
let resizeFrame = 0;
let previousLayout = '';

// YouTube measures captions and controls on window resize. Coalesce drag events.
function notifyPlayer() {
  if (resizeFrame) return;
  resizeFrame = requestAnimationFrame(() => {
    resizeFrame = 0;
    window.dispatchEvent(new Event('resize'));
  });
}

export function clearYouTubeLayout() {
  if (!style) return;
  style.remove();
  style = undefined;
  previousLayout = '';
  const root = document.documentElement;
  delete root.dataset.linkualYoutube;
  delete root.dataset.linkualDock;
  delete root.dataset.linkualCompact;
  root.style.removeProperty('--linkual-sidebar-width');
  root.style.removeProperty('--linkual-sidebar-height');
  notifyPlayer();
}

export function applyYouTubeLayout(layout: 'right' | 'bottom', size: number, shorts: boolean) {
  const root = document.documentElement;
  if (!size && !root.classList.contains('linkual-custom-fullscreen')) {
    clearYouTubeLayout();
    return;
  }

  const width = layout === 'right' ? size : 0;
  const height = layout === 'bottom' ? size : 0;
  const page = shorts ? 'shorts' : location.pathname.startsWith('/embed/') ? 'embed' : 'watch';
  const compact = page === 'watch' && width > 0 && window.innerWidth - width < 1080;
  const nextLayout = `${page}:${layout}:${size}:${compact}`;
  if (style?.isConnected && previousLayout === nextLayout) return;

  if (!style?.isConnected) {
    style = document.createElement('style');
    style.id = 'linkual-youtube-layout';
    style.textContent = layoutCss;
    document.head.append(style);
  }
  root.dataset.linkualYoutube = page;
  root.dataset.linkualDock = layout;
  root.dataset.linkualCompact = String(compact);
  root.style.setProperty('--linkual-sidebar-width', `${width}px`);
  root.style.setProperty('--linkual-sidebar-height', `${height}px`);
  previousLayout = nextLayout;
  notifyPlayer();
}
