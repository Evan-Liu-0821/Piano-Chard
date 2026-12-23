import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig, type Plugin } from 'vite';

function sha256(content: string | Uint8Array): string {
  return createHash('sha256').update(content).digest('hex');
}

function publicFiles(directory: string, base = ''): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
    const path = base + entry.name;
    return entry.isDirectory() ? publicFiles(resolve(directory, entry.name), path + '/') : [path];
  });
}

function offlineShell(): Plugin {
  return {
    name: 'piano-offline-shell',
    apply: 'build',
    enforce: 'post',
    generateBundle(_options, bundle) {
      const files: Record<string, string> = {};
      for (const [path, asset] of Object.entries(bundle)) {
        files[path] = sha256(asset.type === 'chunk' ? asset.code : asset.source);
      }
      for (const path of publicFiles(resolve('public'))) {
        files[path] = sha256(readFileSync(resolve('public', path)));
      }
      if (!files['index.html']) throw new Error('Missing app shell in build');
      const template = readFileSync(resolve('src/pwa/service-worker.js'), 'utf8');
      const { version } = JSON.parse(readFileSync(resolve('package.json'), 'utf8')) as { version: string };
      const sortedFiles = Object.fromEntries(Object.entries(files).sort(([a], [b]) => a.localeCompare(b)));
      const build = version + '-' + sha256(JSON.stringify(sortedFiles) + template).slice(0, 16);
      const source = template.replace('__BUILD_ID__', JSON.stringify(build))
        .replace('__PRECACHE_FILES__', JSON.stringify(sortedFiles));
      this.emitFile({ type: 'asset', fileName: 'sw.js', source });
    },
  };
}

export default defineConfig({
  base: './',
  build: { target: 'safari15' },
  plugins: [offlineShell()],
});
