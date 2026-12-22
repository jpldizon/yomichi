import { defineConfig } from 'vite';
// __BUILD__ is stamped on data-file URLs so a phone never keeps an old manifest after a deploy
export default defineConfig({ base: './', define: { __BUILD__: JSON.stringify(Date.now().toString(36)) }, build: { outDir: 'dist', assetsInlineLimit: 0, chunkSizeWarningLimit: 2000 } });
