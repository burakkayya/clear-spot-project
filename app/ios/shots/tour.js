// Added to the app only for the screenshot run (run.sh): taps through the screens like a person and asks for a photo of each.
(async () => {
  const plain = localStorage.getItem('shots.plain') === '1'; // second round: without WebGL
  if (plain) {
    const get = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (kind, ...rest) { return /webgl/.test(kind) ? null : get.call(this, kind, ...rest); };
  }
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

  // location is allowed beforehand (nobody can tap the system's question), so the app opens at the station
  await until('section.sheet[aria-busy="false"] cs-best-card, section.sheet[aria-busy="false"] .empty');
  let frames = 0;
  const count = () => { frames++; requestAnimationFrame(count); };
  requestAnimationFrame(count);
  await wait(5000);
  const gl = document.createElement('canvas').getContext('webgl2');
  await log(`frames in 5 s: ${frames}, page ${document.visibilityState} ${innerWidth}x${innerHeight}, webgl ${gl?.getParameter(gl.VERSION)}, body ${getComputedStyle(document.body).backgroundColor}, saved ${plain}`);
  if (!plain) { await shot('00-webgl', 5000); localStorage.setItem('shots.plain', '1'); location.reload(); return; }
  await shot('02-gunes');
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
