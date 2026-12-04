const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { initDb, createQuoteRepository } = require('./src/db');
const { fetchRandomQuote } = require('./src/quoteService');

const PUBLIC_DIR = path.join(__dirname, 'public');
const DEFAULT_DB_PATH = process.env.DB_PATH || path.join(__dirname, 'data', 'quotes.db');
const DEFAULT_PORT = Number(process.env.PORT) || 3000;

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
};

function sendJson(res, statusCode, data) {
  const body = JSON.stringify(data);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

async function readJsonBody(req) {
  const chunks = [];
  let totalBytes = 0;
  const maxBytes = 64 * 1024;

  for await (const chunk of req) {
    totalBytes += chunk.length;
    if (totalBytes > maxBytes) {
      const err = new Error('Request payload too large');
      err.statusCode = 413;
      throw err;
    }
    chunks.push(chunk);
  }

  const raw = Buffer.concat(chunks).toString('utf8').trim();
  if (!raw) return {};

  try {
    return JSON.parse(raw);
  } catch {
    const err = new Error('Invalid JSON body');
    err.statusCode = 400;
    throw err;
  }
}

function serveStaticFile(reqPath, res) {
  const cleanPath = reqPath === '/' ? '/index.html' : reqPath;
  const resolved = path.resolve(PUBLIC_DIR, `.${cleanPath}`);
  if (!resolved.startsWith(PUBLIC_DIR + path.sep) && resolved !== path.join(PUBLIC_DIR, 'index.html')) {
    sendJson(res, 403, { error: 'Forbidden' });
    return;
  }

  fs.readFile(resolved, (err, content) => {
    if (err) {
      if (err.code === 'ENOENT') {
        sendJson(res, 404, { error: 'Not found' });
        return;
      }
      sendJson(res, 500, { error: 'Failed to read static asset' });
      return;
    }

    const ext = path.extname(resolved).toLowerCase();
    res.writeHead(200, {
      'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
      'Content-Length': content.length,
    });
    res.end(content);
  });
}

function parsePositiveId(rawId) {
  const id = Number(rawId);
  if (!Number.isInteger(id) || id <= 0) return null;
  return id;
}

/**
 * Builds an HTTP server wired to SQLite storage and the external quote service.
 */
function createAppServer({ dbPath = DEFAULT_DB_PATH, fetchImpl = fetch, timeoutMs } = {}) {
  const db = initDb(dbPath);
  const repo = createQuoteRepository(db);

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
    const pathname = url.pathname;
    const method = (req.method || 'GET').toUpperCase();

    try {
      if (pathname === '/api/health' && method === 'GET') {
        sendJson(res, 200, { status: 'ok', database: 'sqlite', timestamp: new Date().toISOString() });
        return;
      }

      if (pathname === '/api/quotes/fetch' && method === 'POST') {
        const body = await readJsonBody(req);
        const provider = typeof body.provider === 'string' ? body.provider : 'auto';
        const fetched = await fetchRandomQuote({ provider, fetchImpl, timeoutMs });
        const savedQuote = repo.insertQuote(fetched);
        sendJson(res, 201, {
          quote: savedQuote,
          stats: repo.getStats(),
        });
        return;
      }

      if (pathname === '/api/quotes' && method === 'GET') {
        const search = url.searchParams.get('search') || '';
        const favoritesOnly = url.searchParams.get('favorites') === 'true';
        const limit = url.searchParams.get('limit') || '100';
        const offset = url.searchParams.get('offset') || '0';
        const result = repo.listQuotes({ search, favoritesOnly, limit, offset });
        sendJson(res, 200, {
          quotes: result.quotes,
          total: result.total,
          stats: repo.getStats(),
        });
        return;
      }

      if (pathname === '/api/quotes' && method === 'DELETE') {
        const deletedCount = repo.clearHistory();
        sendJson(res, 200, {
          cleared: true,
          deletedCount,
          stats: repo.getStats(),
        });
        return;
      }

      const favMatch = pathname.match(/^\/api\/quotes\/([^/]+)\/favorite$/);
      if (favMatch && method === 'PATCH') {
        const id = parsePositiveId(favMatch[1]);
        if (!id) {
          sendJson(res, 400, { error: 'Invalid quote ID' });
          return;
        }
        const updated = repo.toggleFavorite(id);
        if (!updated) {
          sendJson(res, 404, { error: 'Quote not found' });
          return;
        }
        sendJson(res, 200, {
          quote: updated,
          stats: repo.getStats(),
        });
        return;
      }

      const singleMatch = pathname.match(/^\/api\/quotes\/([^/]+)$/);
      if (singleMatch && method === 'DELETE') {
        const id = parsePositiveId(singleMatch[1]);
        if (!id) {
          sendJson(res, 400, { error: 'Invalid quote ID' });
          return;
        }
        const deleted = repo.deleteQuote(id);
        if (!deleted) {
          sendJson(res, 404, { error: 'Quote not found' });
          return;
        }
        sendJson(res, 200, {
          deleted: true,
          id,
          stats: repo.getStats(),
        });
        return;
      }

      if (pathname.startsWith('/api/')) {
        sendJson(res, 404, { error: 'API endpoint not found' });
        return;
      }

      if (method === 'GET') {
        serveStaticFile(pathname, res);
        return;
      }

      sendJson(res, 405, { error: 'Method not allowed' });
    } catch (err) {
      const status = err.statusCode || 500;
      sendJson(res, status, {
        error: err.message || 'Internal server error',
        details: err.details || undefined,
      });
    }
  });

  server.on('close', () => {
    try {
      db.close();
    } catch {
      // Ignore already-closed database during shutdown
    }
  });

  return { server, db, repo };
}

if (require.main === module) {
  const { server } = createAppServer();
  server.listen(DEFAULT_PORT, () => {
    console.log(`Quote Generator with History listening on http://localhost:${DEFAULT_PORT}`);
  });

  const shutdown = () => {
    server.close(() => process.exit(0));
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

module.exports = {
  createAppServer,
};
