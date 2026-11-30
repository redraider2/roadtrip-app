import { build } from 'esbuild';
import { execFileSync } from 'node:child_process';

// Vercel's instrumented CommonJS loader cannot require the sanitizer's ESM
// parser, even on Node 24. Bundle that package boundary into native ESM.
await build({
  entryPoints: ['lib/blog-handler.mjs'],
  outfile: '.blog-runtime/handler.mjs',
  bundle: true,
  platform: 'node',
  target: 'node24',
  format: 'esm',
  banner: { js: "import { createRequire as blogCreateRequire } from 'node:module'; const require = blogCreateRequire(import.meta.url);" },
});

// Reproduce the loader restriction during every production build, rather
// than allowing a successful build with a function that cannot start.
execFileSync(process.execPath, ['--no-experimental-require-module', '--input-type=module', '-e',
  "const {default: handler}=await import('./api/blog.js'); if(typeof handler!=='function') throw new Error('Blog handler did not load');"],
{ stdio: 'inherit' });
console.log('Blog runtime bundle passed its startup check.');
