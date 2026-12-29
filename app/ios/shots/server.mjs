// The data server for the simulator (byte ranges for the map files), plus /shot?name=… which photographs the phone and answers when done.
import { execFileSync } from 'node:child_process';
import { createReadStream, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { join, normalize } from 'node:path';

const [root, shots, phone] = process.argv.slice(2);
const open = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-expose-headers': 'Content-Length, Content-Range, ETag' };
const none = (res, code = 204) => res.writeHead(code, open).end();

createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost');
  if (req.method === 'OPTIONS') return none(res);
  if (url.pathname === '/shot') {
    const name = url.searchParams.get('name').replace(/[^\w-]/g, '');
    console.log('shot', name, '|', url.searchParams.get('note') ?? '');
    try { execFileSync('xcrun', ['simctl', 'io', phone, 'screenshot', join(shots, `${name}.png`)], { stdio: 'pipe', timeout: 30_000 }); } catch (e) { console.log('photo failed', String(e.stderr || e.message)); }
    return none(res);
  }
  if (url.pathname === '/log') { console.log('app:', url.searchParams.get('m')); return none(res); }
  if (url.pathname === '/stuck') { writeFileSync(join(shots, 'stuck'), ''); return none(res); }
  if (url.pathname === '/done') { writeFileSync(join(shots, 'done'), ''); return none(res); }
  const file = join(root, normalize(url.pathname));
  let size;
  try { size = statSync(file).size; } catch { console.log('404', url.pathname); return none(res, 404); }
  const m = /bytes=(\d+)-(\d*)/.exec(req.headers.range ?? '');
  const from = m ? Number(m[1]) : 0, to = m?.[2] ? Math.min(Number(m[2]), size - 1) : size - 1;
  res.writeHead(m ? 206 : 200, { ...open, ...(file.endsWith('.html') && { 'content-type': 'text/html' }), 'accept-ranges': 'bytes', 'content-length': to - from + 1, ...(m && { 'content-range': `bytes ${from}-${to}/${size}` }) });
  createReadStream(file, { start: from, end: to }).pipe(res);
}).listen(8787);
