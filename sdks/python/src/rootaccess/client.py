"""
RootAccess client — sync + async, streaming SSE supporté.

19 endpoints couverts. Voir README.md pour la liste complète et exemples.
"""

from __future__ import annotations

import json
from typing import Any, AsyncIterator, Dict, Iterator, List, Optional, Union

import httpx

__all__ = ["RootAccess", "AsyncRootAccess", "RootAccessError", "SseEvent"]

_DEFAULT_BASE_URL = "https://api.rootaccess.io"
_DEFAULT_TIMEOUT = 60.0
_USER_AGENT = "rootaccess-python/0.1.0"


class RootAccessError(Exception):
    """Raised on non-2xx responses from RootAccess API."""

    def __init__(self, status: int, code: str, message: str, details: Any = None):
        super().__init__(f"[{status}] {code}: {message}")
        self.status = status
        self.code = code
        self.message = message
        self.details = details


class SseEvent(dict):
    """SSE event with `event` (str) + `data` (parsed JSON or raw str)."""

    @property
    def event(self) -> str:
        return self["event"]

    @property
    def data(self) -> Any:
        return self["data"]


def _build_headers(api_key: str) -> Dict[str, str]:
    headers = {
        "Content-Type": "application/json",
        "Accept": "application/json",
        "User-Agent": _USER_AGENT,
    }
    # JWT (eyJ...) → Bearer, sinon API key → X-API-Key
    if api_key.startswith("eyJ"):
        headers["Authorization"] = f"Bearer {api_key}"
    else:
        headers["X-API-Key"] = api_key
    return headers


def _raise_for_status(resp: httpx.Response) -> None:
    if 200 <= resp.status_code < 300:
        return
    body = resp.text
    parsed: Optional[Dict[str, Any]] = None
    try:
        parsed = resp.json()
    except Exception:
        pass
    raise RootAccessError(
        status=resp.status_code,
        code=str(parsed.get("error", resp.status_code)) if parsed else str(resp.status_code),
        message=parsed.get("message", body[:200]) if parsed else (body[:200] or resp.reason_phrase),
        details=parsed,
    )


def _parse_sse_block(raw: str) -> Optional[SseEvent]:
    event_name: Optional[str] = None
    data_payload: Optional[str] = None
    for line in raw.split("\n"):
        if line.startswith("event:"):
            event_name = line[6:].strip()
        elif line.startswith("data:"):
            data_payload = (data_payload or "") + line[5:].lstrip()
    if data_payload is None:
        return None
    try:
        parsed = json.loads(data_payload)
    except json.JSONDecodeError:
        parsed = data_payload
    name = event_name or (parsed.get("event") if isinstance(parsed, dict) else None) or "message"
    return SseEvent(event=name, data=parsed)


# ─── Sync client ────────────────────────────────────────────────────────────


class RootAccess:
    """Synchronous client. Use `AsyncRootAccess` for async/streaming."""

    def __init__(
        self,
        api_key: str,
        base_url: str = _DEFAULT_BASE_URL,
        timeout: float = _DEFAULT_TIMEOUT,
        client: Optional[httpx.Client] = None,
    ):
        if not api_key:
            raise ValueError("api_key is required")
        self._headers = _build_headers(api_key)
        self._base_url = base_url.rstrip("/")
        self._client = client or httpx.Client(timeout=timeout, headers=self._headers)
        self._owns_client = client is None

    def __enter__(self) -> "RootAccess":
        return self

    def __exit__(self, *exc) -> None:
        if self._owns_client:
            self._client.close()

    def _post(self, path: str, body: Any) -> Any:
        resp = self._client.post(self._base_url + path, json=body)
        _raise_for_status(resp)
        return resp.json()

    def _get(self, path: str) -> Any:
        resp = self._client.get(self._base_url + path)
        _raise_for_status(resp)
        return resp.json()

    def _delete(self, path: str) -> None:
        resp = self._client.delete(self._base_url + path)
        _raise_for_status(resp)

    def _post_sse(self, path: str, body: Any) -> Iterator[SseEvent]:
        with self._client.stream(
            "POST",
            self._base_url + path,
            json=body,
            headers={"Accept": "text/event-stream"},
        ) as resp:
            _raise_for_status(resp)
            buf = ""
            for chunk in resp.iter_text():
                buf += chunk
                while "\n\n" in buf:
                    raw, _, buf = buf.partition("\n\n")
                    evt = _parse_sse_block(raw)
                    if evt is not None:
                        yield evt

    # ─── 19 endpoints ──────────────────────────────────────────────────────

    def search(self, **kwargs) -> Any: return self._post("/v1/search", kwargs)
    def scrape(self, **kwargs) -> Any: return self._post("/v1/scrape", kwargs)
    def crawl(self, **kwargs) -> Any: return self._post("/v1/crawl", kwargs)
    def crawl_stream(self, **kwargs) -> Iterator[SseEvent]:
        return self._post_sse("/v1/crawl/stream", kwargs)
    def map(self, **kwargs) -> Any: return self._post("/v1/map", kwargs)
    def answer(self, **kwargs) -> Any: return self._post("/v1/answer", kwargs)
    def answer_stream(self, **kwargs) -> Iterator[SseEvent]:
        return self._post_sse("/v1/answer", {**kwargs, "stream": True})
    def transcript(self, **kwargs) -> Any: return self._post("/v1/transcript", kwargs)
    def documents(self, **kwargs) -> Any: return self._post("/v1/documents/parse", kwargs)
    def maps_search(self, **kwargs) -> Any: return self._post("/v1/maps/search", kwargs)
    def maps_reviews(self, **kwargs) -> Any: return self._post("/v1/maps/reviews", kwargs)
    def maps_job(self, **kwargs) -> Any: return self._post("/v1/maps/jobs", kwargs)
    def maps_job_status(self, id: str) -> Any: return self._get(f"/v1/maps/jobs/{id}")
    def embed(self, **kwargs) -> Any: return self._post("/v1/embed", kwargs)
    def route(self, **kwargs) -> Any: return self._post("/v1/route/classify", kwargs)
    def brand(self, **kwargs) -> Any: return self._post("/v1/brand", kwargs)
    def diff(self, **kwargs) -> Any: return self._post("/v1/diff", kwargs)
    def batch(self, **kwargs) -> Any: return self._post("/v1/batch", kwargs)
    def translate(self, **kwargs) -> Any: return self._post("/v1/translate", kwargs)
    def rephrase(self, **kwargs) -> Any: return self._post("/v1/rephrase", kwargs)
    def monitor_create(self, **kwargs) -> Any: return self._post("/v1/monitor", kwargs)
    def monitor_list(self) -> Any: return self._get("/v1/monitor")
    def monitor_get(self, id: str) -> Any: return self._get(f"/v1/monitor/{id}")
    def monitor_delete(self, id: str) -> None: self._delete(f"/v1/monitor/{id}")
    def list_models(self) -> Any: return self._get("/v1/models")


