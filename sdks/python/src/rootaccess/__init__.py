"""
RootAccess — Official Python SDK.

    from rootaccess import RootAccess
    ra = RootAccess(api_key="sk-ra-...")
    results = ra.search(query="restaurants paris 11", limit=10)

Sync + async API. Streaming via async iterators (`async for event in ra.crawl_stream(...)`).
"""

from .client import RootAccess, AsyncRootAccess, RootAccessError

__all__ = ["RootAccess", "AsyncRootAccess", "RootAccessError"]
__version__ = "0.1.0"
