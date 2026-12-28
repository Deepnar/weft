"""Request limits that hold with or without Redis.

Redis counts across processes. When it is off or down the counting moves into
this process instead of stopping, because "no broker" must not mean "unlimited
password guesses".
"""
from __future__ import annotations

import threading
import time

from app.config import settings
from app.services import redis_client

_lock = threading.Lock()
_counts: dict[tuple, tuple[int, float]] = {}  # key -> (count, window end)
_MAX_KEYS = 10_000


def allow(scope: str, identifier: str, limit: int, window: int) -> bool:
    """Count one attempt; False once ``limit`` per ``window`` seconds is passed."""
    if not settings.RATE_LIMIT_ENABLED:
        return True
    verdict = redis_client.check_rate_limit(scope, identifier, limit, window)
    if verdict is not None:
        return verdict
    now = time.monotonic()
    key = (scope, identifier)
    with _lock:
        if len(_counts) >= _MAX_KEYS:
            for old in [k for k, (_n, end) in _counts.items() if end <= now]:
                del _counts[old]
        count, end = _counts.get(key, (0, 0.0))
        if end <= now:
            count, end = 0, now + window
        _counts[key] = (count + 1, end)
        return count + 1 <= limit


def undo(scope: str, identifier: str, window: int) -> None:
    """Take back one attempt that turned out to be legitimate."""
    if not settings.RATE_LIMIT_ENABLED:
        return
    redis_client.undo_rate_limit(scope, identifier, window)
    with _lock:
        count, end = _counts.get((scope, identifier), (0, 0.0))
        if count:
            _counts[(scope, identifier)] = (count - 1, end)


def reset() -> None:
    """Forget the in-process counts (tests)."""
    with _lock:
        _counts.clear()
