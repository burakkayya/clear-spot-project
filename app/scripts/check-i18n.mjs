// Fails when a language misses a key, has an unknown placeholder, is mostly untranslated English,
// or makes a banned claim (clean/safe sea or water, health) — spec anti-goals, in every language.
import { readFileSync } from 'node:fs';
const LANGS = ['tr', 'ru', 'de', 'ar', 'fr', 'es', 'it', 'zh-Hans'];
const SAME_OK = new Set(['pct', 'place.ele', 'kind.park', 'home.travel', 'feedback.no', 'plan.place']);
const BANNED = {
  en: /clean (sea|water|beach)|safe (to swim|sea|water)|healthy/i,
  tr: /temiz (deniz|su)|güvenli (deniz|yüzme)|sağlıklı/i,
  ru: /чист(ая|ое|ые|ой|ую|ых) (вод|мор|бух)|самые чистые|безопасн(ое|ая) (мор|куп)/i,
  de: /sauber(e|es|en)? (Meer|Wasser|Bucht)|sicher(es)? (Baden|Meer)|gesund/i,
  ar: /(مياه|بحر) نظيف|آمن للسباحة/,
  fr: /(eau|mer) propre|baignade sûre|sain/i,
  es: /(agua|mar) limpi|baño seguro|saludable/i,
  it: /(acqua|mare) pulit|balneazione sicura|salutare/i,
  'zh-Hans': /干净的(海|水)|安全游泳|健康/,
};
const load = (l) => JSON.parse(readFileSync(new URL(`../src/i18n/${l}.json`, import.meta.url), 'utf-8'));
const en = load('en');
const keys = Object.keys(en).filter((k) => !k.startsWith('_'));
const ph = (s) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(',');
let bad = 0;
for (const l of ['en', ...LANGS]) {
  const d = load(l);
  const claims = Object.entries(d).filter(([k, v]) => !k.startsWith('_') && BANNED[l].test(v)).map(([k]) => k);
  if (claims.length) { bad++; console.error(`${l}: banned claim in ${claims}`); }
}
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
