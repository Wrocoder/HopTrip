"""Bounded ASGI body reader and per-process rate limit for one API worker."""

import logging
from collections import OrderedDict
from time import monotonic
from uuid import uuid4

from starlette.responses import JSONResponse

logger = logging.getLogger("hoptrip.requests")


class SecurityMiddleware:
    def __init__(self, app, *, rate_limit: int = 120, max_body: int = 65536,
                 explore_search_limit: int | None = None):
        self.app, self.rate_limit, self.max_body = app, rate_limit, max_body
        self.buckets: OrderedDict[str, tuple[float, int]] = OrderedDict()
        self.search_buckets: OrderedDict[str, tuple[float, int]] = OrderedDict()
        self.explore_search_limit = explore_search_limit

    @staticmethod
    def allow(buckets: OrderedDict[str, tuple[float, int]], key: str, limit: int) -> bool:
        now = monotonic()
        while buckets and next(iter(buckets.values()))[0] <= now - 60:
            buckets.popitem(last=False)
        start, count = buckets.get(key, (now, 0))
        if count >= limit or (key not in buckets and len(buckets) >= 10000):
            return False
        buckets[key] = (start, count + 1)
        return True

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http":
            return await self.app(scope, receive, send)
        request_id = uuid4().hex
        headers = [
            (b"x-request-id", request_id.encode()),
            (b"x-content-type-options", b"nosniff"),
            (b"referrer-policy", b"strict-origin-when-cross-origin"),
            (b"x-frame-options", b"DENY"),
            (b"cache-control", b"no-store"),
        ]

        async def secured_send(message):
            if message["type"] == "http.response.start":
                message["headers"] = list(message.get("headers", [])) + headers
                logger.info(
                    "request_id=%s method=%s status=%s",
                    request_id,
                    scope["method"],
                    message["status"],
                )
            await send(message)

        async def reject(code, detail, headers=None):
            await JSONResponse({"detail": detail}, status_code=code, headers=headers)(
                scope, receive, secured_send
            )

        path = scope.get("path", "")
        # Use the ASGI peer, which may be a shared reverse proxy.
        peer = (scope.get("client") or ("unknown",))[0]
        if (self.explore_search_limit is not None and scope["method"] == "GET"
                and path.rstrip("/") == "/api/v1/explore/cities"
                and not self.allow(self.search_buckets, peer, self.explore_search_limit)):
            return await reject(429, "Rate limit exceeded", {"Retry-After": "60"})
        if scope["method"] in ("POST", "PATCH") or path.startswith("/go/"):
            login = path == "/api/v1/editor/login"
            if login:
                peer = "editor-login:" + peer
            if not self.allow(self.buckets, peer, 5 if login else self.rate_limit):
                return await reject(429, "Rate limit exceeded")
            messages, size = [], 0
            while True:
                msg = await receive()
                if msg["type"] == "http.disconnect":
                    return
                size += len(msg.get("body", b""))
                if size > self.max_body:
                    return await reject(413, "Request too large")
                messages.append(msg)
                if not msg.get("more_body", False):
                    break

            async def buffered_receive():
                if messages:
                    return messages.pop(0)
                return await receive()

            return await self.app(scope, buffered_receive, secured_send)
        return await self.app(scope, receive, secured_send)
