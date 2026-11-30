import test from 'node:test';
import assert from 'node:assert/strict';
import { load } from 'cheerio';
import { createHeyCatchClient, ArticleNotFound, BlogAccessRevoked } from '../lib/heycatch.mjs';
import { articleContent, renderArticle, renderIndex, renderSitemap } from '../lib/blog-render.mjs';
import { createBlogHandler } from '../lib/blog-handler.mjs';
import { PUBLIC_PAGES } from '../src/screens/publicPages.js';

const fixture = { slug: 'away-weekend', title: 'Plan an away weekend', published: '2026-11-30',
  updated: '2026-11-30', read_time: 5, meta_description: 'Metadata only description', language: 'en',
  content_html: '<h2>Key takeaways</h2><ul><li>Pick a game.</li></ul><h2 id="the-drive">The drive</h2><p>Enjoy the journey.</p><h2 id="faq">FAQ</h2><h3>Where?</h3><p>A college town.</p>',
  jsonLd: { '@context': 'https://schema.org', '@type': 'BlogPosting', headline: 'Road </script><script>alert(1)</script>' } };
const response = (data, status = 200, headers) => new Response(JSON.stringify(data), { status, headers });

test('loads every page, passes key only as query, coalesces concurrent calls and refreshes after 120 seconds', async () => {
  let now = 0;
  const calls = [];
  const client = createHeyCatchClient({ key: () => 'test-only-key', now: () => now, fetcher: async (url, options) => {
    calls.push(url);
    assert.equal(url.searchParams.get('key'), 'test-only-key');
    assert.equal(options.headers, undefined);
    const offset = Number(url.searchParams.get('offset'));
    return response({ total: 101, articles: Array.from({ length: Math.min(50, 101 - offset) }, (_, index) => ({ ...fixture, slug: `post-${offset + index}` })) });
  } });
  const [a, b] = await Promise.all([client.list(), client.list()]);
  assert.equal(a.length, 101);
  assert.deepEqual(a, b);
  assert.equal(calls.length, 3);
  await client.list();
  assert.equal(calls.length, 3);
  now = 120_001;
  await client.list();
  assert.equal(calls.length, 6);
});

test('failed refresh retains complete last-good list, never a partial list', async () => {
  let now = 0;
  let fail = false;
  const client = createHeyCatchClient({ key: () => 'test-only-key', now: () => now,
    fetcher: async () => { if (fail) throw new Error('credential-bearing url must not escape'); return response({ total: 1, articles: [fixture] }); } });
  assert.equal((await client.list()).length, 1);
  fail = true; now = 120_001;
  assert.equal((await client.list()).length, 1);
});

test('article slug is encoded, confirmed 404 and revoked access never serve stale articles', async () => {
  let now = 0;
  let status = 200;
  const client = createHeyCatchClient({ key: () => 'test-only-key', now: () => now, fetcher: async (url) => {
    assert.equal(url.pathname, '/v1/articles/a%2Fb%3Ftest');
    return response({ article: fixture }, status);
  } });
  await client.article('a/b?test');
  now = 120_001; status = 404;
  await assert.rejects(client.article('a/b?test'), ArticleNotFound);
  status = 200;
  await client.article('a/b?test');
  now = 240_002; status = 403;
  await assert.rejects(client.article('a/b?test'), BlogAccessRevoked);
});

test('429 respects Retry-After and retries at most once', async () => {
  let requests = 0;
  const delays = [];
  const client = createHeyCatchClient({ key: () => 'test-only-key', sleep: async (ms) => delays.push(ms),
    fetcher: async () => { requests += 1; return response({}, 429, { 'Retry-After': '2' }); } });
  await assert.rejects(client.list());
  assert.equal(requests, 2);
  assert.deepEqual(delays, [2000]);
});

test('sanitizes dangerous HTML, preserves heading targets and inserts TOC after takeaways', () => {
  const html = articleContent(`${fixture.content_html}<script>alert(1)</script><style>body{display:none}</style><iframe src="https://example.com"></iframe><p onclick="alert(1)"><a href="javascript:alert(1)">bad</a></p>`);
  const $ = load(html);
  assert.equal($('script, style, iframe, [onclick]').length, 0);
  assert.equal($('a[href^="javascript:"]').length, 0);
  assert.equal($('.blog-toc a').length, 1);
  assert.equal($('.blog-toc a').attr('href'), '#the-drive');
  assert.equal($('#the-drive').text(), 'The drive');
  assert.equal($('h2').first().next().next().attr('class'), 'blog-toc');
  assert.equal($('h2').last().text(), 'FAQ');
});

