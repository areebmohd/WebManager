// Only handle navigation. Never cache workspace data or intercept sync writes.
self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (
    request.mode !== "navigate" ||
    request.method !== "GET" ||
    new URL(request.url).pathname !== "/"
  )
    return;
  event.respondWith(
    fetch(request).catch(
      () =>
        new Response(
          '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>WebManager offline</title><style>body{background:#060913;color:white;font:16px system-ui;text-align:center;padding:25vh 20px}p{color:#bcc4de}a{display:inline-block;background:#4c50ed;border-radius:12px;color:white;padding:12px 24px;text-decoration:none}</style><h1>WebManager</h1><p>Connect to the internet to open your workspace.</p><a href="/">Try again</a></html>',
          {
            headers: {
              "Content-Type": "text/html; charset=utf-8",
              "Cache-Control": "no-store",
            },
          },
        ),
    ),
  );
});
