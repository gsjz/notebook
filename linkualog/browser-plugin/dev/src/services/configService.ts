import { GM_getValue, GM_setValue, GM_deleteValue } from '$';
import { DEFAULTS } from '../constants/defaults';

type LayoutKey = 'sidebar_width' | 'sidebar_height' | 'layout_position' | 'panel_collapsed';
const layoutKeys: LayoutKey[] = ['sidebar_width', 'sidebar_height', 'layout_position', 'panel_collapsed'];

function read(key: string) {
  const name = 'linkual_' + key;
  try {
    if (typeof GM_getValue !== 'undefined') {
      const val = GM_getValue(name);
      if (val != null) return String(val);
      // In a userscript, never pair a stored credential with an endpoint supplied by the page.
      if (key === 'api_key' || key === 'api_url' || key === 'lan_sync_url') return null;
    }
    return localStorage.getItem(name);
  } catch { return null; }
}

function write(key: string, value: string) {
  const name = 'linkual_' + key;
  try {
    if (typeof GM_setValue !== 'undefined') {
      GM_setValue(name, value);
      // Older releases mirrored all settings, including API keys, into page storage.
      localStorage.removeItem(name);
    } else {
      localStorage.setItem(name, value);
    }
  } catch { /* Storage may be unavailable on a restricted page. */ }
}

export const ConfigService = {
  get(key: keyof typeof DEFAULTS) {
    return read(key) ?? DEFAULTS[key];
  },
  set(key: keyof typeof DEFAULTS, value: string) {
    write(key, value);
  },
  layout(key: LayoutKey, platform: string) {
    return read(key + '_' + platform) || this.get(key);
  },
  setLayout(key: LayoutKey, platform: string, value: string) {
    write(key + '_' + platform, value);
  },
  reset() {
    const keys = Object.keys(DEFAULTS);
    for (const platform of ['YouTube', 'YouTube Shorts (Manual CC)', 'Universal']) {
      keys.push(...layoutKeys.map(key => key + '_' + platform));
    }
    for (const key of keys) {
      try { localStorage.removeItem('linkual_' + key); } catch {}
      try { GM_deleteValue?.('linkual_' + key); } catch {}
    }
  }
};
