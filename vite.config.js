import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import blogHandler from "./lib/blog-handler.mjs";
import { generateSitemap } from "./scripts/generate-sitemap.mjs";
import { PUBLIC_PAGES } from "./src/screens/publicPages.js";
import { structuredDataScript } from "./src/screens/siteStructuredData.js";
import { generateInformationPages } from "./scripts/generate-information-pages.mjs";

function blogRoutes() {
  const install = (server) => {
    server.middlewares.use((req, res, next) => {
      const url = new URL(req.url, 'http://localhost');
      if (url.pathname === '/blog' || url.pathname === '/blog/') req.url = '/api/blog';
      else if (url.pathname.startsWith('/blog/')) {
        try { req.url = `/api/blog?${new URLSearchParams({ slug: decodeURIComponent(url.pathname.slice(6)) })}`; }
        catch { res.statusCode = 404; return res.end('Page not found'); }
      } else if (url.pathname === '/sitemap.xml') req.url = '/api/blog?view=sitemap';
      else if (url.pathname !== '/api/blog') return next();
      Promise.resolve(blogHandler(req, res)).catch(() => {
        res.statusCode = 503;
        res.end('Blog temporarily unavailable');
      });
    });
  };
  return { name: 'heycatch-blog', configureServer: install, configurePreviewServer: install };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'HEYCATCH_');
  if (env.HEYCATCH_API_KEY) process.env.HEYCATCH_API_KEY = env.HEYCATCH_API_KEY;
  return ({
  base: mode === "github-pages" ? "/roadtrip-app/" : "/",
  plugins: [react(), blogRoutes(), {
    name: "canonical-sitemap",
    apply: "build",
    async generateBundle() {
      const { sitemap } = await generateSitemap();
      this.emitFile({ type: "asset", fileName: "site-sitemap.xml", source: sitemap });
    },
  }, {
    name: "linked-information-pages",
    apply: "build",
    enforce: "post",
    async generateBundle(_options, bundle) {
      const base = mode === "github-pages" ? "/roadtrip-app/" : "/";
      const stylesheets = Object.keys(bundle).filter((file) => file.endsWith(".css"));
      const { pages, homeLinks, mainNavigation } = await generateInformationPages(stylesheets, base);
      const index = bundle["index.html"];
      if (!index || !String(index.source).includes("<!-- planning-information-links -->")) {
        throw new Error("Homepage internal-link insertion point is missing.");
      }
      index.source = String(index.source).replace("</head>", `${structuredDataScript(PUBLIC_PAGES.find((page) => page.id === "home"))}</head>`);
      index.source = String(index.source).replace("<!-- planning-information-links -->", homeLinks);
      if (!String(index.source).includes("<!-- planning-main-navigation -->")) throw new Error("Homepage main-navigation insertion point is missing.");
      index.source = String(index.source).replace("<!-- planning-main-navigation -->", mainNavigation);
      for (const page of pages) this.emitFile({ type: "asset", fileName: page.path.slice(1), source: page.html });
    },
  }],
});
});
