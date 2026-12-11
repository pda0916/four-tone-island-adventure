import { defineConfig } from 'vite';

export default defineConfig({
  base: '/four-tone-island-adventure/',
  build: {
    target: 'es2022',
    sourcemap: false,
    rollupOptions: { input: ['index.html', 'tone.html', 'math.html', 'dream-city.html', 'horde.html', 'multiplication.html', 'brawl.html'] },
  },
});
