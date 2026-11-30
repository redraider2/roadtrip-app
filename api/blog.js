import { heycatch, ArticleNotFound } from '../lib/heycatch.mjs';
import { readFile } from 'node:fs/promises';
import { articlePath, renderArticle, renderIndex, renderNotFound, renderSitemap, renderUnavailable } from '../lib/blog-render.mjs';

export function createBlogHandler(client = heycatch) {
  return async function handler(req, res) {
    if (!['GET', 'HEAD'].includes(req.method)) {
      res.setHeader('Allow', 'GET, HEAD');
      res.statusCode = 405;
      return res.end();
    }
    const url = new URL(req.url, 'http://localhost');
    const view = req.query?.view ?? url.searchParams.get('view');
    const slug = req.query?.slug ?? url.searchParams.get('slug');
    res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=120, stale-while-revalidate=60');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Security-Policy', "default-src 'none'; style-src 'self'; img-src 'self' https:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'");
    let body;
    res.statusCode = 200;
    if (view === 'presence') {
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      const articles = await client.list().catch(() => []);
      body = JSON.stringify({ hasArticles: articles.length > 0 });
    } else if (view === 'sitemap') {
      res.setHeader('Content-Type', 'application/xml; charset=utf-8');
      const existingSitemap = await readFile(new URL('../dist/site-sitemap.xml', import.meta.url), 'utf8').catch(() => null);
      body = renderSitemap(await client.list().catch(() => []), existingSitemap);
    } else {
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      try {
        if (slug !== null) {
          if (!slug || slug.includes('/') || slug.length > 500) throw new ArticleNotFound();
          body = renderArticle(await client.article(slug));
        } else {
          body = renderIndex(await client.list());
        }
      } catch (error) {
        if (error instanceof ArticleNotFound) {
          res.statusCode = 404;
          body = renderNotFound(articlePath(slug || ''));
        } else {
          // Graceful fallback also covers missing runtime configuration.
          body = slug === null ? renderIndex([]) : renderUnavailable(articlePath(slug));
        }
      }
    }
    return res.end(req.method === 'HEAD' ? undefined : body);
  };
}

export default createBlogHandler();
