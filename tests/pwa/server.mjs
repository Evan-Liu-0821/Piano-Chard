// Production-only test fixture. Serve dist at root and nested deployment paths.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { resolve, extname, sep } from 'node:path';

const root = resolve('dist');
const mime = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.png': 'image/png',
  '.webmanifest': 'application/manifest+json',
};
let update = false;
let offline = false;
let broken = true;

const server = createServer(async (request, response) => {
  const url = new URL(request.url, 'http://127.0.0.1:4174');
  if (request.method === 'POST' && url.pathname === '/__test/update') {
    update = !update;
    response.writeHead(204).end();
    return;
  }
  if (request.method === 'POST' && url.pathname === '/__test/offline') {
    offline = !offline;
    response.writeHead(204).end();
    return;
  }
  if (request.method === 'POST' && url.pathname === '/__test/repair') {
    broken = false;
    response.writeHead(204).end();
    return;
  }
  if (offline && url.pathname.startsWith('/offline/')) {
    request.socket.destroy();
    return;
  }
  if (url.pathname === '/__test/network') {
    response.writeHead(200, { 'Cache-Control': 'no-store' }).end('network');
    return;
  }
  try {
    const scope = url.pathname.startsWith('/trainer/') ? '/trainer/'
      : url.pathname.startsWith('/update/') ? '/update/'
      : url.pathname.startsWith('/offline/') ? '/offline/'
      : url.pathname.startsWith('/broken/') ? '/broken/' : '/';
    const relative = decodeURIComponent(url.pathname.slice(scope.length)) || 'index.html';
    const path = resolve(root, relative);
    if (!path.startsWith(root + sep)) {
      response.writeHead(403).end();
      return;
    }
    let body = await readFile(path);
    if (scope === '/broken/' && broken && relative === 'icons/icon-192.png') body = Buffer.concat([body, Buffer.from('invalid-build')]);
    if (scope === '/update/' && update && relative === 'sw.js') {
      // A distinct installed worker with the same verified assets, for lifecycle tests.
      body = Buffer.from(body.toString().replace(/const BUILD_ID = "([^"]+)";/, 'const BUILD_ID = "$1-update";'));
    }
    response.writeHead(200, {
      'Content-Type': mime[extname(path)] ?? 'application/octet-stream',
      'Cache-Control': 'no-store',
    }).end(body);
  } catch {
    response.writeHead(404).end();
  }
});
server.listen(4174, '127.0.0.1');
