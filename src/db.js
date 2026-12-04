const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');

/**
 * Opens and initializes the SQLite database for quote history.
 * @param {string} dbPath - Path to the SQLite file or ':memory:'.
 * @returns {DatabaseSync} Initialized SQLite database instance.
 */
function initDb(dbPath) {
  if (dbPath !== ':memory:') {
    const dir = path.dirname(dbPath);
    fs.mkdirSync(dir, { recursive: true });
  }

  const db = new DatabaseSync(dbPath);
  db.exec(`
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS quotes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      quote_text TEXT NOT NULL,
      author TEXT NOT NULL,
      source_api TEXT NOT NULL,
      external_id TEXT,
      is_favorite INTEGER NOT NULL DEFAULT 0,
      fetched_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_quotes_fetched_at ON quotes(fetched_at DESC);
  `);
  return db;
}

/**
 * Formats a raw SQLite row into a clean API response object.
 * @param {object|undefined} row
 * @returns {object|null}
 */
function formatRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    text: row.quote_text,
    author: row.author,
    sourceApi: row.source_api,
    externalId: row.external_id ?? null,
    isFavorite: Boolean(row.is_favorite),
    fetchedAt: row.fetched_at,
  };
}

/**
 * Creates repository helpers bound to a SQLite database instance.
 * @param {DatabaseSync} db
 */
function createQuoteRepository(db) {
  const insertStmt = db.prepare(`
    INSERT INTO quotes (quote_text, author, source_api, external_id, is_favorite, fetched_at)
    VALUES (?, ?, ?, ?, 0, ?)
  `);
  const getByIdStmt = db.prepare(`SELECT * FROM quotes WHERE id = ?`);
  const toggleFavStmt = db.prepare(`
    UPDATE quotes
    SET is_favorite = CASE WHEN is_favorite = 1 THEN 0 ELSE 1 END
    WHERE id = ?
  `);
  const deleteByIdStmt = db.prepare(`DELETE FROM quotes WHERE id = ?`);
  const clearAllStmt = db.prepare(`DELETE FROM quotes`);
  const statsStmt = db.prepare(`
    SELECT
      COUNT(*) AS total,
      COALESCE(SUM(is_favorite), 0) AS favorites,
      COUNT(DISTINCT author) AS unique_authors
    FROM quotes
  `);
  const sourceStatsStmt = db.prepare(`
    SELECT source_api, COUNT(*) AS count
    FROM quotes
    GROUP BY source_api
  `);

  return {
    /**
     * Inserts a newly fetched quote into history.
     */
    insertQuote({ text, author, sourceApi, externalId = null, fetchedAt = new Date().toISOString() }) {
      const result = insertStmt.run(
        text,
        author,
        sourceApi,
        externalId !== null && externalId !== undefined ? String(externalId) : null,
        fetchedAt
      );
      return formatRow(getByIdStmt.get(result.lastInsertRowid));
    },

    /**
     * Retrieves quote history filtered by optional search query and favorite status.
     */
    listQuotes({ search = '', favoritesOnly = false, limit = 100, offset = 0 } = {}) {
      const conditions = [];
      const params = [];

      const trimmed = String(search || '').trim();
      if (trimmed) {
        conditions.push('(quote_text LIKE ? OR author LIKE ?)');
        const pattern = `%${trimmed}%`;
        params.push(pattern, pattern);
      }
      if (favoritesOnly) {
        conditions.push('is_favorite = 1');
      }

      const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
      const safeLimit = Math.min(Math.max(Number(limit) || 100, 1), 500);
      const safeOffset = Math.max(Number(offset) || 0, 0);

      const countRow = db
        .prepare(`SELECT COUNT(*) AS count FROM quotes ${whereClause}`)
        .get(...params);

      const rows = db
        .prepare(`SELECT * FROM quotes ${whereClause} ORDER BY id DESC LIMIT ? OFFSET ?`)
        .all(...params, safeLimit, safeOffset);

      return {
        quotes: rows.map(formatRow),
        total: countRow ? countRow.count : 0,
      };
    },

    /**
     * Fetches a single quote by its database ID.
     */
    getQuoteById(id) {
      return formatRow(getByIdStmt.get(id));
    },

    /**
     * Toggles the favorite flag for a saved quote.
     */
    toggleFavorite(id) {
      const info = toggleFavStmt.run(id);
      if (info.changes === 0) return null;
      return formatRow(getByIdStmt.get(id));
    },

    /**
     * Deletes a single quote record by ID.
     */
    deleteQuote(id) {
      const info = deleteByIdStmt.run(id);
      return info.changes > 0;
    },

    /**
     * Clears all saved quote history.
     */
    clearHistory() {
      const info = clearAllStmt.run();
      return info.changes;
    },

    /**
     * Returns aggregate statistics for the saved quote history.
     */
    getStats() {
      const base = statsStmt.get() || { total: 0, favorites: 0, unique_authors: 0 };
      const bySourceRows = sourceStatsStmt.all();
      const bySource = {};
      for (const row of bySourceRows) {
        bySource[row.source_api] = row.count;
      }
      return {
        total: base.total,
        favorites: base.favorites,
        uniqueAuthors: base.unique_authors,
        bySource,
      };
    },
  };
}

module.exports = {
  initDb,
  createQuoteRepository,
};
