// Minimal static server for the suite: serves the repository root, so the app is at /viet-numbers/.
// (A service worker needs http, not file://.)
// For the update test, GET /__publish/<n> makes sw.js and app.js look like version <n> from then on.
const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '../..');
const PORT = Number(process.env.PORT || 4173);
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg' };

let published = null;
const asVersion = (file, body) => {
    if (published === null) return body;
    const name = path.basename(file), text = body.toString();
    if (name === 'sw.js') return text.replace(/viet-numbers-v\d+/, 'viet-numbers-v' + published);
    if (name === 'app.js') return text.replace(/const APP_VERSION = '\d+'/, `const APP_VERSION = '${published}'`);
    return body;
};

http.createServer((req, res) => {
    const pub = req.url.match(/^\/__publish\/(\d+)$/);
    if (pub) { published = pub[1]; res.writeHead(200).end('ok'); return; }
    let file = path.join(ROOT, decodeURIComponent(new URL(req.url, 'http://x').pathname));
    if (!file.startsWith(ROOT)) { res.writeHead(403).end(); return; }
    if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');
    fs.readFile(file, (err, body) => {
        if (err) { res.writeHead(404).end('Not found'); return; }
        res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
        res.end(asVersion(file, body));
    });
}).listen(PORT, () => console.log(`Serving ${ROOT} on http://localhost:${PORT}`));
