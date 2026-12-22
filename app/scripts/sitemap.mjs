// Writes dist/app/browser/sitemap.xml (+ robots.txt) with hreflang alternates for every prerendered site page.
import { readdirSync, statSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
const OUT = new URL('../dist/app/browser/', import.meta.url).pathname.replace(/^\/([A-Z]:)/, '$1');
const BASE = process.env.CLEARSPOT_SITE_URL ?? 'https://clearspot.example';
const LANGS = ['en', 'tr', 'ru', 'de', 'ar', 'fr', 'es', 'it', 'zh-Hans'];
const pages = new Set();
const walk = (dir, rel) => {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, `${rel}/${name}`);
    else if (name === 'index.html' && rel) pages.add(rel.split('/').slice(2).join('/'));
  }
};
for (const l of LANGS) if (existsSync(join(OUT, l))) walk(join(OUT, l), `/${l}`);
const rows = [...pages].sort().flatMap((rest) => LANGS.map((l) => {
  const loc = `${BASE}/${l}${rest ? '/' + rest : ''}`;
  const alts = LANGS.map((a) => `    <xhtml:link rel="alternate" hreflang="${a}" href="${BASE}/${a}${rest ? '/' + rest : ''}"/>`).join('\n');
  return `  <url>\n    <loc>${loc}</loc>\n${alts}\n  </url>`;
}));
writeFileSync(join(OUT, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${rows.join('\n')}\n</urlset>\n`);
writeFileSync(join(OUT, 'robots.txt'), `User-agent: *\nAllow: /\nSitemap: ${BASE}/sitemap.xml\n`);
console.log(`sitemap: ${rows.length} urls`);
