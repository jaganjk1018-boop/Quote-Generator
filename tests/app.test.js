const test = require('node:test');
const assert = require('node:assert/strict');
const { initDb, createQuoteRepository } = require('../src/db');
const { fetchRandomQuote } = require('../src/quoteService');
const { createAppServer } = require('../server');

test('SQLite repository inserts, lists, filters, toggles favorite, and deletes quotes', () => {
  const db = initDb(':memory:');
  const repo = createQuoteRepository(db);

  const first = repo.insertQuote({
    text: 'Simplicity is prerequisite for reliability.',
    author: 'Edsger W. Dijkstra',
    sourceApi: 'dummyjson',
    externalId: '101',
    fetchedAt: '2026-12-04T10:00:00.000Z',
  });
  const second = repo.insertQuote({
    text: 'The secret of getting ahead is getting started.',
    author: 'Mark Twain',
    sourceApi: 'zenquotes',
    fetchedAt: '2026-12-04T10:05:00.000Z',
  });

  assert.equal(first.id, 1);
  assert.equal(first.isFavorite, false);
  assert.equal(second.id, 2);

  const all = repo.listQuotes();
  assert.equal(all.total, 2);
  assert.deepEqual(
    all.quotes.map((q) => q.id),
    [2, 1]
  );

  const toggled = repo.toggleFavorite(first.id);
  assert.equal(toggled.isFavorite, true);

  const favs = repo.listQuotes({ favoritesOnly: true });
  assert.equal(favs.total, 1);
  assert.equal(favs.quotes[0].id, first.id);

  const searched = repo.listQuotes({ search: 'Dijkstra' });
  assert.equal(searched.total, 1);
  assert.equal(searched.quotes[0].author, 'Edsger W. Dijkstra');

  const stats = repo.getStats();
  assert.equal(stats.total, 2);
  assert.equal(stats.favorites, 1);
  assert.equal(stats.uniqueAuthors, 2);
  assert.equal(stats.bySource.dummyjson, 1);
  assert.equal(stats.bySource.zenquotes, 1);

  assert.equal(repo.deleteQuote(second.id), true);
  assert.equal(repo.deleteQuote(999), false);
  assert.equal(repo.listQuotes().total, 1);

  assert.equal(repo.clearHistory(), 1);
  assert.equal(repo.listQuotes().total, 0);

  db.close();
});

test('fetchRandomQuote normalizes DummyJSON and falls back to ZenQuotes on failure', async () => {
  const mockFetchFallback = async (url) => {
    if (url.includes('dummyjson.com')) {
      return { ok: false, status: 503, json: async () => ({}) };
    }
    if (url.includes('zenquotes.io')) {
      return {
        ok: true,
        status: 200,
        json: async () => [{ q: 'Well begun is half done.', a: 'Aristotle' }],
      };
    }
    throw new Error(`Unexpected URL: ${url}`);
  };

  const quote = await fetchRandomQuote({ provider: 'auto', fetchImpl: mockFetchFallback });
  assert.deepEqual(quote, {
    text: 'Well begun is half done.',
    author: 'Aristotle',
    sourceApi: 'zenquotes',
    externalId: null,
  });

  await assert.rejects(
    () => fetchRandomQuote({ provider: 'invalid', fetchImpl: mockFetchFallback }),
    /Invalid provider/
  );
});

test('HTTP server API fetches, persists, lists, favorites, and deletes quotes', async () => {
  let callCount = 0;
  const mockFetch = async () => {
    callCount += 1;
    return {
      ok: true,
      status: 200,
      json: async () => ({
        id: callCount,
        quote: `Generated quote #${callCount}`,
        author: 'Test Author',
      }),
    };
  };

  const { server } = createAppServer({ dbPath: ':memory:', fetchImpl: mockFetch });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    const healthRes = await fetch(`${baseUrl}/api/health`);
    assert.equal(healthRes.status, 200);
    const health = await healthRes.json();
    assert.equal(health.status, 'ok');

    const postRes = await fetch(`${baseUrl}/api/quotes/fetch`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ provider: 'dummyjson' }),
    });
    assert.equal(postRes.status, 201);
    const created = await postRes.json();
    assert.equal(created.quote.text, 'Generated quote #1');
    assert.equal(created.quote.sourceApi, 'dummyjson');
    assert.equal(created.stats.total, 1);

    const listRes = await fetch(`${baseUrl}/api/quotes`);
    assert.equal(listRes.status, 200);
    const listed = await listRes.json();
    assert.equal(listed.total, 1);

    const favRes = await fetch(`${baseUrl}/api/quotes/${created.quote.id}/favorite`, {
      method: 'PATCH',
    });
    assert.equal(favRes.status, 200);
    const favData = await favRes.json();
    assert.equal(favData.quote.isFavorite, true);

    const delRes = await fetch(`${baseUrl}/api/quotes/${created.quote.id}`, {
      method: 'DELETE',
    });
    assert.equal(delRes.status, 200);
    const delData = await delRes.json();
    assert.equal(delData.deleted, true);
    assert.equal(delData.stats.total, 0);

    const htmlRes = await fetch(`${baseUrl}/`);
    assert.equal(htmlRes.status, 200);
    const html = await htmlRes.text();
    assert.match(html, /Janakiraman E/);
    assert.match(html, /jaganjk1018@gmail\.com/);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
