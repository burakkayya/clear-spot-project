"""Tests never see the real accounts or the real downloads: they must pass offline and must not spend anyone's quota."""
import os
import tempfile

for name in ("EUMETSAT_KEY", "EUMETSAT_SECRET", "EUMETSAT_API_TOKEN", "CMEMS_USER", "CMEMS_PASS", "CDSE_USER", "CDSE_PASS", "CMSAF_USER", "CMSAF_PASS",
             "R2_ACCOUNT_ID", "R2_ACCESS_KEY_ID", "R2_SECRET_ACCESS_KEY", "R2_BUCKET", "EMAIL", "EARTHDATA_USER", "EARTHDATA_PASS"):
    os.environ.pop(name, None)
os.environ["CLEARSPOT_RAW"] = tempfile.mkdtemp(prefix="clearspot-tests-")  # read when clearspot.config is first imported, after this file
