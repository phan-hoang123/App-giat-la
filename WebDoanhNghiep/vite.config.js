import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const apiProxyTarget = env.API_PROXY_TARGET || 'http://127.0.0.1:5001';
  const localProxyTarget = env.LOCAL_API_PROXY_TARGET || 'http://127.0.0.1:5001';
  const exposeLan = env.EXPOSE_LAN === 'true';

  return {
    plugins: [react(), tailwindcss()],
    server: {
      host: exposeLan ? true : '127.0.0.1',
      port: 5173,
      proxy: {
        '/api': {
          target: apiProxyTarget,
          changeOrigin: true,
        },
        '/local-api': {
          target: localProxyTarget,
          changeOrigin: true,
          rewrite: (path) => path.replace(/^\/local-api/, '/api'),
        },
      },
    },
    preview: {
      host: exposeLan ? true : '127.0.0.1',
      port: 4173,
    },
    esbuild: mode === 'production' ? { drop: ['console', 'debugger'] } : undefined,
    build: {
      sourcemap: false,
      chunkSizeWarningLimit: 900,
    },
  };
});