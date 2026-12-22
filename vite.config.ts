import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      manifest: {
        name: 'Sync Timer',
        short_name: 'SyncTimer',
        display: 'standalone',
        theme_color: '#111827',
        background_color: '#111827',
        icons: [],
      },
    }),
  ],
});
