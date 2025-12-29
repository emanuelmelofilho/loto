import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 3000,
    host: true,

    allowedHosts: ["www.appyah.com.br", "appyah.com.br"],

    proxy: {
      '/desdobramentos': {
        target: 'http://lotofacil-backend:5000',
        changeOrigin: true,
        rewrite: path => path.replace(/^\/desdobramentos/, '/desdobramentos')
      },
      '/estatisticas': {
        target: 'http://lotofacil-backend:5000',
        changeOrigin: true,
        rewrite: path => path.replace(/^\/estatisticas/, '/estatisticas')
      },
      '/upload-resultados': {
        target: 'http://lotofacil-backend:5000',
        changeOrigin: true,
        rewrite: path => path.replace(/^\/upload-resultados/, '/upload-resultados')
      },
      '/melhores-combinacoes': {
        target: 'http://lotofacil-backend:5000',
        changeOrigin: true,
        rewrite: path => path.replace(/^\/melhores-combinacoes/, '/melhores-combinacoes')
      },
      '/simulador': {
        target: 'http://lotofacil-backend:5000',
        changeOrigin: true,
        rewrite: path => path.replace(/^\/simulador/, '/simulador')
      }
    },
    fs: {
      strict: false
    },
    historyApiFallback: true 
  }
});
