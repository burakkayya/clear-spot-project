import numpy as np

from clearspot.scoring.inversion import fog_top_m

Z = {925: np.array([800.0]), 850: np.array([1480.0]), 700: np.array([3050.0]), 1000: np.array([110.0])}


def test_inversion_top_at_925_level():
    t = {1000: np.array([-1.0]), 925: np.array([4.0]), 850: np.array([1.0]), 700: np.array([-8.0])}
    top = fog_top_m(t, Z, lcc=np.array([0.9]), surface_ele_m=np.array([700.0]), t2m=np.array([-2.0]))
    assert top.dtype == np.uint16 and abs(int(top[0]) - 800) <= 100


def test_no_inversion_returns_zero():
    t = {1000: np.array([10.0]), 925: np.array([4.0]), 850: np.array([0.0]), 700: np.array([-8.0])}
    top = fog_top_m(t, Z, lcc=np.array([0.9]), surface_ele_m=np.array([700.0]), t2m=np.array([6.0]))
    assert top[0] == 0


def test_inversion_without_low_cloud_returns_zero():
    t = {1000: np.array([-1.0]), 925: np.array([4.0]), 850: np.array([1.0]), 700: np.array([-8.0])}
    top = fog_top_m(t, Z, lcc=np.array([0.2]), surface_ele_m=np.array([700.0]), t2m=np.array([-2.0]))
    assert top[0] == 0
