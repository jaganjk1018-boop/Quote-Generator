const DEFAULT_TIMEOUT_MS = 5000;

/**
 * External quote provider configurations and response normalizers.
 */
const PROVIDERS = {
  dummyjson: {
    name: 'DummyJSON API',
    url: 'https://dummyjson.com/quotes/random',
    parse(payload) {
      if (!payload || typeof payload.quote !== 'string' || !payload.quote.trim()) {
        throw new Error('DummyJSON returned an empty or malformed quote payload.');
      }
      return {
        text: payload.quote.trim(),
        author: typeof payload.author === 'string' && payload.author.trim() ? payload.author.trim() : 'Unknown',
        sourceApi: 'dummyjson',
        externalId: payload.id !== undefined && payload.id !== null ? String(payload.id) : null,
      };
    },
  },
  zenquotes: {
    name: 'ZenQuotes API',
    url: 'https://zenquotes.io/api/random',
    parse(payload) {
      const item = Array.isArray(payload) ? payload[0] : null;
      if (!item || typeof item.q !== 'string' || !item.q.trim()) {
        throw new Error('ZenQuotes returned an empty or malformed quote payload.');
      }
      return {
        text: item.q.trim(),
        author: typeof item.a === 'string' && item.a.trim() ? item.a.trim() : 'Unknown',
        sourceApi: 'zenquotes',
        externalId: null,
      };
    },
  },
};

/**
 * Fetches and parses a quote from a single external provider.
 */
async function fetchFromProvider(providerKey, { fetchImpl = fetch, timeoutMs = DEFAULT_TIMEOUT_MS } = {}) {
  const provider = PROVIDERS[providerKey];
  if (!provider) {
    throw new Error(`Unsupported quote provider: ${providerKey}`);
  }

  const response = await fetchImpl(provider.url, {
    method: 'GET',
    headers: { Accept: 'application/json' },
    signal: AbortSignal.timeout(timeoutMs),
  });

  if (!response.ok) {
    throw new Error(`${provider.name} responded with HTTP ${response.status}`);
  }

  const payload = await response.json();
  return provider.parse(payload);
}

/**
 * Fetches a random quote from an external API.
 * In 'auto' mode, tries DummyJSON first and falls back to ZenQuotes on failure.
 */
async function fetchRandomQuote({
  provider = 'auto',
  fetchImpl = fetch,
  timeoutMs = DEFAULT_TIMEOUT_MS,
} = {}) {
  const order =
    provider === 'auto'
      ? ['dummyjson', 'zenquotes']
      : Object.prototype.hasOwnProperty.call(PROVIDERS, provider)
        ? [provider]
        : null;

  if (!order) {
    const err = new Error(`Invalid provider "${provider}". Expected "auto", "dummyjson", or "zenquotes".`);
    err.statusCode = 400;
    throw err;
  }

  const errors = [];
  for (const key of order) {
    try {
      return await fetchFromProvider(key, { fetchImpl, timeoutMs });
    } catch (err) {
      errors.push(`${key}: ${err.message}`);
    }
  }

  const aggregateError = new Error(`Unable to fetch quote from external API (${errors.join('; ')})`);
  aggregateError.statusCode = 502;
  aggregateError.details = errors;
  throw aggregateError;
}

module.exports = {
  PROVIDERS,
  fetchRandomQuote,
};
