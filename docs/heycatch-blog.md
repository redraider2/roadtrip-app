# HeyCatch blog integration

Routes: `/blog`, `/blog/{slug}`, `/sitemap.xml`.

The existing Vite/React trip planner is unchanged except for the conditional
Blog link in the shared main navigation. The blog uses a Vercel Node function (`api/blog.js`) to
render complete HTML with the existing logo, typography, warm-paper journey
palette and scarlet links. Article content stays in HeyCatch, not the database
or repository. The existing Render API does not need changes.

The existing static information pages use a small same-origin deferred script
to show/hide that same link as articles appear. Their content and essential
navigation continue to work without JavaScript.

## Configuration and local preview

Set `HEYCATCH_API_KEY` in the existing Vercel project's environment-variable
settings for Production and Preview, using the masked/sensitive value field.
Do not put it in browser code, a `VITE_` variable, Git, or a build command.
For local development, supply it through your shell's secret manager or an
ignored `.env.local` file. `.env.example` contains the variable name only.

Run `npm install`, then `npm run dev`. The Vite middleware serves the same
blog handlers used by Vercel; `npm run preview` also supports those routes.
`npm run build` does not contact HeyCatch and succeeds without a key.

## Publication

Deploy this branch to the **existing** Vercel project serving
`https://www.kickoffmiles.com`. Do not create a replacement site or deploy
these routes to GitHub Pages: the blog requires the included server function.
Vercel applies the route mappings in `vercel.json`.

Verify `/blog` on the production domain. With no published articles it returns
200 and an empty state; the homepage Blog link remains hidden. Articles and
navigation are refreshed every two minutes without a redeploy. The CDN can
serve a response for up to three minutes including background revalidation.
Process-local last-good responses are retained during temporary upstream
failures; a cold process has no stale copy. Revoked access clears the relevant
cache; confirmed missing posts return 404. Rate limits get one retry after a
short Retry-After; longer cooldowns defer retries until a later request.

After the first article is published, verify its real `/blog/{slug}` URL,
HTML source, canonical, metadata, table of contents and sitemap inclusion.
The runtime sitemap extends the existing build-generated sitemap, preserving
its public pages, real modification dates, and revision comment, and adds the
blog index and every published post. Existing robots.txt and security headers
are preserved. The Vercel function bundles `dist/site-sitemap.xml` for this purpose.

Once the production routes work, return to HeyCatch and click “I've done it”.
Do not mark it complete based only on a local preview.

## Checks

`npm test` includes fixtures for complete pagination, caching, concurrent
requests, sanitization, table-of-contents placement, metadata, RTL, safe
JSON-LD, rate limits, empty/error states and real HTTP status codes.
Fixtures are test data only and are never published as real articles.

The root package pins Node 24 for the sanitizer’s ESM parser dependency. The
build emits the base sitemap as `site-sitemap.xml`, leaving `/sitemap.xml`
free for the live blog sitemap rewrite (static files take precedence on Vercel).

The API entry imports a build-generated ESM bundle in `.blog-runtime/`. This
avoids Vercel instrumentation requiring an ESM parser from CommonJS. The
production build checks startup with Node’s require-ESM support disabled.
