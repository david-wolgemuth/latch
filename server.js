import { createServer } from 'node:http';
import { readFile, readdir, mkdir, writeFile } from 'node:fs/promises';
import { createHash, randomUUID } from 'node:crypto';

const files = {
  '/': ['index.html', 'text/html; charset=utf-8'],
  '/style.css': ['style.css', 'text/css; charset=utf-8'],
  '/main.js': ['main.js', 'text/javascript; charset=utf-8'],
};
const port = Number(process.env.PORT || 8888);
const dev = process.argv.includes('--dev');
const saveDirectory = new URL('saved-configs/', import.meta.url);
const reloadScript = `<script>
let version;
async function check() {
  try {
    const response = await fetch('/__version', { cache: 'no-store' });
    if (!response.ok) return;
    const next = await response.text();
    if (version !== undefined && version !== next) location.reload();
    version = next;
  } catch { /* The server may be restarting. */ }
}
check();
setInterval(check, 1000);
</script>`;
function json(response, status, value) {
  response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }).end(JSON.stringify(value));
}

createServer(async (request, response) => {
  const path = new URL(request.url, 'http://localhost').pathname;
  try {
    if (path === '/save-config' && request.method === 'POST') {
      const origin = request.headers.origin;
      if (origin) {
        let originHost;
        try { originHost = new URL(origin).host; } catch { return json(response, 403, { error: 'Invalid origin' }); }
        if (originHost !== request.headers.host) return json(response, 403, { error: 'Origin does not match this server' });
      }
      if (!/^application\/json(?:\s*;|$)/i.test(request.headers['content-type'] || '')) return json(response, 415, { error: 'Expected JSON' });
      const chunks = [];
      let size = 0;
      for await (const chunk of request) {
        size += chunk.length;
        if (size > 2_000_000) return json(response, 413, { error: 'Configuration is too large' });
        chunks.push(chunk);
      }
      let config;
      try { config = JSON.parse(Buffer.concat(chunks).toString('utf8')); }
      catch { return json(response, 400, { error: 'Invalid JSON' }); }
      if (!config || typeof config !== 'object' || Array.isArray(config) || !config.settings || !config.level) {
        return json(response, 400, { error: 'Expected settings and level data' });
      }
      await mkdir(saveDirectory, { recursive: true });
      const stamp = new Date().toISOString().replace(/[:.]/g, '-');
      const filename = `${stamp}-${randomUUID()}.json`;
      await writeFile(new URL(filename, saveDirectory), `${JSON.stringify(config, null, 2)}\n`, { flag: 'wx' });
      return json(response, 201, { filename, path: `saved-configs/${filename}`, url: `/saved-configs/${filename}` });
    }
    if (path === '/save-config' && request.method === 'GET') {
      let entries = [];
      try { entries = (await readdir(saveDirectory)).filter(name => /^[\w-]+\.json$/.test(name)).sort().reverse(); }
      catch (error) { if (error.code !== 'ENOENT') throw error; }
      return json(response, 200, { files: entries.map(name => ({ filename: name, url: `/saved-configs/${name}` })) });
    }
    const savedMatch = /^\/saved-configs\/([\w-]+\.json)$/.exec(path);
    if (savedMatch && request.method === 'GET') {
      try {
        const data = await readFile(new URL(savedMatch[1], saveDirectory));
        return response.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }).end(data);
      } catch (error) {
        if (error.code === 'ENOENT') return json(response, 404, { error: 'Not found' });
        throw error;
      }
    }
    if (dev && path === '/__version') {
      const contents = await Promise.all(Object.values(files).map(([name]) => readFile(new URL(name, import.meta.url))));
      const hash = createHash('sha256');
      for (const content of contents) hash.update(content);
      return response.writeHead(200, { 'Content-Type': 'text/plain', 'Cache-Control': 'no-store' }).end(hash.digest('hex'));
    }
    const file = files[path];
    if (!file || request.method !== 'GET') {
      response.writeHead(404).end('Not found');
      return;
    }
    let content = await readFile(new URL(file[0], import.meta.url));
    if (dev && path === '/') content = content.toString().replace('</body>', `${reloadScript}</body>`);
    response.writeHead(200, { 'Content-Type': file[1], 'Cache-Control': 'no-store' }).end(content);
  } catch (error) {
    console.error('Latch request failed:', error.message);
    if (!response.headersSent) response.writeHead(500).end('Unable to handle request');
    else response.end();
  }
}).listen(port, '0.0.0.0', () => console.log(`Latch listening on http://0.0.0.0:${port}${dev ? ' (auto-reload enabled)' : ''}`));
