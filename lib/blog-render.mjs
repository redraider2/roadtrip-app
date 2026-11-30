import sanitizeHtml from 'sanitize-html';
import { load } from 'cheerio';
import { PUBLIC_PAGES } from '../src/screens/publicPages.js';

export const ORIGIN = 'https://www.kickoffmiles.com';
export const escapeHtml = (value = '') => String(value).replace(/[&<>"']/g,
  (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]);
export const articlePath = (slug) => `/blog/${encodeURIComponent(slug)}`;

export function articleContent(html) {
  const clean = sanitizeHtml(html, {
    allowedTags: ['h2', 'h3', 'h4', 'h5', 'h6', 'p', 'ul', 'ol', 'li', 'table', 'caption',
      'thead', 'tbody', 'tfoot', 'tr', 'th', 'td', 'a', 'blockquote', 'strong', 'em', 'b',
      'i', 'code', 'pre', 'br', 'hr', 'sup', 'sub', 'del'],
    allowedAttributes: { h2: ['id'], a: ['href', 'title'], th: ['scope', 'colspan', 'rowspan'],
      td: ['colspan', 'rowspan'], ol: ['start'] },
    allowedSchemes: ['http', 'https', 'mailto'],
    allowProtocolRelative: false,
  });
  const $ = load(clean, {}, false);
  const headings = $('h2[id]').toArray().filter((heading) => $(heading).attr('id') !== 'faq');
  if (headings.length) {
    const links = headings.map((heading) => `<li><a href="#${escapeHtml(encodeURIComponent($(heading).attr('id')))}">${escapeHtml($(heading).text())}</a></li>`).join('');
    const toc = `<nav class="blog-toc" aria-label="Table of contents"><h2>Table of contents</h2><ol>${links}</ol></nav>`;
    const takeaways = $('h2').filter((_, heading) => $(heading).text().trim().toLowerCase() === 'key takeaways').first();
    const list = takeaways.next();
    if (takeaways.length && list.is('ul, ol')) list.after(toc);
    else $.root().prepend(toc);
  }
  return $.html();
}

function details(article) {
  const raw = article.published || article.published_at;
  const date = raw ? new Date(raw) : null;
  const published = date && Number.isFinite(date.getTime())
    ? `<time datetime="${escapeHtml(raw)}">${new Intl.DateTimeFormat('en-US', { dateStyle: 'long', timeZone: 'UTC' }).format(date)}</time>` : '';
  const readTime = Number(article.read_time) > 0 ? `<span>${escapeHtml(article.read_time)} min read</span>` : '';
  return published || readTime ? `<div class="blog-meta">${published}${readTime}</div>` : '';
}

export function layout({ title, description = '', path = '/blog', content, hasArticles = false, jsonLd }) {
  const canonical = `${ORIGIN}${path}`;
  let structured = '';
  if (jsonLd && typeof jsonLd === 'object' && !Array.isArray(jsonLd) && Object.keys(jsonLd).length) {
    const data = { ...jsonLd };
    if (!data.url) {
      data.url = canonical;
      data.mainEntityOfPage = canonical;
    }
    structured = `<script type="application/ld+json">${JSON.stringify(data).replace(/</g, '\\u003c')}</script>`;
  }
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(title)}</title><meta name="description" content="${escapeHtml(description)}">
<link rel="canonical" href="${escapeHtml(canonical)}"><meta property="og:url" content="${escapeHtml(canonical)}">
<meta property="og:title" content="${escapeHtml(title)}"><meta property="og:description" content="${escapeHtml(description)}">
<meta property="og:type" content="${path === '/blog' ? 'website' : 'article'}">
<meta name="twitter:card" content="summary"><meta name="twitter:title" content="${escapeHtml(title)}"><meta name="twitter:description" content="${escapeHtml(description)}">
<link rel="icon" href="/kickoff-miles-logo.webp"><link rel="stylesheet" href="/blog.css">${structured}</head>
<body><a class="blog-skip" href="#main">Skip to content</a><div class="blog-shell">
<header class="blog-header"><a class="blog-brand" href="/" aria-label="Kickoff Miles home"><img src="/kickoff-miles-logo.webp" alt="Kickoff Miles logo: a football, road, mountains, and stadium" width="58" height="58"><span><strong>Kickoff Miles</strong><small>Hit the Road. Chase the Game.</small></span></a>
<nav aria-label="Main navigation"><a href="/">Plan a trip</a><a href="/planning.html">Trip planning guides</a>${hasArticles ? '<a href="/blog" aria-current="page">Blog</a>' : ''}</nav></header>
<main id="main">${content}</main>
<footer class="blog-footer"><div><strong>KICKOFF MILES</strong><span>Hit the Road. Chase the Game.</span></div><a href="mailto:support@kickoffmiles.com">support@kickoffmiles.com</a><p>© ${new Date().getUTCFullYear()} Kickoff Miles. All rights reserved.</p></footer>
</div></body></html>`;
}

export function renderIndex(articles) {
  const entries = articles.map((article) => `<li class="blog-entry"><h2><a href="${articlePath(article.slug)}">${escapeHtml(article.title)}</a></h2>${details(article)}</li>`).join('');
  return layout({ title: 'Blog | Kickoff Miles', description: 'College football road-trip ideas and away-game weekend planning from Kickoff Miles.',
    hasArticles: articles.length > 0,
    content: `<section class="blog-intro"><span class="blog-kicker">College football. Open road.</span><h1>From the road</h1></section>${entries ? `<ul class="blog-list">${entries}</ul>` : '<p class="blog-empty">No articles yet. Check back for college football road-trip stories and planning tips.</p>'}` });
}

export function renderArticle(article) {
  const language = typeof article.language === 'string' && /^[a-z]{2,3}(?:-[a-z0-9]{2,8})*$/i.test(article.language) ? article.language : 'en';
  const direction = ['ar', 'he', 'fa', 'ur'].includes(language.split('-')[0]) ? ' dir="rtl"' : '';
  return layout({ title: article.title, description: article.meta_description, path: articlePath(article.slug),
    hasArticles: true, jsonLd: article.jsonLd,
    content: `<a class="blog-back" href="/blog">All articles</a><article lang="${escapeHtml(language)}"${direction}><header class="blog-article-header"><h1>${escapeHtml(article.title)}</h1>${details(article)}</header><div class="blog-prose">${articleContent(article.content_html)}</div></article>` });
}

export function renderUnavailable(path) {
  return layout({ title: 'Blog | Kickoff Miles', path, content: '<h1>From the road</h1><p class="blog-empty">Articles are temporarily unavailable. Please check back shortly.</p><a href="/blog">Back to the blog</a>' });
}

export function renderNotFound(path) {
  return layout({ title: 'Page not found | Kickoff Miles', path, content: '<h1>Page not found</h1><p>We couldn’t find that article.</p><a href="/blog">Back to the blog</a>' });
}

export function renderSitemap(articles, existingSitemap) {
  const entry = (path, updated) => {
    const date = updated && new Date(updated);
    const lastmod = date && Number.isFinite(date.getTime()) ? `<lastmod>${date.toISOString()}</lastmod>` : '';
    return `<url><loc>${escapeHtml(`${ORIGIN}${path}`)}</loc>${lastmod}</url>`;
  };
  const blogEntries = `${entry('/blog')}${articles.map((article) => entry(articlePath(article.slug), article.updated || article.updated_at)).join('')}`;
  if (existingSitemap?.includes('</urlset>')) {
    return existingSitemap.replace('</urlset>', `${blogEntries}</urlset>`);
  }
  return `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${PUBLIC_PAGES.map((page) => entry(page.path)).join('')}${blogEntries}</urlset>`;
}
