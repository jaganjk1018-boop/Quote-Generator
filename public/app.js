const state = {
  currentQuote: null,
  history: [],
  favoritesOnly: false,
  search: '',
  isFetching: false,
};

const els = {
  providerSelect: document.getElementById('providerSelect'),
  themeToggle: document.getElementById('themeToggle'),
  themeIcon: document.getElementById('themeIcon'),
  quoteSourceBadge: document.getElementById('quoteSourceBadge'),
  quoteIdBadge: document.getElementById('quoteIdBadge'),
  quoteTimestamp: document.getElementById('quoteTimestamp'),
  quoteText: document.getElementById('quoteText'),
  quoteAuthor: document.getElementById('quoteAuthor'),
  statusBanner: document.getElementById('statusBanner'),
  fetchQuoteBtn: document.getElementById('fetchQuoteBtn'),
  fetchSpinner: document.getElementById('fetchSpinner'),
  fetchBtnLabel: document.getElementById('fetchBtnLabel'),
  favoriteBtn: document.getElementById('favoriteBtn'),
  favoriteIcon: document.getElementById('favoriteIcon'),
  favoriteLabel: document.getElementById('favoriteLabel'),
  copyBtn: document.getElementById('copyBtn'),
  togglePayloadBtn: document.getElementById('togglePayloadBtn'),
  payloadInspector: document.getElementById('payloadInspector'),
  payloadJson: document.getElementById('payloadJson'),
  statTotal: document.getElementById('statTotal'),
  statFavorites: document.getElementById('statFavorites'),
  statAuthors: document.getElementById('statAuthors'),
  statStatus: document.getElementById('statStatus'),
  searchInput: document.getElementById('searchInput'),
  filterAllBtn: document.getElementById('filterAllBtn'),
  filterFavBtn: document.getElementById('filterFavBtn'),
  clearHistoryBtn: document.getElementById('clearHistoryBtn'),
  historyList: document.getElementById('historyList'),
  emptyHistory: document.getElementById('emptyHistory'),
};

const SOURCE_LABELS = {
  dummyjson: 'DummyJSON API',
  zenquotes: 'ZenQuotes API',
};

