// Added to the app only for the screenshot run (run.sh): taps through the screens like a person and asks for a photo of each.
(async () => {
  // GitHub's Macs have no graphics card, so WebGL takes the whole phone down with it: first every screen without it, then the map, then 3D.
  const round = Number(localStorage.getItem('shots.round') ?? 0);
  if (round === 0) {
    const get = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (kind, ...rest) { return /webgl/.test(kind) ? null : get.call(this, kind, ...rest); };
  } else {
    Object.defineProperty(window, 'devicePixelRatio', { get: () => 1 });
    localStorage.setItem('cs.quality', 'low');
  }
  const next = (path) => { localStorage.setItem('shots.round', String(round + 1)); location.href = path; };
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

  await log(`round ${round} at ${location.pathname}`);
  if (round === 2) { // the place opened in the first round
    await until('cs-scene .frame.ready', 120000);
    await shot('10-yer-3b', 15000);
    await say('/done');
    return;
  }
  // location is allowed beforehand (nobody can tap the system's question), so the app opens at the station
  await until('section.sheet[aria-busy="false"] cs-best-card, section.sheet[aria-busy="false"] .empty', 60000);
  if (round === 1) { await shot('09-harita', 40000); next(localStorage.getItem('shots.place') ?? '/'); return; }
  let frames = 0;
  const count = () => { frames++; requestAnimationFrame(count); };
  requestAnimationFrame(count);
  await wait(5000);
  const ruler = document.body.appendChild(document.createElement('i'));
  ruler.style.cssText = 'position:fixed;visibility:hidden;padding:env(safe-area-inset-top) 0 env(safe-area-inset-bottom)';
  const { paddingTop, paddingBottom } = getComputedStyle(ruler);
  await log(`frames in 5 s: ${frames}, page ${innerWidth}x${innerHeight}, safe area ${paddingTop} ${paddingBottom}, search bar at ${document.querySelector('.top')?.getBoundingClientRect().top}`);
  await shot('02-gunes');
  if (frames < 3) { await say('/stuck'); return; }
  for (const [k, mode] of [['03', 'shade'], ['04', 'wind'], ['05', 'night']]) {
    await tap(`cs-mode-switch button.${mode}`);
    await shot(`${k}-${mode}`, 3500);
  }
  await tap('cs-mode-switch button.sun');
  await wait(1500);
  if (!document.querySelector(PLACE)) { await tap('cs-mode-switch button.night'); await wait(1500); } // no sun left today
  document.querySelector(PLACE)?.click();
  await wait(1500);
  localStorage.setItem('shots.place', location.pathname + location.search);
  await shot('06-yer');
  document.scrollingElement?.scrollTo({ top: 700 });
  await shot('07-yer-tahmin', 2000);
  history.back();
  await tap('a[href="/settings"]');
  await shot('08-ayarlar');
  next('/');
})();
