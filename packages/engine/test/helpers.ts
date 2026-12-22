import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
export const FIX = resolve(__dirname, '../../../contracts/fixtures');
export const fixture = <T = any>(name: string): T => JSON.parse(readFileSync(resolve(FIX, name), 'utf-8'));
export const fixtureBytes = (name: string): Uint8Array => new Uint8Array(readFileSync(resolve(FIX, name)));
