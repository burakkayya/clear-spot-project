import { CITIES, citiesWithData, coveCitiesWithData, locative, slugify } from './cities';

describe('city list', () => {
  it('writes the Turkish locative by vowel harmony and hard consonants', () => {
    expect(['Ankara', 'Muğla', 'Fethiye', 'Marmaris', 'Datça', 'Bodrum', 'Kars', 'Rize', 'Muş', 'Bitlis', 'Iğdır', 'Uşak', 'Çanakkale', 'Kırşehir', 'Bayburt']
      .map(locative)).toEqual(["Ankara'da", "Muğla'da", "Fethiye'de", "Marmaris'te", "Datça'da", "Bodrum'da", "Kars'ta", "Rize'de", "Muş'ta",
        "Bitlis'te", "Iğdır'da", "Uşak'ta", "Çanakkale'de", "Kırşehir'de", "Bayburt'ta"]);
  });
  it('makes ASCII slugs', () => {
    expect(['Çanakkale', 'Muğla', 'Iğdır', 'Şanlıurfa', 'İzmir', 'Gökçeada', 'Kuşadası'].map(slugify))
      .toEqual(['canakkale', 'mugla', 'igdir', 'sanliurfa', 'izmir', 'gokceada', 'kusadasi']);
  });
  it('covers all 81 provinces plus the coastal towns, pilot pages unchanged', () => {
    expect(CITIES.length).toBeGreaterThanOrEqual(81 + 15);
    expect(new Set(CITIES.map((c) => c.slug)).size).toBe(CITIES.length);
    for (const s of ['ankara', 'mugla', 'bodrum', 'fethiye', 'marmaris', 'datca']) expect(CITIES.some((c) => c.slug === s)).toBe(true);
  });
  it('publishes a city page only where its tile has data, cove pages only with sea data', () => {
    const index = { tiles: { t39_32: { static: 'x', live: 'x' }, t36_29: { static: 'x', sea: 'x' }, t37_27: { live: 'x' } } } as any;
    const slugs = citiesWithData(index).map((c) => c.slug);
    expect(slugs).toContain('ankara');
    expect(slugs).toContain('fethiye');
    expect(slugs).not.toContain('bodrum'); // t37_27 has no places yet
    expect(slugs).not.toContain('istanbul');
    expect(coveCitiesWithData(index).map((c) => c.slug)).toContain('fethiye');
    expect(coveCitiesWithData(index).map((c) => c.slug)).not.toContain('ankara');
  });
});
