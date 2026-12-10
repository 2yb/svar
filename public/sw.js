const CACHE_NAME = "svar-shell-v4";
const OFFLINE_SHELL = "/__svar_offline_shell__";
const offlineHtml = `<!doctype html>
<html lang="hi"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="theme-color" content="#245c48"><title>SVAR — Offline</title>
<style>body{margin:0;min-height:100dvh;display:grid;place-items:center;padding:24px;box-sizing:border-box;background:#f8f6f0;color:#182c26;font:16px/1.6 system-ui,sans-serif}main{max-width:28rem}h1{font-size:1.75rem}a{color:#285c4b}</style>
</head><body><main><strong>SVAR</strong><h1>इंटरनेट उपलब्ध नहीं है</h1>
<p>प्रोजेक्ट खोलने के लिए इंटरनेट से जुड़ें और फिर कोशिश करें।</p>
<p>You’re offline. Reconnect to open your project.</p>
<a href="/">फिर कोशिश करें / Try again</a></main></body></html>`;

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    await cache.put(OFFLINE_SHELL, new Response(offlineHtml, {
      headers: { "Content-Type": "text/html; charset=utf-8" },
    }));
    await cache.addAll(["/icon.svg", "/icon-192.png", "/icon-512.png"]);
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) =>
            (key.startsWith("svar-shell-") || key.startsWith("svarp-shell-")) &&
            key !== CACHE_NAME
          )
          .map((key) => caches.delete(key)),
      ),
    ),
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;

  if (event.request.mode === "navigate") {
    event.respondWith(
      fetch(event.request)
        .catch(async () => {
          const cached = await caches.match(OFFLINE_SHELL);
          return cached ?? new Response(offlineHtml, {
            status: 503,
            headers: { "Content-Type": "text/html; charset=utf-8" },
          });
        }),
    );
    return;
  }

  if (
    url.pathname.startsWith("/_next/static/") ||
    ["/icon.svg", "/icon-192.png", "/icon-512.png"].includes(url.pathname)
  ) {
    event.respondWith((async () => {
      try {
        const response = await fetch(event.request);
        if (response.ok) {
          const cache = await caches.open(CACHE_NAME);
          await cache.put(event.request, response.clone());
        }
        return response;
      } catch (error) {
        const cached = await caches.match(event.request);
        if (cached) return cached;
        throw error;
      }
    })());
  }
});
