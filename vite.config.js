// Tek yapılandırma:
//   npm run build            → tüm sayfalar (yolcu, surucu, yonetim, takip, deneme, yasal) dist/web klasörüne (Firebase Hosting)
//   APP=yolcu npm run build  → yalnızca yolcu uygulaması dist/yolcu klasörüne (iPhone/Android paketi için)
import { defineConfig } from 'vite';
import { resolve, dirname } from 'node:path';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const kok = dirname(fileURLToPath(import.meta.url));
const app = process.env.APP;
const sayfalar = ['yolcu', 'surucu', 'yonetim', 'takip', 'deneme', 'yasal'].filter(s => existsSync(resolve(kok, s, 'index.html')));
const girdi = Object.fromEntries(sayfalar.map(s => [s, resolve(kok, s, 'index.html')]));
if (existsSync(resolve(kok, 'index.html'))) girdi.ana = resolve(kok, 'index.html');

export default defineConfig(app ? {
  root: resolve(kok, app),
  base: './',
  envDir: kok,
  publicDir: resolve(kok, 'public'),
  build: { outDir: resolve(kok, 'dist', app), emptyOutDir: true, target: 'es2022' },
  server: { fs: { allow: [kok] } }
} : {
  base: './',
  publicDir: resolve(kok, 'public'),
  build: { outDir: resolve(kok, 'dist', 'web'), emptyOutDir: true, target: 'es2022', rollupOptions: { input: girdi } },
  server: { fs: { allow: [kok] } }
});
