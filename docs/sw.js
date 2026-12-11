// 앱 화면을 폰에 저장해 두고, 인터넷이 끊겨도 열리게 해요.
// 새 버전을 올리면 다음에 열 때 자동으로 바뀌어요 (먼저 인터넷에서 받아 보고, 안 되면 저장본 사용).
const CACHE = "ideanotes-web-v6";
const SHELL = ["./", "index.html", "app.js", "todo.js", "blocks.js", "manifest.webmanifest", "icon-192.png", "icon-512.png"];
self.addEventListener("install", (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener("activate", (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET" || new URL(req.url).origin !== self.location.origin) return; // 구글 로그인·드라이브 요청은 건드리지 않아요
  e.respondWith(fetch(req).then((res) => { if (res.ok) { const c = res.clone(); caches.open(CACHE).then((x) => x.put(req, c)); } return res; })
    .catch(() => caches.match(req, { ignoreSearch: true }).then((r) => r || caches.match("index.html"))));
});
