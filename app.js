/* Kiedy odjazd? miasto.json = dane ZIM (tworzy generuj.py), ustka.json = Słupsk–Ustka (przepisane z tabliczek przewoźników) */
(function () {
  "use strict";
  var M, U, idx = {}, nazwy = [], linie = [], ileP = 12, dzien = null, ust = { k: "su", typ: "", wcz: false }, lin = null, gps = null;
  function $(i) { return document.getElementById(i); }
  function pam(k, v) { try { if (v === undefined) return localStorage.getItem(k); if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) { } return null; }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return "&#" + c.charCodeAt(0) + ";"; }); }
  function norm(s) { return String(s).toLowerCase().replace(/ł/g, "l").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[.,\-–]/g, " ").replace(/\s+/g, " ").trim(); }
  function teraz() {
    var p = {}; new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Warsaw", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date()).forEach(function (x) { p[x.type] = x.value; });
    var q = /^(\d{4}-\d\d-\d\d)(?:T(\d\d):(\d\d))?$/.exec(new URLSearchParams(location.search).get("teraz") || "");
    return q ? { d: q[1], m: q[2] ? +q[2] * 60 + +q[3] : +p.hour * 60 + +p.minute } : { d: p.year + "-" + p.month + "-" + p.day, m: +p.hour * 60 + +p.minute };
  }
  function utc(s) { return new Date(s + "T12:00:00Z"); }
  function plus(s, n) { var d = utc(s); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }
  function dluga(s) { return new Intl.DateTimeFormat("pl", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }).format(utc(s)); }
  function krotka(s) { return s.split("-").reverse().join("."); }
  function hm(m) { m = ((m % 1440) + 1440) % 1440; return String(Math.floor(m / 60)).padStart(2, "0") + ":" + String(m % 60).padStart(2, "0"); }
  function za(m) { return m < 1 ? "teraz" : m < 60 ? "za " + m + " min" : "za " + Math.floor(m / 60) + " h" + (m % 60 ? " " + m % 60 + " min" : ""); }
  function data() { return dzien || teraz().d; }
  function kierunek(s) { return s.replace("DWORZEC / AUTOBUSOWY", "DWORZEC AUTOBUSOWY").replace("STREFA / EKONOMICZNA", "STREFA EKONOMICZNA").toLowerCase().replace(/(^|[\s\/.\-])(\S)/g, function (x, a, b) { return a + b.toUpperCase(); }).replace(/\bCh Jantar/, "CH Jantar").replace(/ \/ /g, ", ").replace(/Przez/g, "przez").replace(/Dalej Jako Linia/, "dalej jako linia"); }

  /* ---- autobusy miejskie ---- */
  // odjazdy z przystanku (po nazwie) dla dnia rozkładowego; m liczone od północy dnia d
  function odj(naz, d, cel) {
    var out = [];
    [[-1440, plus(d, -1)], [0, d]].forEach(function (z) {
      (M.dni[z[1]] || []).forEach(function (u) {
        M.k[u].forEach(function (k) {
          var w = M.w[k[0]], s = w[3];
          for (var i = 0; i < s.length - 1; i++) {
            if (M.p[s[i]][0] !== naz) continue;
            var t = k[1] + w[4][i] + z[0]; if (t < 0) continue;
            var p = null; if (cel) { for (var j = i + 1; j < s.length; j++) if (M.p[s[j]][0] === cel) { p = k[1] + w[4][j] + z[0]; break; } if (p === null) continue; }
            out.push({ t: t, l: w[0], k: w[2], s: M.p[s[i]][1], p: p });
          }
        });
      });
    });
    return out.sort(function (a, b) { return a.t - b.t || a.l - b.l; });
  }
  function wyborDnia() {
    var t = teraz().d, d = data();
    return '<div class="rz">' + [[t, "Dziś"], [plus(t, 1), "Jutro"]].map(function (x) { return '<button type="button" class="ch" data-d="' + x[0] + '" aria-pressed="' + (d === x[0]) + '">' + x[1] + "</button>"; }).join("") + '<input type="date" aria-label="Inny dzień" value="' + d + '" min="' + t + '"></div>';
  }
  function uwagaMiasto(d) {
    if (d > M.do) return '<p class="uw">Rozkład miejski mamy do ' + krotka(M.do) + ". Nowy pojawi się po ogłoszeniu przez ZIM.</p>";
    if (d < M.od) return '<p class="uw">Dla tego dnia nie mamy rozkładu.</p>'; return "";
  }
  function uwaga11(l) { return M.wydanie < "2026-12-31" && data() >= "2027-01-01" && l ? '<p class="uw">Linia 11: ZIM zapowiedział osobny komunikat o kursowaniu od 1 stycznia 2027. Sprawdź go przed podróżą.</p>' : ""; }
  function ulub() { try { return JSON.parse(pam("odj_ulub")) || []; } catch (e) { return []; } }
  function przystanek() {
    var n = stan.p, box = $("przyst"); $("start").hidden = !!n; if (!n) { box.innerHTML = ""; return; }
    var t = teraz(), d = data(), all = odj(n, d, stan.c), l = d === t.d ? all.filter(function (x) { return x.t >= t.m; }) : all, u = ulub().indexOf(n) >= 0;
    var h = '<div class="gora"><h2>' + esc(n) + '</h2><button type="button" class="ch" data-u aria-pressed="' + u + '">' + (u ? "★ Ulubiony" : "☆ Dodaj") + "</button></div>" + wyborDnia() +
      (stan.c ? '<div class="gora"><p>Tylko kursy przez: <b>' + esc(stan.c) + '</b></p><button type="button" class="ch" data-bezcelu>Wszystkie</button></div>'
        : '<div class="pole"><label for="cel">Dokąd? (niekoniecznie)</label><input id="cel" type="search" autocomplete="off" placeholder="Pokaże kursy bez przesiadki"><div class="podp" id="podpC" hidden></div></div>') + uwagaMiasto(d) + uwaga11(l.some(function (x) { return x.l === "11"; }));
    if (l.length) h += '<ul class="lista">' + l.slice(0, ileP).map(function (x) {
      return '<li><span class="nr">' + esc(x.l) + "</span><span>" + esc(kierunek(x.k)) + "<small>stanowisko " + esc(x.s) + (x.p !== null ? ", na miejscu " + hm(x.p) : "") + '</small></span><span class="t">' + hm(x.t) + (d === t.d ? "<small>" + za(x.t - t.m) + "</small>" : "") + "</span></li>";
    }).join("") + "</ul>" + (l.length > ileP ? '<button type="button" class="ch" data-wiecej>Pokaż więcej</button>' : "");
    else if (!uwagaMiasto(d)) h += "<p>" + (stan.c && !all.length ? "Tego dnia nie ma bezpośredniego kursu." : d === t.d ? "Dziś nie ma już odjazdów. Sprawdź jutro." : "Tego dnia nie ma odjazdów.") + "</p>";
    box.innerHTML = h;
    if ($("cel")) podpowiedzi($("cel"), $("podpC"), function (x) { ileP = 12; ustaw({ p: n, c: x }); }, n);
  }
  function startOdj() {
    var u = ulub().filter(function (n) { return idx[n]; }), h = "";
    var g = function (n, d) { return '<button type="button" class="ch" data-p="' + esc(n) + '">' + esc(n) + (d ? "<br><small>" + d + " m</small>" : "") + "</button>"; };
    if (u.length) h += "<h2>Ulubione</h2><div class=\"rz\">" + u.map(function (n) { return g(n); }).join("") + "</div>";
    if (gps && gps.length) h += '<h2 style="margin-top:18px">Najbliżej Ciebie</h2><div class="rz">' + gps.map(function (x) { return g(x[0], x[1]); }).join("") + '</div><p class="cicho">Odległość w linii prostej.</p>';
    else h += '<button type="button" class="ch glowny" data-gps style="margin-top:12px"><svg class="i" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="2.500"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/></svg>Najbliższe przystanki</button>' + (gps ? '<p class="cicho">' + (gps.brak || "") + "</p>" : "");
    h += '<h2 style="margin-top:18px">Często szukane</h2><div class="rz">' + ["Dworzec Kolejowy i Autobusowy", "CH Jantar", "Szpital", "Wojska Polskiego", "11 Listopada"].filter(function (n) { return idx[n]; }).map(function (n) { return g(n); }).join("") + "</div>";
    $("start").innerHTML = h;
  }
  function podpowiedzi(inp, box, wyb, bez) {
    var tr = [];
    inp.oninput = function () {
      var q = norm(inp.value); if (!q) { box.hidden = true; return; }
      tr = nazwy.map(function (n) { var k = norm(n); return [k.indexOf(q) === 0 ? 0 : (" " + k).indexOf(" " + q) >= 0 ? 1 : k.indexOf(q) > 0 ? 2 : 9, n]; }).filter(function (x) { return x[0] < 9 && x[1] !== bez; }).sort(function (a, b) { return a[0] - b[0] || a[1].localeCompare(b[1], "pl"); }).slice(0, 7);
      box.innerHTML = tr.length ? tr.map(function (x) { return '<button type="button">' + esc(x[1]) + "</button>"; }).join("") : "<p>Nie ma takiego przystanku komunikacji miejskiej. Połączenia z Ustką są w zakładce „Słupsk–Ustka”.</p>"; box.hidden = false;
    };
    inp.onkeydown = function (e) { if (e.key === "Enter" && tr.length) { e.preventDefault(); inp.blur(); box.hidden = true; inp.value = ""; wyb(tr[0][1]); } };
    box.onclick = function (e) { var b = e.target.closest("button"); if (!b) return; box.hidden = true; inp.value = ""; wyb(b.textContent); };
  }
  function lokalizuj() {
    if (!navigator.geolocation) { gps = []; gps.brak = "Ten telefon nie udostępnia lokalizacji."; startOdj(); return; }
    navigator.geolocation.getCurrentPosition(function (p) {
      var a = p.coords.latitude, o = p.coords.longitude, best = {};
      M.p.forEach(function (s) { var y = (s[2] - a) * 111200, x = (s[3] - o) * 111200 * Math.cos(a * Math.PI / 180), d = Math.sqrt(x * x + y * y); if (!(best[s[0]] <= d)) best[s[0]] = d; });
      gps = Object.keys(best).map(function (n) { return [n, Math.round(best[n] / 10) * 10]; }).sort(function (x, y) { return x[1] - y[1]; }).slice(0, 5);
      if (gps[0][1] > 8000) { gps = []; gps.brak = "W pobliżu nie ma przystanków komunikacji miejskiej w Słupsku."; }
      startOdj();
    }, function () { gps = []; gps.brak = "Nie udało się pobrać lokalizacji. Wpisz nazwę przystanku."; startOdj(); }, { timeout: 12000, maximumAge: 120000 });
  }

  /* ---- Słupsk–Ustka ---- */
  function kursyU(d, k) { var x = U.typy[U.dni[d]]; return x ? x[k] : []; }
  function ustka() {
    var t = teraz(), d = data(), k = ust.k, f = function (x) { return !ust.typ || U.przew[x[2]].t === ust.typ; };
    var l = kursyU(d, k).filter(f), noc = d === t.d ? kursyU(plus(d, -1), k).filter(f).filter(function (x) { return x[0] >= 1440 && x[0] - 1440 >= t.m; }).map(function (x) { return [x[0] - 1440, x[1] === null ? null : x[1] - 1440, x[2]]; }) : [];
    var ost = l[l.length - 1], n = 0; l = noc.concat(l);
    var m = d === t.d ? t.m : -1, juz = l.filter(function (x) { return x[0] < m; }).length;
    var btn = function (a, v, tx, on) { return '<button type="button" class="ch" data-' + a + '="' + v + '" aria-pressed="' + on + '">' + tx + "</button>"; };
    var h = '<div class="rz">' + btn("k", "su", "Słupsk → Ustka", k === "su") + btn("k", "us", "Ustka → Słupsk", k === "us") + "</div>" + wyborDnia() + '<div class="rz">' + btn("t", "", "Wszystkie", !ust.typ) + btn("t", "pociag", "Pociągi", ust.typ === "pociag") + btn("t", "autobus", "Autobusy", ust.typ === "autobus") + "</div>";
    U.uwagi.forEach(function (u) { if (d >= u.od && d <= u.do) h += '<p class="uw">' + esc(u.t) + "</p>"; });
    if (!U.dni[d]) h += '<p class="uw">Dla tego dnia nie mamy jeszcze rozkładu Słupsk–Ustka. Dane sięgają do ' + krotka(U.do) + ".</p>";
    if (juz && !ust.wcz) h += '<button type="button" class="ch" data-wcz>Pokaż wcześniejsze (' + juz + ")</button>";
    var w = l.filter(function (x) { return x[0] >= m || ust.wcz; });
    if (w.length) h += '<ul class="lista">' + w.map(function (x) {
      var p = U.przew[x[2]], st = p[k], min = x[0] < m;
      return "<li" + (min ? ' class="minelo"' : "") + '><span class="nr ' + (p.t === "pociag" ? "poc" : p.l === "200" ? "p200" : "n500") + '">' + esc(p.l) + "</span><span>" + (p.t === "pociag" ? "Pociąg " : "Autobus ") + esc(p.n) + "<small>" + esc(st[0]) + (x[1] !== null ? " → " + hm(x[1]) + " " + esc(st[1]) : "") + "</small>" + (x === ost ? '<small class="ost">Ostatni ' + (ust.typ ? "z listy" : "kurs") + "</small>" : "") + '</span><span class="t">' + hm(x[0]) + (x[0] >= 1440 ? "<small>po północy</small>" : d === t.d && !min ? "<small>" + za(x[0] - t.m) + "</small>" : "") + "</span></li>";
    }).join("") + "</ul>";
    else if (U.dni[d]) h += "<p>Na ten dzień nie ma już kursów na liście.</p>";
    h += '<p class="cicho">Sprawdzone u przewoźników ' + krotka(U.spr) + ". Autobusy zatrzymują się też po drodze, a podane godziny dotyczą głównych przystanków.</p><h2>Kup bilet do Ustki</h2><p class=\"cicho\">Bilet normalny: pociąg 9 zł, autobus 10,50 zł. Ceny sprawdzone 23.12.2026.</p><div class=\"bil\">" + window.Dojazd.kup(["R22", "200", "500"]) + "</div>";
    $("ustka").innerHTML = h;
  }

  /* ---- linie ---- */
  function linia() {
    var box = $("linie"), d = data();
    if (!lin) { box.innerHTML = '<h2>Linie miejskie w Słupsku</h2><div class="kaf">' + linie.map(function (l) { return '<button type="button" data-l="' + esc(l) + '">' + esc(l) + "</button>"; }).join("") + '</div>' + (linie.indexOf("14") < 0 ? '<p class="cicho">Linia 14 jest czasowo zawieszona.</p>' : ""); return; }
    var h = '<button type="button" class="ch" data-wstecz>‹ ' + (lin.s ? "Trasa" : "Wszystkie linie") + '</button><div class="gora"><h2>Linia ' + esc(lin.l) + "</h2></div>" + wyborDnia() + uwagaMiasto(d) + uwaga11(lin.l === "11");
    var K = [];
    (M.dni[d] || []).forEach(function (u) { M.k[u].forEach(function (k) { var w = M.w[k[0]]; if (w[0] === lin.l) K.push([w, k[1]]); }); });
    var kier = [0, 1].map(function (r) { // najdłuższa trasa danego kierunku
      var b = null, c = {}; K.forEach(function (x) { if (x[0][1] !== r) return; c[x[0][2]] = (c[x[0][2]] || 0) + 1; if (!b || x[0][3].length > b[3].length) b = x[0]; });
      return b && { w: b, n: Object.keys(c).sort(function (x, y) { return c[y] - c[x]; }).slice(0, 2).map(kierunek).join(" / ") };
    });
    if (!K.length) { box.innerHTML = h + (uwagaMiasto(d) ? "" : "<p>Tego dnia linia nie kursuje.</p>"); return; }
    if (!kier[lin.r]) lin.r = 1 - lin.r;
    h += '<div class="rz">' + kier.map(function (x, i) { return x ? '<button type="button" class="ch" data-r="' + i + '" aria-pressed="' + (lin.r === i) + '">' + esc(x.n) + "</button>" : ""; }).join("") + "</div>";
    if (!lin.s) {
      var S = kier[lin.r].w[3].slice(); // przystanki wariantów, których nie ma na głównej trasie, dopisujemy na końcu
      K.forEach(function (x) { if (x[0][1] === lin.r) x[0][3].forEach(function (s) { if (S.indexOf(s) < 0) S.push(s); }); });
      var g = kier[lin.r].w[3].length, li = function (s) { return '<li><button type="button" data-s="' + s + '">' + esc(M.p[s][0]) + "</button></li>"; };
      h += '<p>Wybierz przystanek, aby zobaczyć godziny.</p><ul class="lista trasa">' + S.slice(0, g).map(li).join("") + "</ul>" + (S.length > g ? '<h3>Tylko w części kursów</h3><ul class="lista trasa">' + S.slice(g).map(li).join("") + "</ul>" : "");
    } else {
      var s = +lin.s, T = [], t = teraz();
      K.forEach(function (x) { if (x[0][1] !== lin.r) return; for (var i = 0; i < x[0][3].length - 1; i++) if (x[0][3][i] === s) T.push([x[1] + x[0][4][i], x[0][2]]); });
      T.sort(function (a, b) { return a[0] - b[0]; }); var gl = {}, zn = [], cz = {};
      T.forEach(function (x) { cz[x[1]] = (cz[x[1]] || 0) + 1; }); Object.keys(cz).sort(function (a, b) { return cz[b] - cz[a]; }).forEach(function (n, i) { gl[n] = i ? "abcdefghij"[i - 1] : ""; zn.push([gl[n], n]); });
      var H = {}; T.forEach(function (x) { var k = Math.floor(x[0] / 60); (H[k] = H[k] || []).push(x); });
      h += "<h3>" + esc(M.p[s][0]) + ", stanowisko " + esc(M.p[s][1]) + '</h3><p class="cicho">' + dluga(d) + "</p>" + (T.length ? '<ul class="lista godz">' + Object.keys(H).map(Number).sort(function (a, b) { return a - b; }).map(function (k) { return "<li><b>" + k % 24 + "</b><div>" + H[k].map(function (x) { return "<span" + (d === t.d && x[0] < t.m ? ' class="minelo"' : "") + ">" + String(x[0] % 60).padStart(2, "0") + gl[x[1]] + "</span>"; }).join(" ") + "</div></li>"; }).join("") + '</ul><p class="cicho">' + zn.map(function (z) { return (z[0] ? z[0] + " – " : "bez litery – ") + "kierunek " + esc(kierunek(z[1])); }).join("<br>") + "</p>" : "<p>Tu nie ma odjazdów w tym kierunku (przystanek końcowy).</p>");
    }
    box.innerHTML = h;
  }
  function zrodla() {
    $("kupB").innerHTML = window.Dojazd.kup(["miasto", "R22", "200", "500"]);
    $("zrodla").innerHTML = '<ul class="lista">' + [["Autobusy miejskie w Słupsku", M.zrodlo + ". Dane z " + krotka(M.wydanie) + ", ważne do " + krotka(M.do), M.url]].concat(U.przew.map(function (p) { return [(p.t === "pociag" ? "Pociągi " : "Autobusy ") + p.n + ", linia " + p.l, "Sprawdzone " + krotka(p.spr) + ". Pokazujemy do " + krotka(p.do), p.url]; })).map(function (x) { return '<li style="display:block"><b>' + esc(x[0]) + "</b><small>" + esc(x[1]) + '</small><small><a target="_blank" rel="noopener" href="' + esc(x[2]) + '">Strona przewoźnika</a></small></li>'; }).join("") + "</ul>";
  }

  /* ---- nawigacja: stan w adresie, więc działa „wstecz” ---- */
  var stan = { v: "dojazd" }, WID = ["dojazd", "odjazdy", "ustka", "linie", "pomoc"];
  function rysuj() {
    WID.forEach(function (v) { $(v).hidden = v !== stan.v; });
    document.querySelectorAll("nav button,.py").forEach(function (b) { if (b.dataset.v === stan.v) b.setAttribute("aria-current", "page"); else b.removeAttribute("aria-current"); });
    $("skroty").hidden = stan.v !== "dojazd" || window.Dojazd.maCel(); if (stan.v === "dojazd") window.Dojazd.pokaz(); else if (stan.v === "odjazdy") { startOdj(); przystanek(); } else if (stan.v === "ustka") ustka(); else if (stan.v === "linie") linia();
  }
  function hash() { return "#" + stan.v + (stan.v === "odjazdy" && stan.p ? "=" + encodeURIComponent(stan.p) + (stan.c ? "&do=" + encodeURIComponent(stan.c) : "") : stan.v === "ustka" ? "=" + ust.k : "="); }
  function ustaw(o) { stan = Object.assign({ v: "odjazdy" }, o); try { history.pushState(null, "", hash()); } catch (e) { } rysuj(); window.scrollTo(0, 0); }
  function zHash() {
    var m = /^#(dojazd|odjazdy|ustka|linie|pomoc)(?:=([^&]*))?(?:&do=(.*))?$/.exec(location.hash) || [], dk = function (x) { try { return decodeURIComponent(x || ""); } catch (e) { return ""; } };
    stan = { v: m[1] || pam("odj_widok4") || "dojazd" }; if (WID.indexOf(stan.v) < 0) stan.v = "dojazd";
    if (stan.v === "odjazdy") { if (idx[dk(m[2])]) stan.p = dk(m[2]); if (stan.p && idx[dk(m[3])]) stan.c = dk(m[3]); }
    if (stan.v === "ustka" && m[1]) ust.k = m[2] === "us" ? "us" : "su"; if (stan.v === "linie") lin = null; rysuj();
  }
  document.addEventListener("click", function (e) {
    var b = e.target.closest("button"); if (!b || !M || b.closest("#dojazd") || b.closest("#skroty") || b.closest("#film")) return; var x = b.dataset;
    if (x.v) { dzien = null; lin = null; if (x.v !== "pomoc") pam("odj_widok4", x.v); ustaw({ v: x.v }); }
    else if (x.p) { ileP = 12; ustaw({ p: x.p }); }
    else if ("gps" in x) { b.textContent = "Szukam…"; lokalizuj(); }
    else if (x.d) { dzien = x.d === teraz().d ? null : x.d; ileP = 12; ust.wcz = false; rysuj(); }
    else if ("u" in x) { var u = ulub(), i = u.indexOf(stan.p); if (i < 0) u.push(stan.p); else u.splice(i, 1); pam("odj_ulub", JSON.stringify(u)); przystanek(); }
    else if ("bezcelu" in x) ustaw({ p: stan.p });
    else if ("wiecej" in x) { ileP += 20; przystanek(); }
    else if (x.k) { ust.k = x.k; ust.wcz = false; try { history.replaceState(null, "", hash()); } catch (z) { } ustka(); }
    else if ("t" in x) { ust.typ = x.t; ustka(); }
    else if ("wcz" in x) { ust.wcz = true; ustka(); }
    else if (x.l) { lin = { l: x.l, r: 0 }; linia(); window.scrollTo(0, 0); }
    else if (x.r) { lin.r = +x.r; lin.s = null; linia(); }
    else if (x.s) { lin.s = x.s; linia(); window.scrollTo(0, 0); }
    else if ("wstecz" in x) { if (lin.s) lin.s = null; else lin = null; linia(); }
  });
  document.addEventListener("change", function (e) { if (e.target.type === "date" && e.target.value) { dzien = e.target.value === teraz().d ? null : e.target.value; ileP = 12; ust.wcz = false; rysuj(); } });
  window.addEventListener("popstate", function () { if (M) zHash(); });

  function zegar() { $("zegar").textContent = hm(teraz().m); }
  function pobierz(n) { return fetch(n, { cache: "no-cache" }).then(function (r) { if (!r.ok) throw 0; return r.json(); }); }
  function wczytaj() {
    return Promise.all([pobierz("miasto.json"), pobierz("ustka.json")]).then(function (r) {
      M = r[0]; U = r[1]; idx = {}; M.p.forEach(function (s) { idx[s[0]] = 1; }); nazwy = Object.keys(idx);
      linie = Object.keys(M.w.reduce(function (a, w) { a[w[0]] = 1; return a; }, {})).sort(function (a, b) { return a - b || a.localeCompare(b); }); zrodla();
      window.Dojazd.gotowe({ teraz: teraz, hm: hm, esc: esc, norm: norm, plus: plus, dluga: dluga, krotka: krotka, kierunek: kierunek, pam: pam, uwaga11: function (d) { return M.wydanie < "2026-12-31" && d >= "2027-01-01" ? '<p class="uw">Linia 11: ZIM zapowiedział osobny komunikat o kursowaniu od 1 stycznia 2027. Sprawdź go przed podróżą.</p>' : ""; } }, M, U);
    });
  }
  if (/^#\w+$/.test(location.hash)) { try { history.replaceState(null, "", location.hash + "="); } catch (e) { } }
  zegar(); podpowiedzi($("skad"), $("podpS"), function (n) { ileP = 12; ustaw({ p: n }); });
  wczytaj().then(zHash).then(function () { window.scrollTo(0, 0); }).catch(function () { $("odjazdy").hidden = false; $("start").innerHTML = '<p class="uw">Nie udało się wczytać rozkładu. Sprawdź internet i otwórz aplikację ponownie.</p>'; });
  var ost = Date.now(), pop = "";
  setInterval(function () { // co minutę odświeżamy listy, ale nie w trakcie pisania
    zegar(); var t = teraz().m; if (!M || t === pop) return; pop = t;
    var a = document.activeElement; if (a && a.tagName === "INPUT") return;
    if (stan.v === "ustka") ustka(); else if (stan.v === "odjazdy" && stan.p) przystanek();
  }, 5000);
  document.addEventListener("visibilitychange", function () { if (document.visibilityState === "visible" && Date.now() - ost > 36e5) { ost = Date.now(); wczytaj().then(rysuj).catch(function () { }); } });
  if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(function () { });
})();

/* ---- film: wczytuje się dopiero po naciśnięciu przycisku ---- */
(function () {
  var d = document.getElementById("film"), v = d.querySelector("video");
  document.addEventListener("click", function (e) {
    var b = e.target.closest("[data-film]");
    if (b) { if (v.getAttribute("src") !== b.dataset.film) v.src = b.dataset.film; if (d.showModal) d.showModal(); else d.setAttribute("open", ""); var p = v.play(); if (p) p.catch(function () { }); }
    else if (e.target === d || e.target.id === "filmX") { if (d.close) d.close(); else { d.removeAttribute("open"); v.pause(); } }
  });
  d.addEventListener("close", function () { v.pause(); });
})();
