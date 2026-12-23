import { defineConfig } from 'vite';
import paquet from './package.json' with { type: 'json' };
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { VitePWA } from 'vite-plugin-pwa';

const politique = "default-src 'self'; connect-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'none'; form-action 'none'";

export default defineConfig({
  base: './',
  define: { __VERSION__: JSON.stringify(paquet.version) },
  plugins: [
    svelte(),
    {
      name: 'politique-de-securite',
      apply: 'build',
      transformIndexHtml: html => html.replace('<head>', '<head>\n  <meta http-equiv="Content-Security-Policy" content="' + politique + '">'),
    },
    VitePWA({
      registerType: 'prompt',
      manifest: {
        name: 'DueDate RH', short_name: 'DueDate RH', lang: 'fr', display: 'standalone',
        theme_color: '#1a6350', background_color: '#e9f0ee', start_url: './',
        icons: [
          { src: 'icones/icone-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icones/icone-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icones/icone-masquable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: { globPatterns: ['**/*.{html,css,js,woff2,svg,png}'] },
    }),
  ],
});
