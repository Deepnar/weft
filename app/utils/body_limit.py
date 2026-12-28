"""Stop reading a request that is larger than anything the API accepts."""
from starlette.responses import JSONResponse

# The largest legitimate body is a 10 MB CSV file (app/router/import_csv.py).
MAX_BODY = 11 * 1024 * 1024


class BodyLimit:
    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http":
            return await self.app(scope, receive, send)
        declared = dict(scope["headers"]).get(b"content-length", b"0")
        if declared.isdigit() and int(declared) > MAX_BODY:
            return await JSONResponse(
                {"detail": "The request is too large"}, status_code=413,
            )(scope, receive, send)
        read = 0

        async def counted():
            nonlocal read
            message = await receive()
            read += len(message.get("body", b""))
            # A body sent in pieces declares no size. Past the limit the sender
            # is treated as gone, which ends the request.
            return message if read <= MAX_BODY else {"type": "http.disconnect"}

        await self.app(scope, counted, send)
