"""Data source adapters. Each returns xarray objects or raises LayerDisabled."""


class LayerDisabled(RuntimeError):
    """Raised when a source needs credentials or data that are not available."""
