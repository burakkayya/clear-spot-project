import numpy as np

from clearspot.scoring.comfort import comfort_class, feels_like
from clearspot.scoring.icing import icy
from clearspot.scoring.precip import rate_and_type


def test_sun_warms_feels_like():
    assert feels_like(np.array([15.0]), np.array([0.0]), np.array([500.0]))[0] > 15


def test_wind_cools_feels_like():
    assert feels_like(np.array([5.0]), np.array([10.0]), np.array([0.0]))[0] < 5


def test_comfort_class_boundaries():
    assert comfort_class(np.array([-20.0, -13.0, 0.0, 9.0, 20.0, 26.0, 30.0])).tolist() == [0, 1, 2, 3, 3, 3, 4]


def test_precip_rate_encoding_and_type():
    rate, ptype = rate_and_type(np.array([12.34, 0.0, 30.0, 2.0, 1.0]), np.array([1, 0, 5, 7, 3]))
    assert rate.dtype == np.uint8 and rate.tolist() == [123, 0, 254, 20, 10]
    assert ptype.tolist() == [1, 0, 2, 3, 1]


def test_icing():
    assert icy(np.array([0.5, 2.0]), np.array([1.0, 5.0])).tolist() == [True, False]
