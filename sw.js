// Praca offline. Po każdej zmianie plików podnieś numer w CACHE i ?v= w index.html.
var CACHE = "rozklad-v6";
var PLIKI = ["./", "dodaj.js", "style.css?v=6", "dojazd.js?v=6", "app.js?v=6", "manifest.webmanifest", "ikona.svg", "ikona-192.png", "kawa-qr.png", "miasto.json", "ustka.json", "adresy.json", "piesze.bin", "trasy.json", "leaflet.js", "leaflet.css",
  "font-poppins-latin-500.woff2", "font-poppins-latin-700.woff2", "font-poppins-latin-ext-500.woff2", "font-poppins-latin-ext-700.woff2"];
self.addEventListener("install", function (e) { e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(PLIKI); }).then(function () { return self.skipWaiting(); })); });
self.addEventListener("activate", function (e) { e.waitUntil(caches.keys().then(function (k) { return Promise.all(k.filter(function (x) { return x !== CACHE; }).map(function (x) { return caches.delete(x); })); }).then(function () { return self.clients.claim(); })); });
// Najpierw sieć (świeży rozkład), a bez internetu ostatnia zapisana kopia.
self.addEventListener("fetch", function (e) {
  if (e.request.method !== "GET" || new URL(e.request.url).origin !== location.origin || /\.mp4$/.test(e.request.url)) return; // filmu nie zapisujemy w telefonie
  e.respondWith(fetch(e.request).then(function (r) { if (r.ok) { var k = r.clone(); caches.open(CACHE).then(function (c) { c.put(e.request, k); }); } return r; })
    .catch(function () { return caches.match(e.request).then(function (m) { return m || (e.request.mode === "navigate" ? caches.match("./") : Response.error()); }); }));
});
