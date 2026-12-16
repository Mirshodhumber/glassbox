"""Glassbox API: ML pipelines that record every step as a live trace."""

from importlib.metadata import PackageNotFoundError, version

try:
    __version__ = version("glassbox-api")
except PackageNotFoundError:  # pragma: no cover - running from a source checkout
    __version__ = "0.0.0"
