/**
 * Cities with site pages: all 81 provinces plus the coastal towns people search for. A page is published only when the
 * city's tile has data (`citiesWithData`), so coverage grows on its own as the pipeline processes more of Turkey.
 * `loc` = Turkish locative ("Ankara'da").
 */
import { tileId, type IndexFile } from '@clearspot/engine';

export interface City { slug: string; lat: number; lon: number; coastal: boolean; loc: string; names: Partial<Record<string, string>> & { default: string } }

const BACK = new Set(['a', 'ı', 'o', 'u']);
const FRONT = new Set(['e', 'i', 'ö', 'ü']);
const HARD = new Set(['ç', 'f', 'h', 'k', 'p', 's', 'ş', 't']);

/** "Ankara" → "Ankara'da", "Kars" → "Kars'ta", "Fethiye" → "Fethiye'de" (vowel harmony + hard-consonant assimilation). */
export function locative(name: string): string {
  const w = name.toLocaleLowerCase('tr');
  const vowel = [...w].reverse().find((c) => BACK.has(c) || FRONT.has(c)) ?? 'a';
  return `${name}'${HARD.has(w[w.length - 1]) ? 't' : 'd'}${BACK.has(vowel) ? 'a' : 'e'}`;
}

const ASCII: Record<string, string> = { ç: 'c', ğ: 'g', ı: 'i', i: 'i', ö: 'o', ş: 's', ü: 'u', â: 'a', î: 'i', û: 'u' };
export const slugify = (name: string) => [...name.toLocaleLowerCase('tr')].map((c) => ASCII[c] ?? c).join('').replace(/[^a-z0-9]+/g, '-');

