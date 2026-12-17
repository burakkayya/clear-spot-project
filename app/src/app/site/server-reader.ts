import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';

/** Reads published tile files from CLEARSPOT_DATA_DIR (default ../data/out) while prerendering. */
export async function readSiteFile(path: string): Promise<unknown> {
  const dir = process.env['CLEARSPOT_DATA_DIR'] ?? join(process.cwd(), '..', 'data', 'out');
  const raw = await readFile(join(dir, path));
  return JSON.parse((path.endsWith('.gz') ? gunzipSync(raw) : raw).toString('utf-8'));
}
