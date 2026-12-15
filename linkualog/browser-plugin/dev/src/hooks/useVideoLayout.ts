import { useLayoutEffect, useRef, useState, type PointerEvent } from 'react';
import { applyYouTubeLayout, clearYouTubeLayout } from '../adapters/youtubeLayout';
import type { YouTubeAdapter } from '../adapters/YouTubeAdapter';
import { ConfigService } from '../services/configService';

const FULLSCREEN = 'linkual-custom-fullscreen';
const layoutKey = { right: 'sidebar_width', bottom: 'sidebar_height' } as const;
type Dock = keyof typeof layoutKey;

function viewport() {
  return {
    width: Math.round(window.visualViewport?.width || innerWidth),
    height: Math.round(window.visualViewport?.height || innerHeight),
    native: Boolean(document.fullscreenElement || (document as Document & { webkitFullscreenElement?: Element }).webkitFullscreenElement),
  };
}

function settings(platform: string) {
  return {
    dock: ConfigService.layout('layout_position', platform) === 'bottom' ? 'bottom' : 'right',
    right: Number(ConfigService.layout('sidebar_width', platform)) || 380,
    bottom: Number(ConfigService.layout('sidebar_height', platform)) || 310,
    collapsed: ConfigService.layout('panel_collapsed', platform) === 'true',
    canExpand: ConfigService.get('mobile_fullscreen_mode') !== 'off',
  };
}

export function useVideoLayout(adapter: YouTubeAdapter, revision: number) {
  const platform = adapter.platformName;
  const [config, setConfig] = useState(() => settings(platform));
  const [frame, setFrame] = useState(viewport);
  const [full, setFull] = useState(false);
  const drag = useRef<{ start: number; size: number } | null>(null);
  const narrow = frame.width < 760 && frame.height > 460 || frame.width < 600;
  const dock: Dock = narrow || config.dock === 'bottom' ? 'bottom' : 'right';
  const side = dock === 'right';
  const max = Math.floor(side ? frame.width * 0.49 : frame.height * 0.58);
  const clamp = (v: number) => Math.min(max, Math.max(side ? 280 : 164, Math.round(v)));
  const size = clamp(config[dock]);

  useLayoutEffect(() => {
    const next = settings(platform);
    setConfig(next);
    if (!next.canExpand) setFull(false);
  }, [platform, revision]);

  useLayoutEffect(() => {
    const resize = () => {
      const next = viewport();
      if (next.native) setFull(false);
      setFrame(prev => prev.width === next.width && prev.height === next.height && prev.native === next.native ? prev : next);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !event.defaultPrevented) setFull(false);
    };
    window.addEventListener('resize', resize);
    window.visualViewport?.addEventListener('resize', resize);
    document.addEventListener('fullscreenchange', resize);
    document.addEventListener('webkitfullscreenchange', resize);
    window.addEventListener('keydown', escape);
    return () => {
      window.removeEventListener('resize', resize);
      window.visualViewport?.removeEventListener('resize', resize);
      document.removeEventListener('fullscreenchange', resize);
      document.removeEventListener('webkitfullscreenchange', resize);
      window.removeEventListener('keydown', escape);
      document.documentElement.classList.remove(FULLSCREEN);
      clearYouTubeLayout();
    };
  }, []);

  useLayoutEffect(() => {
    const changed = document.documentElement.classList.contains(FULLSCREEN) !== full;
    document.documentElement.classList.toggle(FULLSCREEN, full);
    applyYouTubeLayout(dock, config.collapsed ? 0 : size, adapter.page.shorts);
    if (changed) window.dispatchEvent(new Event('resize'));
  }, [adapter, frame, full, dock, config.collapsed, size]);

  const resizeTo = (value: number, save: boolean) => {
    const nextSize = clamp(value);
    if (save) ConfigService.setLayout(layoutKey[dock], platform, String(nextSize));
    setConfig(c => ({ ...c, [dock]: nextSize }));
  };
  const point = (event: PointerEvent) => side ? event.clientX : event.clientY;
  const move = (event: PointerEvent, end = false) => {
    if (!drag.current || !event.currentTarget.hasPointerCapture(event.pointerId)) return;
    resizeTo(drag.current.size + drag.current.start - point(event), end);
    if (end) drag.current = null;
  };
  return {
    size, dock, narrow, full, collapsed: config.collapsed, canExpand: !frame.native && config.canExpand,
    toggleFull: () => setFull(!full),
    toggleDock: () => {
      const next = side ? 'bottom' : 'right';
      ConfigService.setLayout('layout_position', platform, next);
      setConfig({ ...config, dock: next });
    },
    toggleCollapsed: () => {
      if (full) setFull(false);
      ConfigService.setLayout('panel_collapsed', platform, String(!config.collapsed));
      setConfig({ ...config, collapsed: !config.collapsed });
    },
    resizeProps: {
      onPointerDown(event: PointerEvent) {
        if (event.button !== 0) return;
        event.preventDefault();
        drag.current = { start: point(event), size };
        event.currentTarget.setPointerCapture(event.pointerId);
      },
      onPointerMove(event: PointerEvent) { move(event); },
      onPointerUp(event: PointerEvent) { move(event, true); },
      onLostPointerCapture() { drag.current = null; },
      onKeyDown(event: React.KeyboardEvent) {
        const increase = side ? 'ArrowLeft' : 'ArrowUp';
        const decrease = side ? 'ArrowRight' : 'ArrowDown';
        if (event.key !== increase && event.key !== decrease) return;
        event.preventDefault();
        resizeTo(size + (event.key === increase ? 16 : -16), true);
      },
    },
  };
}