type Row = [name: string, lat: number, lon: number, coastal?: boolean, names?: Partial<Record<string, string>>];
const ROWS: Row[] = [
  ['Ankara', 39.925, 32.837, false, { ru: 'Анкара', ar: 'أنقرة', 'zh-Hans': '安卡拉' }],
  ['Muğla', 37.215, 28.364, false, { ru: 'Мугла', ar: 'موغلا', 'zh-Hans': '穆拉' }],
  ['Bodrum', 37.035, 27.43, true, { ru: 'Бодрум', ar: 'بودروم', 'zh-Hans': '博德鲁姆' }],
  ['Fethiye', 36.62, 29.115, true, { ru: 'Фетхие', ar: 'فتحية', 'zh-Hans': '费特希耶' }],
  ['Marmaris', 36.855, 28.27, true, { ru: 'Мармарис', ar: 'مرمريس', 'zh-Hans': '马尔马里斯' }],
  ['Datça', 36.73, 27.69, true, { ru: 'Датча', ar: 'داتشا', 'zh-Hans': '达特恰' }],
  ['İstanbul', 41.01, 28.98, true, { ru: 'Стамбул', ar: 'إسطنبول', 'zh-Hans': '伊斯坦布尔', en: 'Istanbul' }],
  ['İzmir', 38.42, 27.14, true, { ru: 'Измир', ar: 'إزمير', 'zh-Hans': '伊兹密尔', en: 'Izmir' }],
  ['Antalya', 36.89, 30.71, true, { ru: 'Анталья', ar: 'أنطاليا', 'zh-Hans': '安塔利亚' }],
  ['Adana', 37.0, 35.32], ['Adıyaman', 37.76, 38.28], ['Afyonkarahisar', 38.76, 30.54], ['Ağrı', 39.72, 43.05], ['Amasya', 40.65, 35.83],
  ['Artvin', 41.18, 41.82], ['Aydın', 37.85, 27.84], ['Balıkesir', 39.65, 27.88], ['Bilecik', 40.14, 29.98], ['Bingöl', 38.88, 40.5],
  ['Bitlis', 38.4, 42.11], ['Bolu', 40.74, 31.61], ['Burdur', 37.72, 30.29], ['Bursa', 40.19, 29.06], ['Çanakkale', 40.15, 26.41, true],
  ['Çankırı', 40.6, 33.62], ['Çorum', 40.55, 34.95], ['Denizli', 37.78, 29.09], ['Diyarbakır', 37.91, 40.24], ['Edirne', 41.68, 26.56],
  ['Elazığ', 38.67, 39.22], ['Erzincan', 39.75, 39.49], ['Erzurum', 39.9, 41.27], ['Eskişehir', 39.78, 30.52], ['Gaziantep', 37.07, 37.38],
  ['Giresun', 40.91, 38.39, true], ['Gümüşhane', 40.46, 39.48], ['Hakkari', 37.58, 43.74], ['Hatay', 36.2, 36.16], ['Isparta', 37.76, 30.55],
  ['Mersin', 36.81, 34.64, true], ['Kars', 40.6, 43.1], ['Kastamonu', 41.38, 33.78], ['Kayseri', 38.73, 35.48], ['Kırklareli', 41.73, 27.22],
  ['Kırşehir', 39.15, 34.16], ['Kocaeli', 40.77, 29.92, true], ['Konya', 37.87, 32.48], ['Kütahya', 39.42, 29.98], ['Malatya', 38.35, 38.31],
  ['Manisa', 38.61, 27.43], ['Kahramanmaraş', 37.58, 36.93], ['Mardin', 37.31, 40.74], ['Muş', 38.95, 41.5], ['Nevşehir', 38.62, 34.71],
  ['Niğde', 37.97, 34.68], ['Ordu', 40.98, 37.88, true], ['Rize', 41.02, 40.52, true], ['Sakarya', 40.78, 30.4], ['Samsun', 41.29, 36.33, true],
  ['Siirt', 37.93, 41.94], ['Sinop', 42.03, 35.15, true], ['Sivas', 39.75, 37.02], ['Tekirdağ', 40.98, 27.51, true], ['Tokat', 40.31, 36.55],
  ['Trabzon', 41.0, 39.72, true], ['Tunceli', 39.11, 39.55], ['Şanlıurfa', 37.16, 38.79], ['Uşak', 38.68, 29.41], ['Van', 38.49, 43.38],
  ['Yozgat', 39.82, 34.81], ['Zonguldak', 41.45, 31.79, true], ['Aksaray', 38.37, 34.03], ['Bayburt', 40.26, 40.23], ['Karaman', 37.18, 33.22],
  ['Kırıkkale', 39.85, 33.51], ['Batman', 37.89, 41.13], ['Şırnak', 37.52, 42.46], ['Bartın', 41.63, 32.34], ['Ardahan', 41.11, 42.7],
  ['Iğdır', 39.92, 44.04], ['Yalova', 40.66, 29.27, true], ['Karabük', 41.2, 32.62], ['Kilis', 36.72, 37.12], ['Osmaniye', 37.07, 36.25],
  ['Düzce', 40.84, 31.16],
  // coastal towns
  ['Kaş', 36.2, 29.64, true], ['Kalkan', 36.27, 29.41, true], ['Alanya', 36.54, 32.0, true], ['Side', 36.77, 31.39, true], ['Kemer', 36.6, 30.56, true],
  ['Çeşme', 38.32, 26.3, true], ['Ayvalık', 39.32, 26.69, true], ['Kuşadası', 37.86, 27.26, true], ['Didim', 37.38, 27.27, true],
  ['Göcek', 36.75, 28.94, true], ['Dalyan', 36.83, 28.64, true], ['Akyaka', 37.05, 28.33, true], ['Bozcaada', 39.84, 26.07, true],
  ['Gökçeada', 40.2, 25.91, true], ['Assos', 39.49, 26.34, true], ['Amasra', 41.75, 32.39, true],
];

export const CITIES: City[] = ROWS.map(([name, lat, lon, coastal = false, names = {}]) =>
  ({ slug: slugify(name), lat, lon, coastal, loc: locative(name), names: { default: name, ...names } }));

/** Cities whose tile already has places: these get pages. */
export const citiesWithData = (index: Pick<IndexFile, 'tiles'> | null) => CITIES.filter((c) => !!index?.tiles[tileId(c.lat, c.lon)]?.static);
/** Coastal cities whose tile has sea forecasts: these get a cove page. */
export const coveCitiesWithData = (index: Pick<IndexFile, 'tiles'> | null) =>
  citiesWithData(index).filter((c) => c.coastal && !!index?.tiles[tileId(c.lat, c.lon)]?.sea);

export const citySlug = (s: string) => CITIES.find((c) => c.slug === s) ?? null;
/** The city as it reads inside a sentence of the given language. */
export const cityIn = (c: City, lang: string) => (lang === 'tr' ? c.loc : c.names[lang] ?? c.names.default);
export const cityName = (c: City, lang: string) => c.names[lang] ?? c.names.default;
