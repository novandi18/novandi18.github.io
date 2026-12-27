/** Injects the server-rendered content and a strict CSP into dist/index.html, then checks the result. */
import { readFile, rm, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';

const CSP = [
  "default-src 'none'",
  "script-src 'self'",
  "style-src 'self'",
  "img-src 'self' data: blob:",
  "font-src 'self'",
  "connect-src 'self'",
  "base-uri 'none'",
  "form-action 'none'",
].join('; ');

const { render } = await import(pathToFileURL(resolve('.ssr/entry-server.js')).href);
const file = resolve('dist/index.html');
const template = await readFile(file, 'utf8');
const markup = render();

for (const marker of ['<!--app-->', '<!--csp-->']) {
  if (!template.includes(marker)) throw new Error(`dist/index.html is missing ${marker}`);
}
const html = template
  .replace('<!--csp-->', () => `<meta http-equiv="Content-Security-Policy" content="${CSP}" />`)
  .replace('<!--app-->', () => markup);

const problems = [];
if (/\sstyle="/.test(html)) problems.push('inline style attribute (blocked by the CSP)');
if (/<script(?![^>]*\bsrc=)/.test(html)) problems.push('inline script (blocked by the CSP)');
if (!markup.includes('Novandi')) problems.push('static identity is missing');
if (!markup.includes('/assets/images/cv/cv.pdf')) problems.push('static CV link is missing');
if (!markup.includes('mailto:')) problems.push('static contact link is missing');
if (problems.length) throw new Error(`Prerender check failed: ${problems.join('; ')}`);

await writeFile(file, html);
await rm(resolve('.ssr'), { recursive: true, force: true });
console.log(`prerendered dist/index.html (${(Buffer.byteLength(html) / 1024).toFixed(1)} kB)`);
