import { fileURLToPath } from 'node:url'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// The design system showcase (src/showcase/): a separate static site built from the
// website's own components, tokens and fonts, with made-up demo data. It has no
// backend, no sign-in and no service worker, and nothing of it goes into the website's
// build. Development: npm run showcase (http://localhost:5174);
// build: npm run showcase:build (into dist-showcase/).

export default defineConfig({
  root: fileURLToPath(new URL('./showcase', import.meta.url)),
  // Relative addresses, so the build works from any folder or subdomain.
  base: './',
  publicDir: false,
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  server: {
    port: 5174,
    strictPort: true,
    // The colours page reads design/tokens.json from the repository root.
    fs: { allow: [fileURLToPath(new URL('..', import.meta.url))] },
  },
  preview: { port: 4174, strictPort: true },
  build: {
    outDir: fileURLToPath(new URL('./dist-showcase', import.meta.url)),
    emptyOutDir: true,
    // One script for the whole showcase: a reference for people designing and
    // building LifeBase, not a page opened on a phone in a gym, so it is not split.
    chunkSizeWarningLimit: 1000,
  },
})
