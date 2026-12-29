# Which part of the app stops the drawing? Opens the app several times with one thing changed and counts frames. Sourced by run.sh.
cp -R "$APP" shots/whole.app
try() { # name, css, kind (app | html = no scripts of the app | bare = empty page), webgl (on | off)
  rm -rf "$APP" && cp -R shots/whole.app "$APP"
  python3 - "$APP/public/index.html" "$@" <<'P'
import json, re, sys
path, name, css, kind, gl = sys.argv[1:]
s = open(path, encoding='utf8').read().replace('<script src="tour.js"></script>', '')
if kind == 'html': s = re.sub(r'<script.*?</script>', '', s, flags=re.S)
if kind == 'bare': s = '<!doctype html><html><head></head><body><p>bare</body></html>'
probe = '''<script>(() => {
const name = %s, css = %s, gl = %s;
if (!gl) { const get = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (k, ...r) { return /webgl/.test(k) ? null : get.call(this, k, ...r); }; }
addEventListener('DOMContentLoaded', () => { const e = document.createElement('style'); e.textContent = css; document.head.append(e); });
let n = 0, last = 0; const f = () => { n++; last = performance.now(); requestAnimationFrame(f); }; requestAnimationFrame(f);
const say = () => fetch('http://localhost:8787/log?m=' + encodeURIComponent(`${name}: ${n} frames, last at ${Math.round(last)} of ${Math.round(performance.now())} ms, ${document.visibilityState}, h1 ${document.querySelector('h1')?.textContent?.trim()}`), { method: 'POST' });
setTimeout(say, 3000); setTimeout(say, 10000);
})()</script>''' % (json.dumps(name), json.dumps(css), json.dumps(gl == 'on'))
open(path, 'w', encoding='utf8').write(s.replace('<head>', '<head>' + probe, 1))
P
  codesign --force --sign - --entitlements app/ios/App/App/App.entitlements "$APP" 2>/dev/null
  xcrun simctl install "$PHONE" "$APP" && xcrun simctl launch "$PHONE" app.clearspot -AppleLanguages "(tr-TR)" -AppleLocale tr_TR
  sleep 13
  if [ "$1" = whole ]; then
    for p in $(pgrep -f 'WebKit.WebContent|WebKit.GPU|App.app/App'); do sample "$p" 2 -file "shots/sample-$p.txt" >/dev/null 2>&1 || true; done
  fi
  xcrun simctl io "$PHONE" screenshot "shots/part-${1// /-}.png" 2>/dev/null
  xcrun simctl terminate "$PHONE" app.clearspot || true
}
try bare '' bare off
try whole '' app off
try 'html only' '' html off
try 'no sky' '.sky{display:none!important}' app off
try 'no motion' '*,*::before,*::after,:root{animation:none!important;transition:none!important}' app off
try 'no mask' '*{mask-image:none!important;-webkit-mask-image:none!important}' app off
try 'no shadow' '*{box-shadow:none!important}' app off
try 'nothing shown' 'body>*{display:none!important}' app off
try 'with webgl' '' app on
rm -rf "$APP" && mv shots/whole.app "$APP"