function formatTimestamp(isoString) {
  if (!isoString) return '';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return isoString;
  return date.toLocaleString(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
}

function showBanner(message, type = 'success') {
  els.statusBanner.textContent = message;
  els.statusBanner.className = `status-banner ${type}`;
}

function hideBanner() {
  els.statusBanner.className = 'status-banner hidden';
  els.statusBanner.textContent = '';
}

function updateStats(stats) {
  if (!stats) return;
  els.statTotal.textContent = String(stats.total ?? 0);
  els.statFavorites.textContent = String(stats.favorites ?? 0);
  els.statAuthors.textContent = String(stats.uniqueAuthors ?? 0);
  els.clearHistoryBtn.disabled = (stats.total ?? 0) === 0;
}

function renderActiveQuote(quote) {
  state.currentQuote = quote;

  if (!quote) {
    els.quoteSourceBadge.textContent = 'No Quote Selected';
    els.quoteIdBadge.textContent = 'DB #—';
    els.quoteTimestamp.textContent = 'Click Generate to fetch from API';
    els.quoteText.textContent = 'Your quote history is empty. Generate a new quote to begin.';
    els.quoteAuthor.textContent = '—';
    els.favoriteBtn.disabled = true;
    els.copyBtn.disabled = true;
    els.payloadJson.textContent = '{}';
    return;
  }

  els.quoteSourceBadge.textContent = SOURCE_LABELS[quote.sourceApi] || quote.sourceApi;
  els.quoteIdBadge.textContent = `DB #${quote.id}`;
  els.quoteTimestamp.textContent = `Saved ${formatTimestamp(quote.fetchedAt)}`;
  els.quoteText.textContent = `“${quote.text}”`;
  els.quoteAuthor.textContent = `— ${quote.author}`;

  els.favoriteBtn.disabled = false;
  els.copyBtn.disabled = false;
  els.favoriteBtn.classList.toggle('is-favorite', Boolean(quote.isFavorite));
  els.favoriteIcon.innerHTML = quote.isFavorite ? '&#9733;' : '&#9734;';
  els.favoriteLabel.textContent = quote.isFavorite ? 'Favorited' : 'Save Favorite';

  els.payloadJson.textContent = JSON.stringify(quote, null, 2);
}

function renderHistoryList() {
  els.historyList.innerHTML = '';

  if (state.history.length === 0) {
    els.emptyHistory.classList.remove('hidden');
    return;
  }

  els.emptyHistory.classList.add('hidden');
  const fragment = document.createDocumentFragment();

  for (const item of state.history) {
    const card = document.createElement('article');
    card.className = 'history-card';
    if (state.currentQuote && state.currentQuote.id === item.id) {
      card.classList.add('active');
    }

    const top = document.createElement('div');
    top.className = 'history-card-top';

    const badges = document.createElement('div');
    badges.className = 'badge-group';

    const sourceBadge = document.createElement('span');
    sourceBadge.className = 'badge badge-source';
    sourceBadge.textContent = SOURCE_LABELS[item.sourceApi] || item.sourceApi;

    const idBadge = document.createElement('span');
    idBadge.className = 'badge badge-id';
    idBadge.textContent = `DB #${item.id}`;

    badges.append(sourceBadge, idBadge);

    const time = document.createElement('span');
    time.className = 'timestamp';
    time.textContent = formatTimestamp(item.fetchedAt);

    top.append(badges, time);

    const quoteEl = document.createElement('p');
    quoteEl.className = 'history-quote';
    quoteEl.title = 'Click to display in stage';
    quoteEl.textContent = `“${item.text}”`;
    quoteEl.addEventListener('click', () => {
      renderActiveQuote(item);
      renderHistoryList();
    });

    const bottom = document.createElement('div');
    bottom.className = 'history-card-bottom';

    const author = document.createElement('span');
    author.className = 'history-author';
    author.textContent = `— ${item.author}`;

    const actions = document.createElement('div');
    actions.className = 'history-card-actions';

    const viewBtn = document.createElement('button');
    viewBtn.type = 'button';
    viewBtn.className = 'mini-btn';
    viewBtn.textContent = 'View';
    viewBtn.addEventListener('click', () => {
      renderActiveQuote(item);
      renderHistoryList();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });

    const favBtn = document.createElement('button');
    favBtn.type = 'button';
    favBtn.className = `mini-btn ${item.isFavorite ? 'fav' : ''}`;
    favBtn.textContent = item.isFavorite ? '★ Favorited' : '☆ Favorite';
    favBtn.addEventListener('click', () => handleToggleFavorite(item.id));

    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'mini-btn delete';
    delBtn.textContent = 'Delete';
    delBtn.addEventListener('click', () => handleDeleteQuote(item.id));

    actions.append(viewBtn, favBtn, delBtn);
    bottom.append(author, actions);
    card.append(top, quoteEl, bottom);
    fragment.appendChild(card);
  }

  els.historyList.appendChild(fragment);
}

function setFetchingState(isFetching) {
  state.isFetching = isFetching;
  els.fetchQuoteBtn.disabled = isFetching;
  els.fetchSpinner.classList.toggle('hidden', !isFetching);
  els.fetchBtnLabel.textContent = isFetching ? 'Fetching & Saving...' : 'Generate Random Quote';
  els.quoteText.classList.toggle('loading', isFetching);
}

async function apiRequest(url, options = {}) {
  const response = await fetch(url, {
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    ...options,
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error || `Request failed with HTTP ${response.status}`);
  }
  return data;
}

async function loadHistory({ selectLatestIfEmpty = false } = {}) {
  const params = new URLSearchParams();
  if (state.search.trim()) params.set('search', state.search.trim());
  if (state.favoritesOnly) params.set('favorites', 'true');

  const query = params.toString();
  const data = await apiRequest(`/api/quotes${query ? `?${query}` : ''}`);
  state.history = data.quotes || [];
  updateStats(data.stats);

  if (state.currentQuote) {
    const refreshed = state.history.find((q) => q.id === state.currentQuote.id);
    if (refreshed) {
      renderActiveQuote(refreshed);
    }
  } else if (selectLatestIfEmpty && state.history.length > 0) {
    renderActiveQuote(state.history[0]);
  }

  renderHistoryList();
  return data;
}

async function handleFetchNewQuote() {
  if (state.isFetching) return;
  hideBanner();
  setFetchingState(true);
  els.statStatus.textContent = 'Fetching...';

  try {
    const provider = els.providerSelect.value;
    const data = await apiRequest('/api/quotes/fetch', {
      method: 'POST',
      body: JSON.stringify({ provider }),
    });

    renderActiveQuote(data.quote);
    updateStats(data.stats);
    els.statStatus.textContent = `201 Saved`;
    await loadHistory();
  } catch (err) {
    els.statStatus.textContent = 'API Error';
    showBanner(`External API error: ${err.message}`, 'error');
  } finally {
    setFetchingState(false);
  }
}

async function handleToggleFavorite(id) {
  try {
    const data = await apiRequest(`/api/quotes/${id}/favorite`, { method: 'PATCH' });
    if (state.currentQuote && state.currentQuote.id === id) {
      renderActiveQuote(data.quote);
    }
    updateStats(data.stats);
    await loadHistory();
  } catch (err) {
    showBanner(err.message, 'error');
  }
}

async function handleDeleteQuote(id) {
  try {
    const data = await apiRequest(`/api/quotes/${id}`, { method: 'DELETE' });
    updateStats(data.stats);
    if (state.currentQuote && state.currentQuote.id === id) {
      state.currentQuote = null;
    }
    await loadHistory({ selectLatestIfEmpty: true });
    if (state.history.length === 0 && !state.currentQuote) {
      renderActiveQuote(null);
    }
  } catch (err) {
    showBanner(err.message, 'error');
  }
}

async function handleClearHistory() {
  if (!window.confirm('Clear all saved quotes from the SQLite database?')) return;
  try {
    const data = await apiRequest('/api/quotes', { method: 'DELETE' });
    state.currentQuote = null;
    state.history = [];
    updateStats(data.stats);
    renderActiveQuote(null);
    renderHistoryList();
    showBanner(`Cleared ${data.deletedCount} saved quote(s) from database.`, 'success');
  } catch (err) {
    showBanner(err.message, 'error');
  }
}

async function handleCopyQuote() {
  if (!state.currentQuote) return;
  const formatted = `"${state.currentQuote.text}" — ${state.currentQuote.author}`;
  try {
    await navigator.clipboard.writeText(formatted);
    showBanner('Quote copied to clipboard.', 'success');
    setTimeout(hideBanner, 2200);
  } catch {
    showBanner('Clipboard access was blocked by the browser.', 'error');
  }
}

function initTheme() {
  const saved = localStorage.getItem('quote-archive-theme') || 'light';
  document.documentElement.setAttribute('data-theme', saved);
  els.themeIcon.textContent = saved === 'dark' ? 'Light' : 'Dark';
}

function toggleTheme() {
  const current = document.documentElement.getAttribute('data-theme') || 'light';
  const next = current === 'dark' ? 'light' : 'dark';
  document.documentElement.setAttribute('data-theme', next);
  localStorage.setItem('quote-archive-theme', next);
  els.themeIcon.textContent = next === 'dark' ? 'Light' : 'Dark';
}

let searchDebounce = null;
els.searchInput.addEventListener('input', (e) => {
  state.search = e.target.value;
  clearTimeout(searchDebounce);
  searchDebounce = setTimeout(() => loadHistory(), 180);
});

els.filterAllBtn.addEventListener('click', () => {
  state.favoritesOnly = false;
  els.filterAllBtn.classList.add('active');
  els.filterFavBtn.classList.remove('active');
  loadHistory();
});

els.filterFavBtn.addEventListener('click', () => {
  state.favoritesOnly = true;
  els.filterFavBtn.classList.add('active');
  els.filterAllBtn.classList.remove('active');
  loadHistory();
});

els.fetchQuoteBtn.addEventListener('click', handleFetchNewQuote);
els.favoriteBtn.addEventListener('click', () => {
  if (state.currentQuote) handleToggleFavorite(state.currentQuote.id);
});
els.copyBtn.addEventListener('click', handleCopyQuote);
els.clearHistoryBtn.addEventListener('click', handleClearHistory);
els.themeToggle.addEventListener('click', toggleTheme);

els.togglePayloadBtn.addEventListener('click', () => {
  const expanded = els.togglePayloadBtn.getAttribute('aria-expanded') === 'true';
  els.togglePayloadBtn.setAttribute('aria-expanded', String(!expanded));
  els.payloadInspector.classList.toggle('hidden', expanded);
  els.togglePayloadBtn.textContent = expanded ? 'Inspect Stored Record' : 'Hide Stored Record';
});

document.addEventListener('keydown', (e) => {
  const tag = document.activeElement?.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
  if (e.key.toLowerCase() === 'g' && !e.metaKey && !e.ctrlKey && !e.altKey) {
    e.preventDefault();
    handleFetchNewQuote();
  }
});

async function bootstrap() {
  initTheme();
  try {
    const data = await loadHistory({ selectLatestIfEmpty: true });
    if ((data.stats?.total ?? 0) === 0) {
      await handleFetchNewQuote();
    } else {
      els.statStatus.textContent = 'Loaded DB';
    }
  } catch (err) {
    showBanner(`Failed to initialize application: ${err.message}`, 'error');
  }
}

bootstrap();
