// Fails when a language misses a key, has an unknown placeholder, or is mostly untranslated English.
import { readFileSync } from 'node:fs';
const LANGS = ['tr', 'ru', 'de', 'ar', 'fr', 'es', 'it', 'zh-Hans'];
const SAME_OK = new Set(['pct', 'place.ele', 'kind.park', 'home.travel', 'feedback.no', 'plan.place']);
const load = (l) => JSON.parse(readFileSync(new URL(`../src/i18n/${l}.json`, import.meta.url), 'utf-8'));
const en = load('en');
const keys = Object.keys(en).filter((k) => !k.startsWith('_'));
const ph = (s) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(',');
let bad = 0;
for (const l of LANGS) {
  const d = load(l);
  const missing = keys.filter((k) => !(k in d));
  const wrongPh = keys.filter((k) => k in d && ph(d[k]) !== ph(en[k]));
  const same = keys.filter((k) => d[k] === en[k] && !SAME_OK.has(k));
  if (missing.length || wrongPh.length || same.length > keys.length * 0.2) {
    bad++;
    console.error(`${l}: missing ${missing.length} ${missing.slice(0, 5)}; placeholders ${wrongPh.slice(0, 5)}; untranslated ${same.length}`);
  }
}
console.log(bad ? `i18n check failed for ${bad} language(s)` : `i18n ok: ${LANGS.length + 1} languages × ${keys.length} keys`);
process.exit(bad ? 1 : 0);
