// Added to the app only for the screenshot run (run.sh): taps through the screens like a person and asks for a photo of each.
(async () => {
  const say = (path) => fetch(`http://localhost:8787${path}`, { method: 'POST' }).catch(() => undefined);
  const log = (m) => say(`/log?m=${encodeURIComponent(m)}`);
  addEventListener('error', (e) => log(`error ${e.message}`));
  addEventListener('unhandledrejection', (e) => log(`rejected ${e.reason?.message ?? e.reason}`));
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const until = async (what, ms = 40000) => {
    for (const end = Date.now() + ms; Date.now() < end; await wait(250)) {
      const e = document.querySelector(what);
      if (e) return e;
    }
    await log(`not found: ${what}`);
    return null;
  };
  const shot = async (name, ms = 3000) => {
    await wait(ms);
    await say(`/shot?name=${name}&note=${encodeURIComponent((document.querySelector('h1')?.textContent ?? '').trim())}`);
  };
  const tap = async (what) => (await until(what))?.click();
  const PLACE = 'cs-best-card a.place, .alts a';

  await until('cs-start h1');
  await shot('01-ilk-acilis');
  await tap('cs-start .more .btn');
  await until('section.sheet[aria-busy="false"] cs-best-card, section.sheet[aria-busy="false"] .empty');
  await shot('02-gunes', 7000);
  for (const [k, mode] of [['03', 'shade'], ['04', 'wind'], ['05', 'night']]) {
    await tap(`cs-mode-switch button.${mode}`);
    await shot(`${k}-${mode}`, 3500);
  }
  await tap('cs-mode-switch button.sun');
  await wait(1500);
  if (!document.querySelector(PLACE)) { await tap('cs-mode-switch button.night'); await wait(1500); } // no sun left today
  document.querySelector(PLACE)?.click();
  await until('cs-scene .frame.ready', 60000);
  await shot('06-yer-3b', 6000);
  document.scrollingElement?.scrollTo({ top: 700 });
  await shot('07-yer-tahmin', 2000);
  history.back();
  await tap('a[href="/settings"]');
  await shot('08-ayarlar');
  await say('/done');
})();
