"""In-memory sliding-window rate limits (ADR-0005). Counters live in this process: one instance, one worker."""
import ipaddress
import math
import time
from collections import deque
from collections.abc import Callable
from threading import Lock

from fastapi import HTTPException, Request, status

_MAX_KEYS = 10_000  # when exceeded, expired keys are dropped


def client_key(request: Request) -> str:
    """The visitor's address. An IPv6 visitor owns a whole /64, so the network is the key.

    uvicorn sets `request.client` from X-Forwarded-For, but only for proxies in FORWARDED_ALLOW_IPS.
    """
    host = request.client.host if request.client else "unknown"
    try:
        ip = ipaddress.ip_address(host)
    except ValueError:
        return host
    return str(ipaddress.ip_network((ip, 64), strict=False)) if ip.version == 6 else host


class RateLimiter:
    def __init__(self, limit: int, window_seconds: int, clock: Callable[[], float] = time.monotonic) -> None:
        self.limit, self.window, self._clock = limit, window_seconds, clock
        self._hits: dict[str, deque[float]] = {}
        self._lock = Lock()  # sync endpoints run in a thread pool

    def hit(self, key: str) -> None:
        """Count one attempt, or raise 429 (without counting it) when the key is over its limit."""
        now = self._clock()
        with self._lock:
            if len(self._hits) > _MAX_KEYS:
                self._hits = {k: q for k, q in self._hits.items() if q and q[-1] > now - self.window}
            hits = self._hits.setdefault(key, deque())
            while hits and hits[0] <= now - self.window:
                hits.popleft()
            if len(hits) >= self.limit:
                retry_after = max(1, math.ceil(hits[0] + self.window - now))
                raise HTTPException(
                    status.HTTP_429_TOO_MANY_REQUESTS,
                    "Too many attempts, please try again later",
                    headers={"Retry-After": str(retry_after)},
                )
            hits.append(now)

    def undo(self, key: str) -> None:
        """Give back the latest attempt (e.g. an order that was refused and not created)."""
        with self._lock:
            if self._hits.get(key):
                self._hits[key].pop()

    def reset(self, key: str | None = None) -> None:
        with self._lock:
            if key is None:
                self._hits.clear()
            else:
                self._hits.pop(key, None)
