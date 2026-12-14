const { readFile } = require('node:fs/promises');
const { join } = require('node:path');

// Serve mutable course files directly from disk. Angular watches only source files,
// and the learner app still works without starting the Python editor server.
module.exports = {
  '^/(data|sounds)/': {
    async bypass(request, response) {
      const file = request.url.split('?')[0];
      if (!/^\/(data\/[a-z_]+\.csv|sounds\/(?:term_)?(?:fr|de)\d+\.mp3)$/.test(file)) return false;
      if (!['GET', 'HEAD'].includes(request.method)) return false;
      try {
        const bytes = await readFile(join(__dirname, '../public', file));
        response.setHeader(
          'Content-Type',
          file.endsWith('.csv') ? 'text/csv; charset=utf-8' : 'audio/mpeg',
        );
        response.setHeader('Content-Length', bytes.length);
        response.setHeader('Cache-Control', 'no-store');
        response.end(request.method === 'HEAD' ? undefined : bytes);
        return request.url;
      } catch (error) {
        if (error.code === 'ENOENT') return false;
        throw error;
      }
    },
  },
};
