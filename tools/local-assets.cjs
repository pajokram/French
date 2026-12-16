const { readFile, readdir } = require('node:fs/promises');
const { join } = require('node:path');
const { licenseText } = require('./web-assets.cjs');

const publicRoot = join(__dirname, '../public');
const isDrawing = (name) => /^[^.\\/\x00-\x1f][^\\/\x00-\x1f]*\.(svg|png)$/i.test(name);

async function asset(path) {
  if (path === '/3rdpartylicenses.txt') {
    return ['text/plain; charset=utf-8', Buffer.from(licenseText())];
  }
  if (path === '/sounds/index.json') {
    const entries = await readdir(join(publicRoot, 'sounds'), { withFileTypes: true });
    const files = entries
      .filter((entry) => entry.isFile() && /^(?:term_)?(?:fr|de)\d+\.mp3$/.test(entry.name))
      .map((entry) => entry.name);
    return ['application/json', Buffer.from(JSON.stringify(files))];
  }
  if (path === '/illustrations/index.json') {
    const entries = await readdir(join(publicRoot, 'illustrations'), { withFileTypes: true });
    const files = entries
      .filter((entry) => entry.isFile() && isDrawing(entry.name))
      .map((entry) => entry.name)
      .sort((a, b) => a.localeCompare(b, 'de', { numeric: true }));
    return ['application/json', Buffer.from(JSON.stringify(files))];
  }
  if (path.startsWith('/illustrations/')) {
    const name = path.slice('/illustrations/'.length);
    if (!isDrawing(name)) return;
    const type = /\.svg$/i.test(name) ? 'image/svg+xml' : 'image/png';
    return [type, await readFile(join(publicRoot, path))];
  }
  if (/^\/(data\/[a-z_]+\.csv|sounds\/(?:term_)?(?:fr|de)\d+\.mp3)$/.test(path)) {
    const type = path.endsWith('.csv') ? 'text/csv; charset=utf-8' : 'audio/mpeg';
    return [type, await readFile(join(publicRoot, path))];
  }
}

// Read mutable files directly from disk so editing the course never triggers an Angular reload.
module.exports = {
  '^/((data|sounds|illustrations)/|3rdpartylicenses\\.txt$)': {
    async bypass(request, response) {
      if (!['GET', 'HEAD'].includes(request.method)) return false;
      try {
        const result = await asset(decodeURIComponent(request.url.split('?')[0]));
        if (!result) return false;
        const [type, bytes] = result;
        if (type === 'image/svg+xml') {
          response.setHeader(
            'Content-Security-Policy',
            "sandbox; default-src 'none'; style-src 'unsafe-inline'",
          );
        }
        response.setHeader('Content-Type', type);
        response.setHeader('Content-Length', bytes.length);
        response.setHeader('Cache-Control', 'no-store');
        response.end(request.method === 'HEAD' ? undefined : bytes);
        return request.url;
      } catch (error) {
        if (error.code === 'ENOENT' || error instanceof URIError) return false;
        throw error;
      }
    },
  },
};
