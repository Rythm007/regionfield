// A small static server for the built site (website/_site), laid out as GitHub Pages serves it:
// the site lives under /regionfield/, a folder serves its index.html, and an unknown address
// gets 404.html with status 404. Pages can then fetch their own files as they do online.
// Run it on its own to look at the site: node website/tests/serve.cjs  (PORT=5174 by default)
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..', '_site');
const BASE = '/regionfield/';
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
};

function send(res, status, file) {
  fs.readFile(file, (err, body) => {
    if (err) return res.writeHead(404, { 'content-type': 'text/plain' }).end('not found');
    res.writeHead(status, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream' });
    res.end(body);
  });
}

function serve(port = 0) {
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://x');
    if (url.pathname === '/' || url.pathname === BASE.slice(0, -1)) return res.writeHead(302, { location: BASE }).end();
    if (!url.pathname.startsWith(BASE)) return send(res, 404, path.join(ROOT, '404.html'));
    let file;
    try {
      file = path.normalize(path.join(ROOT, decodeURIComponent(url.pathname.slice(BASE.length))));
    } catch {
      return send(res, 400, path.join(ROOT, '404.html'));
    }
    if (file !== ROOT && !file.startsWith(ROOT + path.sep)) return res.writeHead(403).end();
    if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');
    if (!fs.existsSync(file)) return send(res, 404, path.join(ROOT, '404.html'));
    send(res, 200, file);
  });
  return new Promise((resolve) =>
    server.listen(port, '127.0.0.1', () => resolve({ server, base: `http://127.0.0.1:${server.address().port}${BASE}` })),
  );
}

module.exports = { serve, ROOT, BASE };

if (require.main === module)
  serve(Number(process.env.PORT) || 5174).then(({ base }) => console.log(`Site: ${base}\nStop with Ctrl+C.`));
