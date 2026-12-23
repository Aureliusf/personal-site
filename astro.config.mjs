import { defineConfig } from 'astro/config';
import mermaid from 'astro-mermaid';
import resume from './scripts/resume/integration.mjs';

export default defineConfig({
  site: 'https://aurelioflorez.com',
  integrations: [
    resume(),
    // Diagrams take their colours from global.css, so one render works in both themes.
    mermaid({
      theme: 'base',
      autoTheme: false,
      mermaidConfig: { fontFamily: "'Reddit Sans Variable', system-ui, sans-serif", flowchart: { curve: 'basis', padding: 14 } },
    }),
  ],
  markdown: {
    // Token colours are the --astro-code-* variables in global.css.
    shikiConfig: { theme: 'css-variables' },
  },
  image: {
    service: {
      entrypoint: 'astro/assets/services/sharp',
      config: {
        quality: 80,
        format: 'webp',
      },
    },
  },
  build: {
    inlineStylesheets: 'auto',
    assets: '_assets',
  },
  vite: {
    build: {
      cssCodeSplit: true,
    },
  },
});