# ─── Async client ───────────────────────────────────────────────────────────


class AsyncRootAccess:
    """Async client with native async streaming SSE."""

    def __init__(
        self,
        api_key: str,
        base_url: str = _DEFAULT_BASE_URL,
        timeout: float = _DEFAULT_TIMEOUT,
        client: Optional[httpx.AsyncClient] = None,
    ):
        if not api_key:
            raise ValueError("api_key is required")
        self._headers = _build_headers(api_key)
        self._base_url = base_url.rstrip("/")
        self._client = client or httpx.AsyncClient(timeout=timeout, headers=self._headers)
        self._owns_client = client is None

    async def __aenter__(self) -> "AsyncRootAccess":
        return self

    async def __aexit__(self, *exc) -> None:
        if self._owns_client:
            await self._client.aclose()

    async def _post(self, path: str, body: Any) -> Any:
        resp = await self._client.post(self._base_url + path, json=body)
        _raise_for_status(resp)
        return resp.json()

    async def _get(self, path: str) -> Any:
        resp = await self._client.get(self._base_url + path)
        _raise_for_status(resp)
        return resp.json()

    async def _delete(self, path: str) -> None:
        resp = await self._client.delete(self._base_url + path)
        _raise_for_status(resp)

    async def _post_sse(self, path: str, body: Any) -> AsyncIterator[SseEvent]:
        async with self._client.stream(
            "POST",
            self._base_url + path,
            json=body,
            headers={"Accept": "text/event-stream"},
        ) as resp:
            _raise_for_status(resp)
            buf = ""
            async for chunk in resp.aiter_text():
                buf += chunk
                while "\n\n" in buf:
                    raw, _, buf = buf.partition("\n\n")
                    evt = _parse_sse_block(raw)
                    if evt is not None:
                        yield evt

    # ─── 19 endpoints (async) ──────────────────────────────────────────────

    async def search(self, **kwargs) -> Any: return await self._post("/v1/search", kwargs)
    async def scrape(self, **kwargs) -> Any: return await self._post("/v1/scrape", kwargs)
    async def crawl(self, **kwargs) -> Any: return await self._post("/v1/crawl", kwargs)
    def crawl_stream(self, **kwargs) -> AsyncIterator[SseEvent]:
        return self._post_sse("/v1/crawl/stream", kwargs)
    async def map(self, **kwargs) -> Any: return await self._post("/v1/map", kwargs)
    async def answer(self, **kwargs) -> Any: return await self._post("/v1/answer", kwargs)
    def answer_stream(self, **kwargs) -> AsyncIterator[SseEvent]:
        return self._post_sse("/v1/answer", {**kwargs, "stream": True})
    async def transcript(self, **kwargs) -> Any: return await self._post("/v1/transcript", kwargs)
    async def documents(self, **kwargs) -> Any: return await self._post("/v1/documents/parse", kwargs)
    async def maps_search(self, **kwargs) -> Any: return await self._post("/v1/maps/search", kwargs)
    async def maps_reviews(self, **kwargs) -> Any: return await self._post("/v1/maps/reviews", kwargs)
    async def maps_job(self, **kwargs) -> Any: return await self._post("/v1/maps/jobs", kwargs)
    async def maps_job_status(self, id: str) -> Any: return await self._get(f"/v1/maps/jobs/{id}")
    async def embed(self, **kwargs) -> Any: return await self._post("/v1/embed", kwargs)
    async def route(self, **kwargs) -> Any: return await self._post("/v1/route/classify", kwargs)
    async def brand(self, **kwargs) -> Any: return await self._post("/v1/brand", kwargs)
    async def diff(self, **kwargs) -> Any: return await self._post("/v1/diff", kwargs)
    async def batch(self, **kwargs) -> Any: return await self._post("/v1/batch", kwargs)
    async def translate(self, **kwargs) -> Any: return await self._post("/v1/translate", kwargs)
    async def rephrase(self, **kwargs) -> Any: return await self._post("/v1/rephrase", kwargs)
    async def monitor_create(self, **kwargs) -> Any: return await self._post("/v1/monitor", kwargs)
    async def monitor_list(self) -> Any: return await self._get("/v1/monitor")
    async def monitor_get(self, id: str) -> Any: return await self._get(f"/v1/monitor/{id}")
    async def monitor_delete(self, id: str) -> None: await self._delete(f"/v1/monitor/{id}")
    async def list_models(self) -> Any: return await self._get("/v1/models")
