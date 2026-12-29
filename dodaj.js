/* Przycisk „Dodaj do telefonu” na pierwszym ekranie. Znika po dodaniu, po zamknięciu wraca za 30 dni. */
(function () {
  "use strict";
  var K = "dodaj_ukryj", ev = null, box = null, ua = navigator.userAgent;
  function czyt() { try { return +localStorage.getItem(K) || 0; } catch (e) { return 0; } }
  function zap(t) { try { localStorage.setItem(K, String(t)); } catch (e) { } }
  if (window.matchMedia("(display-mode: standalone)").matches || navigator.standalone || czyt() > Date.now()) return;
  var ios = /iphone|ipad|ipod/i.test(ua) || (/macintosh/i.test(ua) && navigator.maxTouchPoints > 1);
  var fb = /FBAN|FBAV|Instagram|Messenger/i.test(ua), tel = ios || /android/i.test(ua) || window.matchMedia("(pointer: coarse)").matches;
  var IK = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="2.500" width="12" height="19" rx="3"/><path d="M12 7.500v6.500M9 11.300l3 3 3-3M10.500 18.200h3"/></svg>';
  var css = ".dod{position:fixed;left:50%;transform:translateX(-50%);z-index:15;display:flex;align-items:center;background:#fff;color:#1d1d26;border-radius:99px;box-shadow:0 2px 6px rgba(0,0,0,.14),0 10px 28px rgba(0,0,0,.2);font:inherit;transition:opacity .2s;max-width:calc(100vw - 20px)}" +
    ".dod[hidden],.dod.nie{visibility:hidden;opacity:0}.dod button{font:inherit;font-weight:700;font-size:16px;border:0;background:none;color:inherit;cursor:pointer;min-height:50px;display:flex;align-items:center;gap:8px;white-space:nowrap;margin:0;box-shadow:none}.dod .d1{padding:0 6px 0 18px}.dod .d2{width:46px;justify-content:center;padding:0;color:#5b5b68;font-size:18px}" +
    ".dod svg,.dodo svg{width:24px;height:24px;flex:none;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}" +
    ".dodo{border:0;border-radius:24px;padding:22px;width:min(360px,calc(100vw - 32px));box-sizing:border-box;background:#fff;color:#1d1d26;font:inherit;line-height:1.45}.dodo::backdrop{background:rgba(0,0,0,.5)}.dodo h2{margin:0 0 12px;font-size:21px;color:inherit}.dodo ol{margin:0;padding:0 0 0 22px;display:grid;gap:10px}.dodo p{margin:0}.dodo button{font:inherit;font-weight:700;width:100%;min-height:50px;margin:18px 0 0;border:0;border-radius:99px;background:#1d1d26;color:#fff;cursor:pointer}";
  function ukryj(dni) { zap(Date.now() + dni * 864e5); if (box) box.remove(); box = null; }
  function opis() {
    var d = document.createElement("dialog"); d.className = "dodo"; d.setAttribute("aria-label", "Dodaj do telefonu");
    d.innerHTML = "<h2>Dodaj do telefonu</h2>" + (fb ? "<ol><li>Dotknij <b>⋯</b> lub <b>⋮</b> w rogu ekranu.</li><li>Wybierz <b>Otwórz w przeglądarce</b>.</li><li>Tam znów dotknij „Dodaj do telefonu”.</li></ol>"
      : ios ? "<ol><li>Dotknij <b>Udostępnij</b> (kwadrat ze strzałką w górę).</li><li>Wybierz <b>Do ekranu początkowego</b>.</li><li>Dotknij <b>Dodaj</b>.</li></ol>"
      : "<ol><li>Dotknij menu przeglądarki <b>⋮</b> lub <b>☰</b>.</li><li>Wybierz <b>Dodaj do ekranu głównego</b> albo <b>Zainstaluj aplikację</b>.</li></ol>") + '<button type="button">Rozumiem</button>';
    d.addEventListener("click", function (e) { if (e.target === d || e.target.tagName === "BUTTON") d.close(); });
    d.addEventListener("close", function () { d.remove(); });
    document.body.appendChild(d); if (d.showModal) d.showModal(); else d.setAttribute("open", "");
  }
  function miejsce() {
    if (!box) return;
    var dol = 0;
    [].forEach.call(document.querySelectorAll("nav"), function (n) { var r = n.getBoundingClientRect(); if (r.height && r.bottom > innerHeight - 40 && /fixed|sticky/.test(getComputedStyle(n).position)) dol = Math.max(dol, innerHeight - r.top); });
    box.style.bottom = dol + 12 + "px"; box.classList.toggle("nie", scrollY > 160);
  }
  function pokaz() {
    if (box || czyt() > Date.now()) return;
    var s = document.createElement("style"); s.textContent = css; document.head.appendChild(s);
    box = document.createElement("div"); box.className = "dod"; box.setAttribute("role", "region"); box.setAttribute("aria-label", "Instalacja");
    box.innerHTML = '<button type="button" class="d1">' + IK + 'Dodaj do telefonu</button><button type="button" class="d2" aria-label="Zamknij">✕</button>';
    box.querySelector(".d1").onclick = function () {
      if (!ev) return opis();
      var e = ev; ev = null; e.prompt(); e.userChoice.then(function (w) { if (w && w.outcome === "accepted") ukryj(3650); });
    };
    box.querySelector(".d2").onclick = function () { ukryj(30); };
    document.body.appendChild(box); miejsce();
  }
  window.addEventListener("beforeinstallprompt", function (e) { e.preventDefault(); ev = e; pokaz(); });
  window.addEventListener("appinstalled", function () { ukryj(3650); });
  window.addEventListener("scroll", miejsce, { passive: true }); window.addEventListener("resize", miejsce);
  if (tel) setTimeout(pokaz, 1500);
})();
