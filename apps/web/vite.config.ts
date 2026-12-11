import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

const apiProxyTarget = process.env.API_PROXY_TARGET ?? 'http://localhost:3000';
const usePolling = process.env.WATCH_POLLING === 'true';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    strictPort: true,
    allowedHosts: ['.trycloudflare.com'],
    proxy: {
      '/api': {
        target: apiProxyTarget,
        // Adds X-Forwarded-For so the API's auth rate limiter sees the client IP.
        xfwd: true,
      },
    },
    watch: usePolling ? { usePolling: true, interval: 300 } : undefined,
  },
});
