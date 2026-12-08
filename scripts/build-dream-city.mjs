import { build } from 'vite';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { readFile, writeFile } from 'node:fs/promises';

const projectDir = fileURLToPath(new URL('..', import.meta.url));

// Export a single browser bundle so the game can be served by GitHub Pages
// from either the source branch or the site artifact, and played offline.
await build({
  root: projectDir,
  configFile: false,
  publicDir: false,
  define: { 'process.env.NODE_ENV': JSON.stringify('production') },
  build: {
    target: 'es2022',
    outDir: 'public/dream-city',
    emptyOutDir: false,
    lib: {
      entry: 'src/dream-city/app.tsx',
      name: 'DreamCity',
      formats: ['iife'],
      fileName: () => 'play.js',
      cssFileName: 'play'
    }
  }
});

const licenses = await Promise.all([
  ['phaser', 'LICENSE.md'],
  ['eventemitter3', 'LICENSE'],
  ['react', 'LICENSE'],
  ['react-dom', 'LICENSE'],
  ['scheduler', 'LICENSE'],
].map(async ([dependency, license]) => {
  const notice = await readFile(join(projectDir, 'node_modules', dependency, license), 'utf8');
  return dependency + '\n\n' + notice.trim();
}));
await writeFile(join(projectDir, 'public/dream-city/licenses.txt'), licenses.join('\n\n--------------------\n\n') + '\n');
