// Praca offline. Po każdej zmianie plików podnieś numer w CACHE i ?v= w index.html.
var CACHE = "rozklad-v3";
var PLIKI = ["./", "style.css?v=3", "app.js?v=3", "manifest.webmanifest", "ikona.svg", "ikona-192.png", "kawa-qr.png", "miasto.json", "ustka.json",
  "font-poppins-latin-500.woff2", "font-poppins-latin-700.woff2", "font-poppins-latin-ext-500.woff2", "font-poppins-latin-ext-700.woff2"];
self.addEventListener("install", function (e) { e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(PLIKI); }).then(function () { return self.skipWaiting(); })); });
self.addEventListener("activate", function (e) { e.waitUntil(caches.keys().then(function (k) { return Promise.all(k.filter(function (x) { return x !== CACHE; }).map(function (x) { return caches.delete(x); })); }).then(function () { return self.clients.claim(); })); });
// Najpierw sieć (świeży rozkład), a bez internetu ostatnia zapisana kopia.
self.addEventListener("fetch", function (e) {
  if (e.request.method !== "GET" || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(fetch(e.request).then(function (r) { if (r.ok) { var k = r.clone(); caches.open(CACHE).then(function (c) { c.put(e.request, k); }); } return r; })
    .catch(function () { return caches.match(e.request).then(function (m) { return m || (e.request.mode === "navigate" ? caches.match("./") : Response.error()); }); }));
});
