import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';

const files = {
  '/': ['index.html', 'text/html; charset=utf-8'],
  '/style.css': ['style.css', 'text/css; charset=utf-8'],
  '/main.js': ['main.js', 'text/javascript; charset=utf-8'],
};
const port = Number(process.env.PORT || 8888);
const dev = process.argv.includes('--dev');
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

createServer(async (request, response) => {
  const path = new URL(request.url, 'http://localhost').pathname;
  try {
    if (dev && path === '/__version') {
      const contents = await Promise.all(Object.values(files).map(([name]) => readFile(new URL(name, import.meta.url))));
      const hash = createHash('sha256');
      for (const content of contents) hash.update(content);
      response.writeHead(200, { 'Content-Type': 'text/plain', 'Cache-Control': 'no-store' }).end(hash.digest('hex'));
      return;
    }
    const file = files[path];
    if (!file) {
      response.writeHead(404).end('Not found');
      return;
    }
    let content = await readFile(new URL(file[0], import.meta.url));
    if (dev && path === '/') content = content.toString().replace('</body>', `${reloadScript}</body>`);
    response.writeHead(200, { 'Content-Type': file[1], 'Cache-Control': 'no-store' }).end(content);
  } catch {
    response.writeHead(500).end('Unable to read file');
  }
}).listen(port, '0.0.0.0', () => console.log(`Latch listening on http://0.0.0.0:${port}${dev ? ' (auto-reload enabled)' : ''}`));
