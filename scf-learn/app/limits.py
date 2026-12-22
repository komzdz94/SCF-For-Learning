"""Bound anonymous submissions before FastAPI buffers or parses JSON."""
from collections import OrderedDict, deque
from math import ceil
from threading import Lock
from time import monotonic

from starlette.responses import JSONResponse


class AttemptGuard:
    max_bytes = 1024
    max_clients = 10000

    def __init__(self, app):
        self.app = app
        self.windows = OrderedDict()
        self.lock = Lock()

    def retry_after(self, host):
        with self.lock:
            now = monotonic()
            while self.windows and next(iter(self.windows.values()))[-1] <= now - 60:
                self.windows.popitem(last=False)
            if host not in self.windows and len(self.windows) >= self.max_clients:
                return 60
            times = self.windows.setdefault(host, deque())
            while times and times[0] <= now - 60:
                times.popleft()
            if len(times) >= 10:
                return max(1, ceil(times[0] + 60 - now))
            times.append(now)
            self.windows.move_to_end(host)
            return 0

    async def __call__(self, scope, receive, send):
        if (scope["type"] != "http" or scope["method"] != "POST"
                or scope["path"].rstrip("/") != "/api/attempts"):
            return await self.app(scope, receive, send)

        # Uvicorn resolves forwarded addresses only for configured trusted proxies.
        host = (scope.get("client") or ("unknown",))[0]
        wait = self.retry_after(host)
        if wait:
            response = JSONResponse({"detail": "Too many attempts"}, 429, {"Retry-After": str(wait)})
            return await response(scope, receive, send)

        size = dict(scope["headers"]).get(b"content-length", b"0")
        too_large = JSONResponse({"detail": "Request too large"}, 413)
        if not size.isdigit() or len(size) > 10 or int(size) > self.max_bytes:
            return await too_large(scope, receive, send)
        body = bytearray()
        while True:
            message = await receive()
            if message["type"] == "http.disconnect":
                return
            chunk = message.get("body", b"")
            if len(body) + len(chunk) > self.max_bytes:
                return await too_large(scope, receive, send)
            body.extend(chunk)
            if not message.get("more_body"):
                break

        pending = True

        async def replay():
            nonlocal pending
            if pending:
                pending = False
                return {"type": "http.request", "body": bytes(body), "more_body": False}
            return await receive()

        await self.app(scope, replay, send)
