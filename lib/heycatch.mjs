const BASE = 'https://api.heycatch.ai/v1';
const TTL = 120_000;

export class ArticleNotFound extends Error {}
export class BlogAccessRevoked extends Error {}

// Per-process caches contain API responses only; articles are never persisted.
export function createHeyCatchClient({
  key = () => process.env.HEYCATCH_API_KEY,
  fetcher = globalThis.fetch,
  now = Date.now,
  sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
} = {}) {
  const cache = new Map();
  const inflight = new Map();
  let retryAt = 0;

  async function request(path, params = {}) {
    const apiKey = key();
    if (!apiKey) throw new Error('Blog is not configured');
    if (now() < retryAt) throw new Error('Blog is temporarily unavailable');
    const url = new URL(`${BASE}/${path}`);
    url.search = new URLSearchParams({ key: apiKey, ...params }).toString();
    for (let attempt = 0; attempt < 2; attempt += 1) {
      let response;
      try {
        response = await fetcher(url, { signal: AbortSignal.timeout(10_000) });
      } catch {
        // Never propagate a fetch error containing the credential-bearing URL.
        throw new Error('Blog request failed');
      }
      if (response.status === 404) throw new ArticleNotFound();
      if (response.status === 403) throw new BlogAccessRevoked();
      if (response.status === 429) {
        const value = response.headers.get('Retry-After');
        const seconds = Number(value);
        const delay = value && Number.isFinite(seconds)
          ? Math.max(0, seconds * 1000)
          : Math.max(1000, Date.parse(value) - now() || 1000);
        retryAt = now() + delay;
        // A long cooldown is respected by future requests without holding a
        // serverless invocation open. Short cooldowns get exactly one retry.
        if (attempt === 0 && delay <= 10_000) {
          await sleep(delay);
          continue;
        }
      }
      if (!response.ok) throw new Error('Blog is temporarily unavailable');
      return response.json();
    }
  }

  async function cached(name, load) {
    const previous = cache.get(name);
    if (previous && now() - previous.at < TTL) return previous.value;
    if (inflight.has(name)) return inflight.get(name);
    const pending = load().then((value) => {
      cache.set(name, { value, at: now() });
      return value;
    }).catch((error) => {
      // Confirmed removals must produce a real 404, even with older content.
      if (error instanceof ArticleNotFound || error instanceof BlogAccessRevoked) {
        cache.delete(name);
        throw error;
      }
      if (previous) return previous.value;
      throw error;
    }).finally(() => inflight.delete(name));
    inflight.set(name, pending);
    return pending;
  }

  return {
    list: () => cached('list', async () => {
      const articles = [];
      let total = Infinity;
      for (let offset = 0; offset < total; offset += 50) {
        const page = await request('articles', { limit: '50', offset: String(offset) });
        if (!Array.isArray(page.articles) || !Number.isInteger(page.total) || page.total < 0) {
          throw new Error('Invalid blog response');
        }
        total = page.total;
        if (offset < total && page.articles.length === 0) throw new Error('Incomplete blog response');
        articles.push(...page.articles);
      }
      // A publishing change during pagination can shift page boundaries.
      return [...new Map(articles.map((article) => [article.slug, article])).values()];
    }),
    article: (slug) => cached(`article:${slug}`, async () => {
      const result = await request(`articles/${encodeURIComponent(slug)}`);
      if (!result.article || typeof result.article.title !== 'string' ||
          typeof result.article.content_html !== 'string') throw new Error('Invalid article response');
      return result.article;
    }),
  };
}

export const heycatch = createHeyCatchClient();
