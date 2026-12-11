import { defineConfig, type Plugin } from 'vite';
import fs from 'fs';
import path from 'path';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';

import { renderAllRoutePages } from './src/utils/seoPageHtml';

/**
 * After the build, write one HTML file per page route (own title, description,
 * canonical URL) plus `404.html`. nginx serves these files directly.
 * [Corpus: system-spec §Page URLs]
 */
function seoRoutePages(): Plugin {
  let outDir = '';
  return {
    name: 'seo-route-pages',
    apply: 'build',
    configResolved(config) {
      outDir = path.resolve(config.root, config.build.outDir);
    },
    closeBundle() {
      const shell = fs.readFileSync(path.join(outDir, 'index.html'), 'utf8');
      for (const page of renderAllRoutePages(shell)) {
        const target = path.join(outDir, page.file);
        fs.mkdirSync(path.dirname(target), { recursive: true });
        fs.writeFileSync(target, page.html);
      }
    },
  };
}

export default defineConfig({
  plugins: [
    // The React and Tailwind plugins are both required for Make, even if
    // Tailwind is not being actively used – do not remove them
    react(),
    tailwindcss(),
    seoRoutePages(),
  ],
  resolve: {
    alias: {
      // Alias @ to the src directory
      '@': path.resolve(__dirname, './src'),
      '/utils': path.resolve(__dirname, './src/utils'),
    },
  },
  server: {
    watch: {
      // Ignore watching these directories to reduce file watcher usage
      ignored: [
        '**/node_modules/**',
        '**/dist/**',
        '**/templates/**',
        '**/guidelines/**',
        '**/*.md',
        '**/supabase/.temp/**',
        '**/test-results/**',
        '**/playwright-report/**',
        '**/coverage/**',
      ],
    },
  },
});