test('TOC without takeaways precedes body and is absent without qualifying headings', () => {
  const $ = load(articleContent('<h2 id="route">Route</h2><p>Details</p>'));
  assert.equal($('body').children().first().attr('class'), 'blog-toc');
  assert.equal(load(articleContent('<p>No sections</p>'))('.blog-toc').length, 0);
});

test('renders SSR article and metadata, escapes JSON-LD, supports RTL and never displays metadata excerpts', () => {
  const $ = load(renderArticle({ ...fixture, language: 'ar' }));
  assert.equal($('h1').length, 1);
  assert.equal($('h1').text(), fixture.title);
  assert.equal($('article').attr('dir'), 'rtl');
  assert.equal($('article').attr('lang'), 'ar');
  assert.equal($('link[rel="canonical"]').attr('href'), 'https://www.kickoffmiles.com/blog/away-weekend');
  assert.equal($('meta[name="description"]').attr('content'), fixture.meta_description);
  assert.equal($('meta[property="og:type"]').attr('content'), 'article');
  assert.equal($('body').text().includes(fixture.meta_description), false);
  assert.equal($('script').length, 1);
  assert.equal($('script').html().includes('<'), false);
  const json = JSON.parse($('script').html());
  assert.equal(json.url, 'https://www.kickoffmiles.com/blog/away-weekend');
  assert.equal(json.mainEntityOfPage, json.url);
});

test('index lists metadata without excerpts or image placeholders; empty navigation stays hidden', () => {
  const $ = load(renderIndex([fixture]));
  assert.equal($('.blog-entry a').attr('href'), '/blog/away-weekend');
  assert.equal($('.blog-entry time').attr('datetime'), fixture.published);
  assert.match($('.blog-entry').text(), /5 min read/);
  assert.equal($('body').text().includes(fixture.meta_description), false);
  assert.equal($('.blog-entry img').length, 0);
  const empty = load(renderIndex([]));
  assert.match(empty('body').text(), /No articles yet/);
  assert.equal(empty('nav[aria-label="Main navigation"] a[href="/blog"]').length, 0);
});

test('sitemap includes homepage, index and all articles with update dates', () => {
  const $ = load(renderSitemap(Array.from({ length: 101 }, (_, i) => ({ ...fixture, slug: `post-${i}` }))), { xmlMode: true });
  assert.equal($('url').length, PUBLIC_PAGES.length + 102);
  assert.equal($('lastmod').length, 101);
});

test('sitemap extends existing pages without dropping their revision or lastmod dates', () => {
  const previous = '<?xml version="1.0"?><!-- source revision --><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>https://www.kickoffmiles.com/about.html</loc><lastmod>2026-10-01</lastmod></url></urlset>';
  const combined = renderSitemap([fixture], previous);
  assert.match(combined, /source revision/);
  assert.match(combined, /2026-10-01/);
  const $ = load(combined, { xmlMode: true });
  assert.equal($('url').length, 3);
});

async function invoke(client, url, method = 'GET', query) {
  const headers = {};
  const res = { setHeader: (name, value) => { headers[name] = value; }, end: (body) => { res.body = body; } };
  await createBlogHandler(client)({ url, method, query }, res);
  return { ...res, headers };
}

test('HTTP handler returns 200 for empty/unavailable lists, 404 for missing posts and correct XML/JSON', async () => {
  const empty = { list: async () => [], article: async () => { throw new ArticleNotFound(); } };
  assert.equal((await invoke(empty, '/api/blog')).statusCode, 200);
  assert.equal((await invoke(empty, '/api/blog?slug=missing')).statusCode, 404);
  assert.equal((await invoke(empty, '/blog/missing', 'GET', { slug: 'missing' })).statusCode, 404);
  const presence = await invoke(empty, '/api/blog?view=presence');
  assert.equal(JSON.parse(presence.body).hasArticles, false);
  assert.match((await invoke(empty, '/api/blog?view=sitemap')).headers['Content-Type'], /xml/);
  const failed = { list: async () => { throw new Error('offline'); }, article: async () => { throw new Error('offline'); } };
  assert.equal((await invoke(failed, '/api/blog')).statusCode, 200);
  assert.match((await invoke(failed, '/api/blog?slug=example')).body, /temporarily unavailable/);
  assert.equal((await invoke(empty, '/api/blog', 'HEAD')).body, undefined);
  assert.equal((await invoke(empty, '/api/blog', 'POST')).statusCode, 405);
});
