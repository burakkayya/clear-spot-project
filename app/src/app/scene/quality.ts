export type Quality = 'low' | 'mid' | 'high' | '2d';

export interface QualityProfile { grid: number; shadows: boolean; shadowMap: number; pixelRatio: number; treeSpacing: number; antialias: boolean }
export const PROFILES: Record<Exclude<Quality, '2d'>, QualityProfile> = {
  low: { grid: 48, shadows: false, shadowMap: 0, pixelRatio: 1.5, treeSpacing: 18, antialias: true },
  mid: { grid: 64, shadows: true, shadowMap: 1024, pixelRatio: 1.5, treeSpacing: 13, antialias: true },
  high: { grid: 96, shadows: true, shadowMap: 2048, pixelRatio: 2, treeSpacing: 9, antialias: true },
};

/** Setting wins; "auto" gives full effects, lighter ones on phones that report little memory, and 2D only without WebGL. */
export function pickQuality(setting: string | null, nav: { deviceMemory?: number } = navigator as { deviceMemory?: number }): Quality {
  if (setting === 'low' || setting === 'mid' || setting === 'high' || setting === '2d') return setting;
  try {
    const c = document.createElement('canvas');
    if (!(c.getContext('webgl2') ?? c.getContext('webgl'))) return '2d';
    const gb = nav.deviceMemory ?? 8; // not reported by Safari and Firefox
    return gb <= 2 ? 'low' : gb <= 4 ? 'mid' : 'high';
  } catch {
    return '2d';
  }
}
