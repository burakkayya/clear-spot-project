/** Cities with site pages (pilot regions now; the list grows with coverage). `loc` = Turkish locative ("Ankara'da"). */
export interface City { slug: string; lat: number; lon: number; coastal: boolean; loc: string; names: Partial<Record<string, string>> & { default: string } }

export const CITIES: City[] = [
  { slug: 'ankara', lat: 39.925, lon: 32.837, coastal: false, loc: "Ankara'da", names: { default: 'Ankara', ru: 'Анкара', ar: 'أنقرة', 'zh-Hans': '安卡拉' } },
  { slug: 'mugla', lat: 37.215, lon: 28.364, coastal: false, loc: "Muğla'da", names: { default: 'Muğla', ru: 'Мугла', ar: 'موغلا', 'zh-Hans': '穆拉' } },
  { slug: 'bodrum', lat: 37.035, lon: 27.43, coastal: true, loc: "Bodrum'da", names: { default: 'Bodrum', ru: 'Бодрум', ar: 'بودروم', 'zh-Hans': '博德鲁姆' } },
  { slug: 'fethiye', lat: 36.62, lon: 29.115, coastal: true, loc: "Fethiye'de", names: { default: 'Fethiye', ru: 'Фетхие', ar: 'فتحية', 'zh-Hans': '费特希耶' } },
  { slug: 'marmaris', lat: 36.855, lon: 28.27, coastal: true, loc: "Marmaris'te", names: { default: 'Marmaris', ru: 'Мармарис', ar: 'مرمريس', 'zh-Hans': '马尔马里斯' } },
  { slug: 'datca', lat: 36.73, lon: 27.69, coastal: true, loc: "Datça'da", names: { default: 'Datça', ru: 'Датча', ar: 'داتشا', 'zh-Hans': '达特恰' } },
];

export const citySlug = (s: string) => CITIES.find((c) => c.slug === s) ?? null;
/** The city as it reads inside a sentence of the given language. */
export const cityIn = (c: City, lang: string) => (lang === 'tr' ? c.loc : c.names[lang] ?? c.names.default);
export const cityName = (c: City, lang: string) => c.names[lang] ?? c.names.default;
