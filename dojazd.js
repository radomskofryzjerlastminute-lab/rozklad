/* Dojazd: wyszukiwanie połączeń od adresu do adresu. Wszystko liczy telefon: adresy i lokalizacja nigdzie nie są wysyłane.
   adresy.json i piesze.bin: © autorzy OpenStreetMap (tworzy teren.py). trasy.json: przebieg linii ZIM (tworzy generuj.py). */
(function () {
  "use strict";
  // CENY sprawdzone u przewoźników 23.12.2026. Przy zmianie cennika poprawić tutaj (bilety normalne, w złotych).
  var CENY = { spr: "23.12.2026", miasto: { e: 4.5, p: 5, k: 3.5, min: 80 }, l: { "200": 10.5, "500": 10.5, R22: 9 } };
  // KUP: oficjalne miejsca sprzedaży, sprawdzone 23.12.2026
  var KUP = {
    miasto: ["Bilety miejskie", [["System FALA", "https://systemfala.pl/"], ["SkyCash", "https://zimslupsk.pl/bilety-elektroniczne-skycash.html"]], "Papierowy za 5 zł kupisz u kierowcy, elektroniczny także w urządzeniu FALA w autobusie."],
    R22: ["Pociąg SKM do Ustki", [["Bilety SKM", "https://bilety.skm.pkp.pl/"], ["KOLEO", "https://koleo.pl/rozklad-pkp/slupsk/ustka"], ["Bilkom", "https://bilkom.pl/"]], "Papierowy kupisz też w kasie lub u kierownika pociągu."],
    "200": ["Autobus 200, PKS Słupsk", [["e-podróżnik", "https://www.e-podroznik.pl/rozklad-jazdy-pks-autobusy/1222-pks-slupsk"]], "U kierowcy zapłacisz gotówką."],
    "500": ["Autobus 500, Nord Express", [["Nord Express", "https://nordexpress.pl/"], ["e-podróżnik", "https://www.e-podroznik.pl/1340,rozklad-jazdy-pks-slupsk.html"]], "U kierowcy zapłacisz gotówką lub kartą."] };
  function kup(L) { return L.map(function (k) { var x = KUP[k]; return '<div class="kup"><b>' + x[0] + '</b><div class="rz">' + x[1].map(function (l) { return '<a class="ch" target="_blank" rel="noopener" href="' + l[1] + '">' + l[0] + " ↗</a>"; }).join("") + "</div><small>" + x[2] + "</small></div>"; }).join(""); }
  var PIESZO = 75, PROMIEN = 1500, ZAPAS = 3, MX = 0.6464, MY = 1.112; // metry na minutę; najdalszy przystanek; minuty zapasu na przesiadkę; metry na 0,00001 stopnia (długość i szerokość)
  var K, M, U, A = null, G = null, S = [], sasiad = [], pseudo = [], ladowanie = null, trasy = null, od = null, cel = null, kiedy = null, wyn = null, start = 0, mapy = {}, komunikat = "";
  function $(i) { return document.getElementById(i); }
  function zl(x) { return x.toFixed(2).replace(".", ",") + " zł"; }
  function met(m) { return m < 1000 ? Math.max(10, Math.round(m / 10) * 10) + " m" : (m / 1000).toFixed(1).replace(".", ",") + " km"; }
  function min(m) { return Math.max(1, Math.ceil(m / PIESZO)); }
  function xy(la, lo) { return [Math.round((la - A.lat0) * 1e5), Math.round((lo - A.lon0) * 1e5)]; }
  function ll(p) { return [A.lat0 + p[0] / 1e5, A.lon0 + p[1] / 1e5]; }
  function odl(a, b) { var y = (a[0] - b[0]) * MY, x = (a[1] - b[1]) * MX; return Math.sqrt(x * x + y * y); }

  /* ---- dane ---- */
  function wczytaj() {
    if (ladowanie) return ladowanie;
    var ok = function (r) { if (!r.ok) throw 0; return r; };
    ladowanie = Promise.all([fetch("adresy.json").then(ok).then(function (r) { return r.json(); }), fetch("piesze.bin").then(ok).then(function (r) { return r.arrayBuffer(); })]).then(function (r) {
      A = r[0]; siec(r[1]); przystanki(); A.u.forEach(function (u) { u.s = " " + K.norm(u[0] + " " + A.m[u[1]]); }); A.x.forEach(function (x) { x.s = " " + K.norm(x[0] + " " + x[1] + (x[4] ? " ustka" : " slupsk")); });
    });
    ladowanie.catch(function () { ladowanie = null; });
    return ladowanie;
  }
  function siec(b) {
    var h = new Uint32Array(b, 0, 3), n = h[1], e = h[2], P = new Uint16Array(b, 12, n * 2), E = new Uint16Array(b, 12 + n * 4, e * 2), deg = new Uint32Array(n + 1), i;
    if (h[0] !== 0x504A4431) throw new Error("piesze.bin");
    for (i = 0; i < e * 2; i++) deg[E[i] + 1]++;
    for (i = 0; i < n; i++) deg[i + 1] += deg[i];
    var poz = deg.slice(0, n), cel = new Uint16Array(e * 2), dl = new Float32Array(e * 2);
    for (i = 0; i < e; i++) { var a = E[2 * i], c = E[2 * i + 1], y = (P[2 * a] - P[2 * c]) * MY, x = (P[2 * a + 1] - P[2 * c + 1]) * MX, d = Math.sqrt(x * x + y * y); cel[poz[a]] = c; dl[poz[a]++] = d; cel[poz[c]] = a; dl[poz[c]++] = d; }
    G = { n: n, e: e, P: P, E: E, od: deg, cel: cel, dl: dl };
  }
  function rzut(p) { // najbliższe miejsce na sieci dróg
    var P = G.P, E = G.E, best = 1e18, r = null, qx = p[1] * MX, qy = p[0] * MY;
    for (var i = 0; i < G.e; i++) {
      var a = E[2 * i], b = E[2 * i + 1], ax = P[2 * a + 1] * MX, ay = P[2 * a] * MY, dx = P[2 * b + 1] * MX - ax, dy = P[2 * b] * MY - ay, L = dx * dx + dy * dy, f = L ? ((qx - ax) * dx + (qy - ay) * dy) / L : 0; f = f < 0 ? 0 : f > 1 ? 1 : f;
      var ex = ax + f * dx - qx, ey = ay + f * dy - qy, d = ex * ex + ey * ey; if (d < best) { best = d; L = Math.sqrt(L); r = { i: i, a: a, b: b, da: f * L, db: (1 - f) * L, f: f, o: 0, p: p, w: [(ay + f * dy) / MY, (ax + f * dx) / MX] }; }
    }
    r.o = Math.sqrt(best); return r;
  }
  function chodz(z, lim) { // najkrótsze dojścia z punktu (Dijkstra)
    var D = new Float64Array(G.n).fill(1e9), W = new Int32Array(G.n).fill(-1), H = [], V = [];
    function dodaj(d, x) { var i = H.length; H.push(d); V.push(x); while (i) { var j = (i - 1) >> 1; if (H[j] <= d) break; H[i] = H[j]; V[i] = V[j]; i = j; } H[i] = d; V[i] = x; }
    function wez() { var d = H[0], x = V[0], ld = H.pop(), lx = V.pop(), n = H.length, i = 0; if (n) { for (; ;) { var j = 2 * i + 1; if (j >= n) break; if (j + 1 < n && H[j + 1] < H[j]) j++; if (H[j] >= ld) break; H[i] = H[j]; V[i] = V[j]; i = j; } H[i] = ld; V[i] = lx; } return [d, x]; }
    D[z.a] = z.o + z.da; dodaj(D[z.a], z.a); if (z.o + z.db < D[z.b]) { D[z.b] = z.o + z.db; dodaj(D[z.b], z.b); }
    while (H.length) { var t = wez(), d = t[0], x = t[1]; if (d > lim) break; if (d > D[x]) continue; for (var k = G.od[x]; k < G.od[x + 1]; k++) { var y = G.cel[k], e = d + G.dl[k]; if (e < D[y]) { D[y] = e; W[y] = x; dodaj(e, y); } } }
    return { z: z, D: D, W: W };
  }
  function dystans(c, q) { return c.z.i === q.i ? Math.min(c.z.o + q.o + Math.abs(c.z.da - q.da), c.D[q.a] + q.da + q.o) : Math.min(c.D[q.a] + q.da, c.D[q.b] + q.db) + q.o; }
  function sciezka(c, q) {
    var o = [q.p, q.w]; if (c.z.i !== q.i) { var x = c.D[q.a] + q.da <= c.D[q.b] + q.db ? q.a : q.b; while (x >= 0) { o.push([G.P[2 * x], G.P[2 * x + 1]]); x = c.W[x]; } }
    o.push(c.z.w, c.z.p); return o.reverse();
  }
  function przystanki() {
    S = M.p.map(function (p) { return { n: p[0], s: p[1], p: xy(p[2], p[3]) }; });
    var stoi = function (n, s) { for (var i = 0; i < M.p.length; i++) if (M.p[i][0] === n && M.p[i][1] === s) return i; return -1; }, dod = function (n, la, lo) { S.push({ n: n, s: "", p: xy(la, lo) }); return S.length - 1; };
    var W = A.wezly, ustDab = dod("Ustka, pl. Dąbrowskiego", W.dab[0], W.dab[1]), ustDw = dod("Ustka, Dworzec", W.dw[0], W.dw[1]), ustSt = dod("Ustka, stacja kolejowa", W.st[0], W.st[1]), slSt = dod("Słupsk, stacja kolejowa", 54.46725, 17.0171);
    var a1 = stoi("Dworzec Kolejowy i Autobusowy", "01"), a2 = stoi("Dworzec Kolejowy i Autobusowy", "02"); if (a1 < 0) a1 = slSt; if (a2 < 0) a2 = slSt;
    pseudo = { "200": { su: [a1, ustDab], us: [ustDw, a2] }, "500": { su: [a1, ustDw], us: [ustDw, a2] }, R22: { su: [slSt, ustSt], us: [ustSt, slSt] } };
    S.forEach(function (s) { s.r = rzut(s.p); });
    sasiad = S.map(function (s, i) { var o = []; S.forEach(function (q, j) { if (i !== j) { var d = odl(s.p, q.p); if (d < 330) o.push([j, Math.max(1, Math.ceil(d * 1.3 / PIESZO)), d * 1.3]); } }); return o; });
  }

  /* ---- rozkład dnia: wzorce tras z godzinami startu ---- */
  var dzienny = {};
  function rozklad(d) {
    if (dzienny[d]) return dzienny[d];
    var Wz = {}, ust = {}, T = [];
    [[-1440, K.plus(d, -1)], [0, d], [1440, K.plus(d, 1)]].forEach(function (z) {
      (M.dni[z[1]] || []).forEach(function (u) { M.k[u].forEach(function (k) { (Wz[k[0]] = Wz[k[0]] || []).push(k[1] + z[0]); }); });
      var x = U.typy[U.dni[z[1]]]; if (x) ["su", "us"].forEach(function (k) { x[k].forEach(function (c) { if (c[1] === null) return; var p = U.przew[c[2]]; if (!pseudo[p.l]) return; var q = k + "|" + c[2] + "|" + (c[1] - c[0]); (ust[q] = ust[q] || []).push(c[0] + z[0]); }); });
    });
    Object.keys(Wz).forEach(function (i) { var w = M.w[i]; T.push({ l: w[0], kier: K.kierunek(w[2]), s: w[3], r: w[4], t: Wz[i].sort(function (a, b) { return a - b; }), w: +i }); });
    Object.keys(ust).forEach(function (q) { var x = q.split("|"), p = U.przew[+x[1]]; T.push({ l: p.l, kier: x[0] === "su" ? "Ustka" : "Słupsk", s: pseudo[p.l][x[0]], r: [0, +x[2]], t: ust[q].sort(function (a, b) { return a - b; }), u: x[0], pr: p }); });
    dzienny = {}; dzienny[d] = T; T.na = S.map(function () { return []; }); T.forEach(function (w, i) { w.s.forEach(function (s, j) { if (j < w.s.length - 1) T.na[s].push(i); }); });
    return T;
  }
  function pierwszy(t, x) { var a = 0, b = t.length; while (a < b) { var m = (a + b) >> 1; if (t[m] < x) a = m + 1; else b = m; } return a; }

  /* ---- wyszukiwanie: kolejne rundy to kolejne przejazdy (metoda RAPTOR) ---- */
  function szukaj(T, t0, wej, wyj) {
    var n = S.length, INF = 1e9, naj = new Float64Array(n).fill(INF), pop = new Float64Array(n).fill(INF), rodz = [], mark = {}, celT = INF, wynik = [];
    wej.forEach(function (e) { pop[e.s] = t0 + e.m; mark[e.s] = 1; });
    for (var k = 1; k <= 3; k++) {
      var tr = {}, bie = new Float64Array(n).fill(INF), R = {}, nowe = {}; Object.keys(mark).forEach(function (s) { T.na[s].forEach(function (i) { tr[i] = 1; }); });
      Object.keys(tr).forEach(function (i) {
        var w = T[i], c = -1, wsi = 0;
        for (var j = 0; j < w.s.length; j++) {
          var s = w.s[j]; if (c >= 0) { var a = w.t[c] + w.r[j]; if (a < naj[s] && a < bie[s] && a < celT) { bie[s] = a; naj[s] = a; R[s] = { w: w, c: w.t[c], a: wsi, b: j }; nowe[s] = 1; } }
          if (j < w.s.length - 1 && pop[s] < INF) { var q = pierwszy(w.t, pop[s] + (k > 1 ? ZAPAS : 1) - w.r[j]); if (q < w.t.length && (c < 0 || q < c)) { c = q; wsi = j; } }
        }
      });
      var J = Object.assign({}, R), jaz = bie.slice(), pie = {}; Object.keys(nowe).forEach(function (s) { sasiad[s].forEach(function (x) { var a = bie[s] + x[1]; if (a < naj[x[0]] && a < (pie[x[0]] ? pie[x[0]].t : INF)) pie[x[0]] = { t: a, z: +s, m: x[1], d: x[2] }; }); });
      Object.keys(pie).forEach(function (s) { if (pie[s].t < naj[s]) { bie[s] = naj[s] = pie[s].t; R[s] = { p: pie[s] }; nowe[s] = 1; } });
      rodz[k] = { R: R, J: J }; var b = null; wyj.forEach(function (e) { if (J[e.s] && jaz[e.s] + e.m < celT) { celT = jaz[e.s] + e.m; b = e; } });
      if (b) { // odtworzenie podróży
        var o = [], s = b.s, r = k; while (r > 0) { var x = (r === k ? rodz[r].J : rodz[r].R)[s]; if (!x) break; if (x.p) { o.unshift({ typ: "zm", z: x.p.z, d: s, m: x.p.m, dl: x.p.d }); s = x.p.z; x = rodz[r].J[s]; } o.unshift({ typ: "jazda", w: x.w, c: x.c, a: x.a, b: x.b }); s = x.w.s[x.a]; r--; }
        wynik.push(o);
      }
      pop = bie; mark = nowe; if (!Object.keys(nowe).length) break;
    }
    return wynik;
  }
  function dopracuj(o, t0, wej, wyj) { // najwygodniejszy pierwszy i ostatni przystanek, potem godziny i cena
    var J = o.filter(function (x) { return x.typ === "jazda"; }), p = J[0], z = J[J.length - 1], we = {}, wy = {}, b = null, i, q; wej.forEach(function (e) { we[e.s] = e; }); wyj.forEach(function (e) { wy[e.s] = e; });
    for (i = 0; i < p.b; i++) { q = we[p.w.s[i]]; if (!q) continue; var wyjscie = p.c + p.w.r[i] - q.m - 1; if (wyjscie >= t0 && (!b || wyjscie - q.m * .6 > b.o)) b = { o: wyjscie - q.m * .6, i: i, e: q, t: wyjscie }; }
    if (!b) return null; p.a = b.i; var c = null; for (i = z.a + 1; i < z.w.s.length; i++) { q = wy[z.w.s[i]]; if (!q) continue; var kon = z.c + z.w.r[i] + q.m; if (!c || kon + q.m * .6 < c.o) c = { o: kon + q.m * .6, i: i, e: q, t: kon }; }
    if (!c) return null; z.b = c.i; var B = bilety(J);
    return { od: b.t, doo: c.t, we: b.e, wy: c.e, o: o, J: J, n: J.length, cena: B, klucz: b.t + "|" + c.t + "|" + J.map(function (x) { return x.w.l + x.c; }).join() };
  }
  function bilety(J) {
    var m = 0, waz = -1e9, L = []; J.forEach(function (x) { if (x.w.u) { L.push([(x.w.pr.t === "pociag" ? "Pociąg " : "Autobus ") + x.w.pr.n + " " + x.w.l, CENY.l[x.w.l]]); } else { var t = x.c + x.w.r[x.a], k = x.c + x.w.r[x.b]; if (k > waz) { m++; waz = t + CENY.miasto.min; } } });
    var s = L.reduce(function (a, x) { return a + x[1]; }, 0); return { m: m, l: L, suma: s + m * CENY.miasto.e };
  }
  function licz() {
    var a = od.r = rzut(od.p), b = cel.r = rzut(cel.p), ca = chodz(a, 4200), cb = chodz(b, 4200), pie = dystans(ca, b), d = kiedy ? kiedy.d : K.teraz().d, t0 = Math.max(start, kiedy ? kiedy.m : K.teraz().m), T = rozklad(d);
    var bliskie = function (c) { var L = S.map(function (s, i) { var m = dystans(c, s.r); return { s: i, d: m, m: min(m) }; }).filter(function (x) { return x.d < 4200; }).sort(function (x, y) { return x.d - y.d; }), f = L.filter(function (x) { return x.d <= PROMIEN; }); return f.length ? f : L.slice(0, 4); };
    var we = bliskie(ca), wy = bliskie(cb), O = [], t = t0, prob = 0, koniec = t0 + 300;
    while (prob++ < 45 && t < koniec && O.length < 7) {
      var N = szukaj(T, t, we, wy).map(function (o) { return dopracuj(o, t, we, wy); }).filter(Boolean); if (!N.length) break;
      N.forEach(function (j) { if (!O.some(function (x) { return x.od >= j.od && x.doo <= j.doo && x.n <= j.n; })) { O = O.filter(function (x) { return !(j.od >= x.od && j.doo <= x.doo && j.n <= x.n); }); O.push(j); } });
      t = Math.min.apply(0, N.map(function (j) { return j.od; })) + 1;
    }
    O.sort(function (x, y) { return x.od - y.od || x.doo - y.doo; });
    if (pie < 4200) O = O.filter(function (j) { return j.doo - j.od < min(pie); });
    wyn = { L: O.slice(0, 5), pie: pie, ca: ca, cb: cb, d: d, t0: t0, blisko: we.length && wy.length };
  }

  /* ---- wyszukiwarka adresów ---- */
  function podpowiedz(q) {
    var z = K.norm(q), o = [], tk = z.split(" "), ki = -1; tk.forEach(function (x, i) { if (i && /^\d+[a-z]?$/.test(x)) ki = i; }); if (ki > 0 && ki < tk.length - 1 && !(tk[ki + 1].length === 1)) { tk.push(tk.splice(ki, 1)[0]); z = tk.join(" "); }
    var nr = /^(.*\D)\s*(\d+\s*[a-z]?)$/.exec(z), slowa = function (x) { return x.split(" ").filter(function (w) { return w && !/^(ul|al|pl|ulica|aleja)$/.test(w); }); }, pas = function (s, W) { return W.every(function (w) { return s.indexOf(" " + w) >= 0; }); };
    if (z.length < 2) return o;
    var W = slowa(nr ? nr[1] : z), num = nr ? nr[2].replace(/\s/g, "") : "", ocen = function (s) { return s.indexOf(" " + W[0]) === 0 ? 0 : 1; };
    var ulice = A.u.filter(function (u) { return pas(u.s, W); }).sort(function (a, b) { return ocen(a.s) - ocen(b.s) || (A.m[a[1]] === "Słupsk" ? 0 : A.m[a[1]] === "Ustka" ? 1 : 2) - (A.m[b[1]] === "Słupsk" ? 0 : A.m[b[1]] === "Ustka" ? 1 : 2) || b[2].length - a[2].length; });
    if (num) ulice.slice(0, 6).forEach(function (u) { var L = u[2], n = 0; [1, 0].forEach(function (dokl) { for (var i = 0; i < L.length && n < (dokl ? 1 : 4); i += 3) { var x = K.norm(L[i]).replace(/\s/g, ""); if (dokl ? x === num : x !== num && x.indexOf(num) === 0 && /^\d+[a-z/]/.test(x)) { o.push({ l: u[0] + " " + L[i], o: A.m[u[1]], p: [L[i + 1], L[i + 2]] }); n++; } } });
      if (!n) { var c = parseInt(num, 10), b = null; for (var i = 0; i < L.length; i += 3) { var r = Math.abs(parseInt(L[i], 10) - c); if (!b || r < b.r) b = { r: r, i: i }; } if (b && ulice.length < 4) o.push({ l: u[0] + " " + L[b.i], o: A.m[u[1]] + ", najbliższy znany numer", p: [L[b.i + 1], L[b.i + 2]] }); } });
    else ulice.slice(0, 4).forEach(function (u) { o.push({ l: u[0], o: A.m[u[1]], u: u }); });
    var by = {}, W2 = slowa(z); S.forEach(function (s, i) { if (!by[s.n] && pas(" " + K.norm(s.n), W2)) by[s.n] = { l: s.n, o: "przystanek", p: s.p }; });
    var ps = Object.keys(by).map(function (k) { return by[k]; }).sort(function (a, b) { return ocen(" " + K.norm(a.l)) - ocen(" " + K.norm(b.l)); }), mi = A.x.filter(function (x) { return pas(x.s, W2); }).sort(function (a, b) { return ocen(a.s) - ocen(b.s); }).map(function (x) { return { l: x[0], o: x[1] + (x[4] ? ", Ustka" : ""), p: [x[2], x[3]] }; });
    return o.concat(mi.slice(0, 4), ps.slice(0, 3)).slice(0, 9);
  }
  function ostatnie() { try { return (JSON.parse(K.pam("doj_ost")) || []).filter(function (x) { return x && x.l && x.p; }); } catch (e) { return []; } }
  function pole(id, ust) {
    var inp = $(id), box = $(id + "P"), L = [];
    function rys(l) { L = l; box.innerHTML = l.map(function (x, i) { return '<button type="button" data-i="' + i + '">' + K.esc(x.l) + (x.o ? "<small>" + K.esc(x.o) + "</small>" : "") + "</button>"; }).join(""); box.hidden = !l.length; }
    function wybierz(x) {
      if (x.gps) { box.hidden = true; lokalizuj(); return; }
      if (x.u) { var N = x.u[2], o = []; inp.value = x.l + ", " + x.o + " "; inp.focus(); for (var i = 0; i < N.length && o.length < 6; i += 3) o.push({ l: x.l + " " + N[i], o: x.o, p: [N[i + 1], N[i + 2]] }); var s = Math.floor(N.length / 6) * 3; rys([{ l: x.l + ", bez numeru", o: "środek ulicy. Możesz też dopisać numer", p: [N[s + 1], N[s + 2]] }].concat(o)); return; }
      inp.value = x.l + (x.o && !/przyst|numer|środek/.test(x.o) && x.o.indexOf(",") < 0 && A.m.indexOf(x.o) >= 0 ? ", " + x.o : ""); box.hidden = true; ust({ l: inp.value, p: x.p }); inp.blur();
    }
    function pusty() { rys((id === "dSkad" ? [{ l: "Moja lokalizacja", o: "telefon zapyta o zgodę", gps: 1 }] : []).concat(ostatnie().map(function (x) { return { l: x.l, o: "ostatnio", p: x.p }; }))); }
    inp.onfocus = function () { wczytaj().then(function () { if (!inp.value) pusty(); }).catch(brak); if (inp.value) inp.select(); };
    inp.oninput = function () { ust(null); wczytaj().then(function () { if (!inp.value.trim()) return pusty(); var l = podpowiedz(inp.value); rys(l); if (!l.length && inp.value.trim().length > 2) { box.innerHTML = "<p>Nie znamy tego miejsca. Szukamy w Słupsku, Ustce i w okolicy autobusów miejskich.</p>"; box.hidden = false; } }).catch(brak); };
    inp.onkeydown = function (e) { if (e.key === "Enter") { e.preventDefault(); if (!box.hidden && L.length) wybierz(L[0]); else if (od || !$("dSkad").value) idz(); } else if (e.key === "Escape") box.hidden = true; };
    box.onmousedown = function (e) { e.preventDefault(); };
    box.onclick = function (e) { var b = e.target.closest("button"); if (b) wybierz(L[+b.dataset.i]); };
    inp.onblur = function () { setTimeout(function () { if (document.activeElement !== inp) box.hidden = true; }, 200); };
  }
  function brak() { $("dWyn").innerHTML = '<p class="uw">Nie udało się wczytać mapy adresów. Sprawdź internet i spróbuj ponownie.</p>'; }
  function okolica(p) { var b = null; A.u.forEach(function (u) { var L = u[2]; for (var i = 0; i < L.length; i += 3) { var d = odl(p, [L[i + 1], L[i + 2]]); if (!b || d < b.d) b = { d: d, l: u[0] + " " + L[i] }; } }); return b && b.d < 150 ? b.l : ""; }
  function lokalizuj(potem) {
    var inp = $("dSkad"), blad = function (t) { inp.value = ""; od = null; $("dWyn").innerHTML = '<p class="uw">' + t + "</p>"; };
    if (!navigator.geolocation) return blad("Ten telefon nie udostępnia lokalizacji. Wpisz adres.");
    inp.value = "Szukam Twojej lokalizacji…";
    navigator.geolocation.getCurrentPosition(function (g) {
      wczytaj().then(function () { var p = xy(g.coords.latitude, g.coords.longitude); if (rzut(p).o > 1500) return blad("Jesteś poza Słupskiem i Ustką. Wpisz adres, z którego chcesz jechać."); var o = okolica(p); od = { l: "Moja lokalizacja" + (o ? ", okolice " + o : ""), p: p, gps: 1 }; inp.value = od.l; $("dWyn").innerHTML = ""; if (potem || cel) idz(); }).catch(brak);
    }, function () { blad("Nie udało się pobrać lokalizacji. Wpisz adres, z którego chcesz jechać."); }, { enableHighAccuracy: true, timeout: 12000, maximumAge: 60000 });
  }
  function idz() {
    if (!cel) { $("dWyn").innerHTML = '<p class="uw">Wpisz, dokąd chcesz dojechać, i wybierz miejsce z listy.</p>'; $("dDokad").focus(); return; }
    if (!od) { if ($("dSkad").value) { $("dWyn").innerHTML = '<p class="uw">Wybierz miejsce startu z listy podpowiedzi.</p>'; $("dSkad").focus(); return; } return lokalizuj(true); }
    start = 0; pokazWynik();
    var o = ostatnie().filter(function (x) { return x.l !== cel.l; }); o.unshift({ l: cel.l, p: cel.p }); K.pam("doj_ost", JSON.stringify(o.slice(0, 4)));
  }

  /* ---- wynik ---- */
  function nrk(w) { return '<span class="nr ' + (w.u ? (w.l === "R22" ? "poc" : w.l === "200" ? "p200" : "n500") : "") + '">' + K.esc(w.l) + "</span>"; }
  function pokazWynik() {
    $("skroty").hidden = true; // skróty i kotek tylko, zanim wybierzesz cel
    $("dWyn").innerHTML = "<p>Szukam połączeń…</p>"; mapy = {};
    wczytaj().then(function () { licz(); rysujWynik(); }).catch(function (e) { if (window.console) console.error(e); brak(); });
  }
  function rysujWynik() {
    var t = K.teraz(), dzis = wyn.d === t.d, h = "";
    if (!dzis) h += "<h2>" + K.esc(K.dluga(wyn.d)) + "</h2>";
    if (wyn.d > M.do) h += '<p class="uw">Rozkład autobusów miejskich mamy do ' + K.krotka(M.do) + ". Dla tego dnia widać najwyżej połączenia Słupsk–Ustka.</p>";
    U.uwagi.forEach(function (u) { if (wyn.d >= u.od && wyn.d <= u.do && wyn.L.some(function (j) { return j.J.some(function (x) { return x.w.u; }); })) h += '<p class="uw">' + K.esc(u.t) + "</p>"; });
    if (wyn.L.some(function (j) { return j.J.some(function (x) { return x.w.l === "11" && !x.w.u; }); })) h += K.uwaga11(wyn.d);
    if (wyn.pie < 2700) h += '<button type="button" class="opcja" data-o="p" aria-expanded="false"><span class="og">Pieszo <b>' + min(wyn.pie) + " min</b></span><small>" + met(wyn.pie) + '</small></button><div class="szcz" id="dp" hidden>' + "</div>";
    if (!wyn.L.length) h += "<p>" + (wyn.pie < 1200 ? "To blisko. Autobusem nie będzie szybciej." : "Nie znaleźliśmy połączenia w ciągu 5 godzin od wybranej pory. Sprawdź inną godzinę lub dzień.") + "</p>";
    h += wyn.L.map(function (j, i) {
      var za = j.od - t.m, ik = '<span class="kr">🚶 ' + j.we.m + "</span>" + j.J.map(function (x) { return nrk(x.w); }).join('<span class="kr">›</span>') + '<span class="kr">🚶 ' + j.wy.m + "</span>";
      return '<button type="button" class="opcja" data-o="' + i + '" aria-expanded="false"><span class="og"><b>' + K.hm(j.od) + " – " + K.hm(j.doo) + "</b><span>" + (j.od >= 1440 ? "jutro, " : "") + (j.doo - j.od) + ' min</span></span><span class="ikr">' + ik + '</span><span class="og"><small>' + (dzis && za < 90 ? (za < 1 ? "Wyjdź teraz" : "Wyjdź za " + za + " min") : "Wyjdź " + (j.od >= 1440 ? "jutro " : "") + "o " + K.hm(j.od)) + ", " + (j.n === 1 ? "bez przesiadki" : j.n === 2 ? "1 przesiadka" : "2 przesiadki") + "</small><small><b>" + zl(j.cena.suma) + '</b></small></span></button><div class="szcz" id="d' + i + '" hidden></div>';
    }).join("");
    if (wyn.L.length) h += '<button type="button" class="ch" data-pozniej>Pokaż późniejsze</button>';
    h += '<p class="cicho">Godziny z rozkładu, nie na żywo. Czas dojścia jest przybliżony, dla spokojnego marszu.</p>';
    $("dWyn").innerHTML = h;
    var e = $("dWyn"); if (e.getBoundingClientRect().top > window.innerHeight * .75) e.scrollIntoView({ block: "center" });
  }
  function szczegoly(j) {
    var h = '<ol class="kroki">', kr = function (g, t, s, c) { return '<li class="' + (c || "") + '"><time>' + g + "</time><div>" + t + (s ? "<small>" + s + "</small>" : "") + "</div></li>"; }, nz = function (i) { return K.esc(S[i].n) + (S[i].s ? "<small>stanowisko " + K.esc(S[i].s) + "</small>" : ""); };
    h += kr(K.hm(j.od), "Idź na przystanek <b>" + K.esc(S[j.we.s].n) + "</b>", j.we.m + " min, " + met(j.we.d), "pie");
    j.o.forEach(function (x, i) {
      if (x.typ === "zm") h += kr("", "Przejdź na przystanek <b>" + K.esc(S[x.d].n) + "</b>", x.m + " min, około " + met(x.dl), "pie");
      else { var a = x.c + x.w.r[x.a], b = x.c + x.w.r[x.b], n = x.b - x.a; h += kr(K.hm(a), nrk(x.w) + " <b>" + nz(x.w.s[x.a]) + "</b>", "kierunek " + K.esc(x.w.kier) + ", " + (b - a) + " min" + (x.w.u ? "" : ", " + n + (n === 1 ? " przystanek" : n % 10 > 1 && n % 10 < 5 && (n % 100 < 10 || n % 100 > 20) ? " przystanki" : " przystanków")), "jaz") + kr(K.hm(b), "Wysiądź: <b>" + nz(x.w.s[x.b]) + "</b>", "", "wys"); }
    });
    h += kr(K.hm(j.doo), "Dojście do celu: <b>" + K.esc(cel.l) + "</b>", j.wy.m + " min, " + met(j.wy.d), "pie") + "</ol>";
    return h; }
  function oplaty(j) { var B = j.cena, m = CENY.miasto, h = (j.J.some(function (x) { return x.w.u; }) ? '<p class="cicho">Przebieg trasy Słupsk–Ustka na mapie jest przybliżony.</p>' : "") + '<div class="bil"><b>Bilety: ' + zl(B.suma) + "</b>" + (B.m ? "<p>" + (B.m > 1 ? B.m + " bilety miejskie 80-minutowe" : "Bilet miejski 80-minutowy, przesiadki w cenie") + ": " + zl(B.m * m.e) + " elektroniczny, " + zl(B.m * m.p) + " papierowy, " + zl(B.m * m.k) + " elektroniczny z Kartą Mieszkańca.</p>" : "") + B.l.map(function (x) { return "<p>" + K.esc(x[0]) + ": " + zl(x[1]) + ".</p>"; }).join("") + '<p class="cicho">Ceny biletów normalnych, sprawdzone ' + CENY.spr + ". Ulgi zależą od przewoźnika.</p><h3>Kup bilet</h3>" + kup((B.m ? ["miasto"] : []).concat(j.J.filter(function (x, i, T) { return x.w.u && !T.slice(0, i).some(function (y) { return y.w.l === x.w.l; }); }).map(function (x) { return x.w.l; }))) + "</div>";
    return h;
  }
  function kawalek(x) { // fragment prawdziwej trasy między przystankami
    var P = null, w = x.w, i, s; if (w.u) { P = (A.trasy[w.l] || []).slice(); if (w.u === "us") P.reverse(); } else if (trasy && trasy.wydanie === M.wydanie) { var k = trasy.s[trasy.t[w.w]]; if (k && k.length) { P = []; var la = 0, lo = 0; for (i = 0; i < k.length; i += 2) { la += k[i]; lo += k[i + 1]; P.push(xy(la / 1e5, lo / 1e5)); } } }
    var st = w.s.slice(0, x.b + 1).map(function (q) { return S[q].p; }); if (!P || P.length < 2) return st.slice(x.a);
    var j = 0, f = 0, A0 = null, B0 = null;
    for (s = 0; s < st.length; s++) {
      var best = null, dl = 0; for (i = j; i < P.length - 1; i++) { var ax = P[i][1] * MX, ay = P[i][0] * MY, dx = P[i + 1][1] * MX - ax, dy = P[i + 1][0] * MY - ay, L = dx * dx + dy * dy, g = L ? ((st[s][1] * MX - ax) * dx + (st[s][0] * MY - ay) * dy) / L : 0; g = Math.max(i === j ? f : 0, Math.min(1, g)); var d = odl([(ay + g * dy) / MY, (ax + g * dx) / MX], st[s]); if (!best || d < best.d) { best = { d: d, i: i, f: g, p: [(ay + g * dy) / MY, (ax + g * dx) / MX] }; dl = 0; } else dl += Math.sqrt(L); if (best.d < 45 && dl > 500) break; }
      if (!best) return st.slice(x.a); j = best.i; f = best.f; if (s === x.a) A0 = best; if (s === x.b) B0 = best;
    }
    if (A0.d > 250 || B0.d > 250) return st.slice(x.a); return [A0.p].concat(P.slice(A0.i + 1, B0.i + 1), [B0.p]);
  }
  function lib() {
    if (window.L) return Promise.resolve();
    return new Promise(function (ok, zle) { var c = document.createElement("link"); c.rel = "stylesheet"; c.href = "leaflet.css"; document.head.appendChild(c); var s = document.createElement("script"); s.src = "leaflet.js"; s.onload = ok; s.onerror = zle; document.head.appendChild(s); });
  }
  function mapa(id, el) {
    var j = id === "p" ? null : wyn.L[+id]; el.innerHTML = "<p>Wczytuję mapę…</p>";
    Promise.all([lib(), trasy ? 0 : fetch("trasy.json").then(function (r) { return r.json(); }).then(function (t) { trasy = t; }).catch(function () { })]).then(function () {
      el.innerHTML = ""; var L = window.L, m = L.map(el, { scrollWheelZoom: false, zoomControl: false }), gr = L.featureGroup().addTo(m), KOL = { "": "#a8321c", "200": "#14264d", "500": "#a80f5f", R22: "#0b5f8a" };
      L.control.zoom({ position: "bottomleft" }).addTo(m); m.attributionControl.setPrefix(false); L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19, attribution: '© <a target="_blank" rel="noopener" href="https://www.openstreetmap.org/copyright">autorzy OpenStreetMap</a>' }).addTo(m);
      var lin = function (P, o) { L.polyline(P.map(ll), o).addTo(gr); }, pie = function (P) { lin(P, { color: "#fff", weight: 8, opacity: .9 }); lin(P, { color: "#33130b", weight: 5, dashArray: "1 9", lineCap: "round" }); }, pkt = function (p, t, k, r) { L.circleMarker(ll(p), { radius: r || 7, color: "#fff", weight: 3, fillColor: k, fillOpacity: 1 }).bindPopup(t).addTo(gr); };
      if (!j) pie(sciezka(wyn.ca, cel.r));
      else {
        pie(sciezka(wyn.ca, S[j.we.s].r)); pie(sciezka(wyn.cb, S[j.wy.s].r));
        j.o.forEach(function (x) { if (x.typ === "zm") return pie([S[x.z].p, S[x.d].p]); var P = kawalek(x), k = KOL[x.w.u ? x.w.l : ""]; lin(P, { color: "#fff", weight: 10, opacity: .9 }); lin(P, { color: k, weight: 6 }); L.marker(ll(P[Math.floor(P.length / 2)]), { icon: L.divIcon({ className: "", html: nrk(x.w), iconSize: [46, 30] }), interactive: false }).addTo(m); });
        j.J.forEach(function (x) { var k = KOL[x.w.u ? x.w.l : ""]; pkt(S[x.w.s[x.a]].p, "<b>" + K.hm(x.c + x.w.r[x.a]) + "</b> " + K.esc(S[x.w.s[x.a]].n), k); pkt(S[x.w.s[x.b]].p, "<b>" + K.hm(x.c + x.w.r[x.b]) + "</b> " + K.esc(S[x.w.s[x.b]].n), k); });
      }
      pkt(od.p, "Start: " + K.esc(od.l), "#1d7d3c", 9); pkt(cel.p, "Cel: " + K.esc(cel.l), "#d02a1e", 9); m.fitBounds(gr.getBounds(), { padding: [26, 26] }); mapy[id] = m; setTimeout(function () { m.invalidateSize(); m.fitBounds(gr.getBounds(), { padding: [26, 26] }); }, 60);
    }).catch(function (e) { if (window.console) console.error(e); el.innerHTML = '<p class="uw">Nie udało się wczytać mapy. Sprawdź internet.</p>'; });
  }

  /* ---- ekran ---- */
  function ekran() {
    $("dojazd").innerHTML = '<form id="dF" autocomplete="off"><div class="trasaP"><div class="pole"><label for="dSkad">Skąd</label><input id="dSkad" type="search" autocomplete="off" placeholder="Moja lokalizacja"><div class="podp" id="dSkadP" hidden></div></div><button type="button" class="ch zam" id="dZam" aria-label="Zamień start i cel"><svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 20V5M3.500 8.500 7 5l3.500 3.500M17 4v15M13.500 15.500 17 19l3.500-3.500"/></svg></button><div class="pole"><label for="dDokad">Dokąd</label><input id="dDokad" type="search" autocomplete="off" placeholder="Np. Kościuszki 12"><div class="podp" id="dDokadP" hidden></div></div></div><div class="rz"><button type="button" class="ch" data-te aria-pressed="true"><svg class="i" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.500 2"/></svg>Teraz</button><button type="button" class="ch" data-po aria-pressed="false"><svg class="i" viewBox="0 0 24 24" aria-hidden="true"><rect x="3.500" y="5" width="17" height="15.500" rx="3"/><path d="M8 3v4M16 3v4M3.500 10h17"/></svg>Później</button></div><div class="rz" id="dPora" hidden><input type="date" id="dD" aria-label="Dzień"><input type="time" id="dT" aria-label="Godzina wyjścia"></div><button type="submit" class="ch glowny" id="dSz">Szukaj połączeń</button></form><div id="dWyn" aria-live="polite"></div>';
    pole("dSkad", function (x) { od = x; }); pole("dDokad", function (x) { cel = x; if (!x) $("skroty").hidden = false; if (x && (od || !$("dSkad").value)) idz(); });
    $("dF").onsubmit = function (e) { e.preventDefault(); idz(); };
    $("dZam").onclick = function () { var a = $("dSkad"), b = $("dDokad"), t = a.value, x = od; if (/^Szukam/.test(t)) return; a.value = b.value; b.value = t; od = cel; cel = x; if (od && cel) idz(); };
    var pora = function () { kiedy = $("dD").value && $("dT").value ? { d: $("dD").value, m: +$("dT").value.slice(0, 2) * 60 + +$("dT").value.slice(3, 5) } : null; };
    $("dD").onchange = $("dT").onchange = function () { pora(); if (od && cel) idz(); };
    $("dojazd").addEventListener("click", function (e) {
      var b = e.target.closest("button"); if (!b) return; var x = b.dataset;
      if ("te" in x || "po" in x) { var inna = "po" in x, t = K.teraz(); $("dPora").hidden = !inna; $("dojazd").querySelector("[data-te]").setAttribute("aria-pressed", !inna); $("dojazd").querySelector("[data-po]").setAttribute("aria-pressed", inna); if (inna) { $("dD").min = t.d; if (!$("dD").value) { $("dD").value = t.d; $("dT").value = K.hm(t.m); } pora(); } else { kiedy = null; if (od && cel) idz(); } }
      else if (x.o !== undefined) {
        var s = b.nextElementSibling, ot = s.hidden; s.hidden = !ot; b.setAttribute("aria-expanded", ot);
        if (ot && !s.innerHTML) { s.innerHTML = (x.o === "p" ? "" : szczegoly(wyn.L[+x.o])) + '<div class="mapa" id="m' + x.o + '"></div>' + (x.o === "p" ? "" : oplaty(wyn.L[+x.o])); mapa(x.o, $("m" + x.o)); }
      }
      else if ("pozniej" in x) { var l = wyn.L[wyn.L.length - 1]; start = l.od + 1; pokazWynik(); }
    });
  }
  document.addEventListener("click", function (e) {
    var b = e.target.closest("[data-szybki]"); if (!b || !K) return;
    if (!$("dF")) ekran();
    wczytaj().then(function () { var q = b.dataset.szybki, l = podpowiedz(q).filter(function (x) { return x.p; }), x = l.filter(function (y) { return y.l === q; })[0] || l[0]; if (!x) return; cel = { l: x.l, p: x.p }; $("dDokad").value = x.l; window.scrollTo(0, 0); idz(); }).catch(brak);
  });
  window.Dojazd = { maCel: function () { return !!(cel && wyn); }, kup: kup, gotowe: function (k, m, u) { K = k; M = m; U = u; if (A) { przystanki(); dzienny = {}; } }, pokaz: function () { if (!$("dF")) ekran(); wczytaj().catch(function () { }); }, _t: { podpowiedz: function (q) { return podpowiedz(q); }, licz: function (a, b, d, m) { od = a; cel = b; kiedy = { d: d, m: m }; start = 0; licz(); return wyn; }, kawalek: kawalek, S: function () { return S; } } };
})();
