import { defineConfig } from 'vite';
export default defineConfig({
  root: 'src/renderer',
  base: './',
  build: { outDir: '../../out/ui', emptyOutDir: true, target: 'es2023' },
});
