// __ASSETS__ and __VERSION__ are replaced at build time.
const CACHE = "shell-__VERSION__";
const ASSETS = __ASSETS__;

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(ASSETS.map((url) => new Request(url, { cache: "reload" })))));
});

// The new version waits until the person accepts it.
self.addEventListener("message", (event) => {
  if (event.data === "SKIP_WAITING") self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(
      keys.filter((key) => key.startsWith("shell-") && key !== CACHE).map((key) => caches.delete(key)),
    )),
  );
  self.clients.claim();
});

// A page that does not answer within this time is replaced by the saved one, so a poor connection never delays the opening
const PAGE_WAIT = 1500;

function freshPage(request) {
  const timeout = new AbortController();
  const timer = setTimeout(() => timeout.abort(), PAGE_WAIT);
  return fetch(request, { cache: "no-cache", signal: timeout.signal })
    .then((response) => (response.ok ? response : Promise.reject(new Error("bad page"))))
    .finally(() => clearTimeout(timer));
}

// Pages come from the network first, other shell files are cache first,
// and API calls always go to the network
self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET" || new URL(request.url).origin !== self.location.origin) return;
  if (request.mode === "navigate") {
    // Online: always the newest page, so nobody is stuck on an old version
    // Offline or slow: the saved shell
    event.respondWith(freshPage(request).catch(() => caches.match("./index.html", { ignoreVary: true })));
    return;
  }
  event.respondWith(caches.match(request, { ignoreVary: true }).then((hit) => hit ?? fetch(request)));
});
