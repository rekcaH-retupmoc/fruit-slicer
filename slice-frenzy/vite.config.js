import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    // Bind to 0.0.0.0 so the dev server is reachable from a phone on the same
    // Wi-Fi network, not just from localhost.
    host: true,
    port: 5173,
  },
});
