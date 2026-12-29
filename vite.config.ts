import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    host: '127.0.0.1',
    port: 5176,
    proxy: {
      '/api': 'http://127.0.0.1:5175',
      '/agent': 'http://127.0.0.1:5175',
      '/for-agent': 'http://127.0.0.1:5175',
      '/offbook-source.zip': 'http://127.0.0.1:5175',
      '/offbook-source.tar.gz': 'http://127.0.0.1:5175',
    },
  },
});
