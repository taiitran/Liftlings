import { defineConfig } from 'vite';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

function collectPrecacheFiles(rootDir, currentDir = rootDir, acc = []) {
  for (const entry of fs.readdirSync(currentDir, { withFileTypes: true })) {
    const abs = path.join(currentDir, entry.name);
    if (entry.isDirectory()) {
      collectPrecacheFiles(rootDir, abs, acc);
      continue;
    }
    const rel = path.relative(rootDir, abs).split(path.sep).join('/');
    if (rel === 'sw.js' || rel.endsWith('.map') || rel.startsWith('.')) continue;
    if (/\.(html|js|mjs|css|webmanifest|png|webp|svg|jpg|jpeg|ttf|woff2?|txt)$/i.test(rel)) {
      acc.push(rel);
    }
  }
  return acc.sort();
}

function liftlingsSwPlugin() {
  return {
    name: 'liftlings-sw-precache',
    apply: 'build',
    writeBundle(options) {
      const outDir = options.dir ? path.resolve(options.dir) : path.resolve('dist');
      const swPath = path.join(outDir, 'sw.js');
      if (!fs.existsSync(swPath)) return;

      const files = collectPrecacheFiles(outDir);
      const hash = crypto.createHash('sha256');
      for (const rel of files) {
        hash.update(rel);
        hash.update('\0');
        hash.update(fs.readFileSync(path.join(outDir, rel)));
        hash.update('\n');
      }
      const cacheVersion = hash.digest('hex').slice(0, 12);
      const precacheUrls = ['./', ...files.map(rel => './' + rel)];

      const rawSw = fs.readFileSync(swPath, 'utf8');
      const injected = rawSw
        .replace("'__LIFTLINGS_CACHE_VERSION__'", JSON.stringify(cacheVersion))
        .replace('__LIFTLINGS_PRECACHE_URLS__', JSON.stringify(precacheUrls, null, 2));

      fs.writeFileSync(swPath, injected, 'utf8');
    }
  };
}

export default defineConfig({
  base: './',
  plugins: [liftlingsSwPlugin()],
  build: {
    rolldownOptions: { output: { codeSplitting: { groups: [{ name: 'vendor', test: /[\\/]node_modules[\\/]/ }] } } },
    outDir: 'dist',
    emptyOutDir: true
  },
  server: {
    host: true,
    port: 5173
  }
});
