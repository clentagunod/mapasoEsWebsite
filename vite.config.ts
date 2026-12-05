import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react()],
  // The Firebase chunk is large but only downloads on login and portal pages.
  build: { chunkSizeWarningLimit: 600 },
  server: {
    host: '0.0.0.0',
    port: 5173,
    allowedHosts: [
      '192.168.1.155'
    ],
    headers: { 'Cross-Origin-Opener-Policy': 'same-origin-allow-popups' },
  }
  
});
