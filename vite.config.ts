import { cpSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { defineConfig } from 'vite';

export default defineConfig({
  base: '/four-tone-island-adventure/',
  // Keep the same public sharing URLs for both branch Pages and the Vite build.
  plugins: [{
    name: 'share-materials',
    apply: 'build',
    writeBundle({ dir }) {
      if (!dir) return;
      for (const path of ['share', 'sitemap.xml', 'b450da00c9214024af8115e71da9ec37.txt']) {
        cpSync(path, join(dir, path), { recursive: true });
      }
      const html = join(dir, 'share/index.html');
      writeFileSync(html, readFileSync(html, 'utf8').replaceAll('../public/assets/', '../assets/'));
    }
  }],
  build: {
    target: 'es2022',
    sourcemap: false,
    rollupOptions: { input: ['index.html', 'tone.html', 'math.html', 'dream-city.html', 'horde.html', 'multiplication.html', 'brawl.html','starband.html'] },
  },
});
