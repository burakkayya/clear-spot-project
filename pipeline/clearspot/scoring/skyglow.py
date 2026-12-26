"""How bright city light makes the night sky overhead: every light within 300 km adds to it, fading with distance.

Same form as Walker's law and Duriscoe et al. 2018 (doi:10.1016/j.jqsrt.2018.04.028): sum of radiance × distance^-β.
β and the smoothing height are fitted so that the share of Türkiye's area above each brightness level matches the New World
Atlas of Artificial Night Sky Brightness (Falchi et al. 2016, table 2: 87.4 / 25.7 / 2.2 / 0.3 % of the area above
14 / 87 / 688 / 3000 µcd/m²; the fit gives 87.3 / 26.1 / 2.5 / 0.3). That atlas shows 2014 after midnight, so the gain is
SINCE_ATLAS times the fitted one: Türkiye's lights grew by 80 % from 2012 to 2019 (Yerli et al. 2021) and evenings are brighter.
Check on the ground: Çukurova University campus 18.8 against a measured median of 18.7 mag/arcsec² (Yeşiltaş et al. 2023);
Ege University Observatory 20.0 against about 19 (Devlen 2018), so town edges may be up to a magnitude brighter than shown.
"""
from __future__ import annotations

import numpy as np

SINCE_ATLAS = 2.0
BETA, HEIGHT_KM, GAIN = 3.05, 1.10, 0.077 * SINCE_ATLAS
REACH_KM = 300
NATURAL_MAG = 22.0  # moonless sky without any artificial light, mag/arcsec²
CRS = "+proj=laea +lat_0=39 +lon_0=35.25 +units=m"


def artificial_ratio(radiance_1km: np.ndarray, reach: int = REACH_KM) -> np.ndarray:
    """Artificial ÷ natural brightness at the zenith for a 1 km grid of upward radiance (nW/cm²/sr)."""
    from scipy.signal import fftconvolve

    y, x = np.mgrid[-reach:reach + 1, -reach:reach + 1]
    d2 = (x * x + y * y).astype("float64")
    kernel = np.where(d2 <= reach * reach, GAIN * (d2 + HEIGHT_KM ** 2) ** (-BETA / 2), 0.0)
    return np.clip(fftconvolve(radiance_1km, kernel, mode="same"), 0, None)


def to_mag(ratio) -> np.ndarray:
    """Sky brightness (mag/arcsec²; higher is darker) of a moonless, cloudless night."""
    return NATURAL_MAG - 2.5 * np.log10(1 + np.asarray(ratio))


class SkyGlow:
    """Zenith brightness anywhere inside `bounds`, computed once on a 1 km equal-area grid."""

    def __init__(self, radiance: np.ndarray, transform, crs, bounds: tuple[float, float, float, float]):
        from rasterio.transform import from_origin
        from rasterio.warp import Resampling, reproject, transform_bounds

        w, s, e, n = transform_bounds("EPSG:4326", CRS, *bounds, densify_pts=21)
        pad = REACH_KM * 1000
        self.x0, self.y0 = w - pad, n + pad
        shape = (int((n - s + 2 * pad) / 1000) + 1, int((e - w + 2 * pad) / 1000) + 1)
        grid = np.zeros(shape, "float32")
        reproject(radiance, grid, src_transform=transform, src_crs=crs, dst_transform=from_origin(self.x0, self.y0, 1000, 1000),
                  dst_crs=CRS, resampling=Resampling.average)
        self.mag = to_mag(artificial_ratio(grid))

    def at(self, lats, lons) -> np.ndarray:
        from rasterio.warp import transform as project
        from scipy.ndimage import map_coordinates

        x, y = project("EPSG:4326", CRS, np.ravel(lons).tolist(), np.ravel(lats).tolist())
        rc = [(self.y0 - np.array(y)) / 1000 - 0.5, (np.array(x) - self.x0) / 1000 - 0.5]
        return map_coordinates(self.mag, rc, order=1, mode="nearest").reshape(np.shape(lats))
