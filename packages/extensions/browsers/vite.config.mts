import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { defineConfig } from 'vite';

const ENTRY = process.env.ENTRY ?? 'ui';
const ROOT = fileURLToPath(new URL('.', import.meta.url));
const OUT = resolve(ROOT, '.build');

const lib = (entry: string, name: string) => ({
  build: {
    outDir: resolve(OUT, ENTRY),
    emptyOutDir: true,
    publicDir: false,
    lib: { entry: resolve(ROOT, entry), formats: ['iife' as const], name },
    rollupOptions: { output: { entryFileNames: 'index.js' } },
  },
});

export default defineConfig(() => {
  if (ENTRY === 'content')
    return lib('src/content/index.ts', 'ChessComCompanionContent');
  if (ENTRY === 'background')
    return lib('src/background/index.ts', 'ChessComCompanionBackground');
  return {
    build: {
      outDir: resolve(OUT, 'ui'),
      emptyOutDir: true,
      rollupOptions: {
        input: {
          options: resolve(ROOT, 'options.html'),
        },
      },
    },
  };
});
