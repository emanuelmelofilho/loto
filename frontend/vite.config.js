import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 3000,
    host: true,

    allowedHosts: ["www.simulab.com.br", "simulab.com.br"],

    proxy: {
      '/desdobramentos': {
        target: 'http://lotofacil-backend:5000',
        changeOrigin: true,
        rewrite: path => path.replace(/^\/desdobramentos/, '/desdobramentos')
      },
      '/api': {
        target: 'http://lotofacil-backend:5000',
        changeOrigin: true,
        // Repassa o IP do cliente para o limite de tentativas de login/cadastro.
        xfwd: true,
        rewrite: path => path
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
      '/debug': {
        target: 'http://lotofacil-backend:5000',
        changeOrigin: true
      },
      '/sincronizar-resultados': {
        target: 'http://lotofacil-backend:5000',
        changeOrigin: true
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
