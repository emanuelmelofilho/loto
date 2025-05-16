import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 3000,
    host: true,
    proxy: {
      '/desdobramentos'   : 'http://lotofacil-backend:5000',
      '/estatisticas'     : 'http://lotofacil-backend:5000',
      '/upload-resultados': 'http://lotofacil-backend:5000'
    },
    fs: {
      strict: false
    },
    historyApiFallback: true // ✅ Adicione esta linha!
  }
});