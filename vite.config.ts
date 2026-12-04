import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: { port: 5183 },
  optimizeDeps: { include: ['mediabunny', '@mediabunny/mp3-encoder', 'gifenc', 'yaml', 'sql-formatter', '@pdf-lib/fontkit', 'pdf-lib', 'fflate'] },
  build: {
    rollupOptions: {
      output: {
        assetFileNames: (asset) =>
          (asset.names?.[0] ?? '').endsWith('.mjs') ? 'assets/[name]-[hash].js' : 'assets/[name]-[hash][extname]',
      },
    },
  },
});
