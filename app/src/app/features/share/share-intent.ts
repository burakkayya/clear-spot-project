/** Coordinates from text shared by another map app (geo: URI, Google/Apple Maps links). */
export interface SharedLocation { lat: number; lon: number; name: string | null }

const valid = (lat: number, lon: number) => Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180;
const PAIR = String.raw`(-?\d{1,2}(?:\.\d+)?),\s*(-?\d{1,3}(?:\.\d+)?)`;

export function parseSharedLocation(text: string): SharedLocation | null {
  const t = text.trim();
  let m = new RegExp(`^geo:${PAIR}`).exec(t);
  if (m) {
    const q = /[?&]q=([^&]+)/.exec(t);
    const name = q ? decodeURIComponent(q[1].replace(/\+/g, ' ')) : null;
    return valid(+m[1], +m[2]) ? { lat: +m[1], lon: +m[2], name: name && !new RegExp(`^${PAIR}$`).test(name) ? name : null } : null;
  }
  const label = t.split(/\s+https?:\/\//)[0].trim();
  const nameFromText = /^https?:\/\//.test(t) ? null : label || null;
  m = new RegExp(`@${PAIR}`).exec(t) ?? new RegExp(`[?&]ll=${PAIR}`).exec(t) ?? new RegExp(`[?&]q=${PAIR}`).exec(t);
  if (!m || !valid(+m[1], +m[2])) return null;
  const q = /[?&]q=([^&\d-][^&]*)/.exec(t);
  return { lat: +m[1], lon: +m[2], name: nameFromText ?? (q ? decodeURIComponent(q[1].replace(/\+/g, ' ')) : null) };
}
