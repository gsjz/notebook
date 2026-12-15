import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import monkey from 'vite-plugin-monkey';

const USER_SCRIPT_VERSION = '0.1.0';
const USER_SCRIPT_URL = 'https://raw.githubusercontent.com/gsjz/notebook/main/linkualog/browser-plugin/user/linkualog.user.js';

export default defineConfig({
  define: {
    __LINKUAL_VERSION__: JSON.stringify(USER_SCRIPT_VERSION),
    __LINKUAL_UPDATE_URL__: JSON.stringify(USER_SCRIPT_URL),
  },
  plugins: [
    react(),
    monkey({
      entry: 'src/apps/main.tsx',
      userscript: {
        name: 'Linkual Log',
        version: USER_SCRIPT_VERSION,
        updateURL: USER_SCRIPT_URL,
        downloadURL: USER_SCRIPT_URL,
        author: 'Sergio Gao',
        icon: 'https://raw.githubusercontent.com/gsjz/notebook/main/linkualog/logo.svg',
        'run-at': 'document-start',
        noframes: true,
        namespace: 'npm/vite-plugin-monkey',
        match: [
          '*://*/*',
        ],
        exclude: [
          '*://gemini.google.com/*',
          '*://*.gemini.google.com/*',
          '*://bard.google.com/*',
          '*://*.bard.google.com/*',
        ],
        grant: [
          'GM_xmlhttpRequest', 
          'GM_getValue', 
          'GM_setValue',
          'unsafeWindow'
        ],
        connect: ['*']
      },
    }),
  ],
});
