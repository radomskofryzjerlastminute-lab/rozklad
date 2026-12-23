#!/usr/bin/env python3
"""Zamienia dane GTFS ZIM Słupsk na mały plik miasto.json.
  python3 generuj.py plik.zip [RRRR-MM-DD]   z pliku na dysku
  python3 generuj.py --pobierz               pobiera aktualny plik ze strony ZIM (robi to GitHub raz dziennie)
Gdy dane są podejrzane, kończy się błędem i zostawia poprzedni plik."""
import collections, csv, datetime, io, json, math, re, sys, urllib.parse, urllib.request, zipfile
STRONA = "https://zimslupsk.pl/otwarte-dane.html"

def pobierz(u):
    r = urllib.request.Request(u, headers={"User-Agent": "rozklad.naszlastminute.pl"})
    return urllib.request.urlopen(r, timeout=60).read()

if sys.argv[1:] == ["--pobierz"]:
    html = pobierz(STRONA).decode("utf-8", "replace")
    m = re.findall(r'href="([^"]*?(\d{4}-\d\d-\d\d)[^"/]*\.zip)"', html)
    if not m: sys.exit("Nie znaleziono pliku GTFS na stronie ZIM")
    href, wydanie = max(m, key=lambda x: x[1])
    url = urllib.parse.urljoin("https://zimslupsk.pl/", href)
    if urllib.parse.urlparse(url).hostname not in ("zimslupsk.pl", "www.zimslupsk.pl"): sys.exit("Nieoczekiwany adres pliku")
    raw = pobierz(url)
else:
    raw = open(sys.argv[1], "rb").read()
    wydanie = sys.argv[2] if len(sys.argv) > 2 else re.search(r"\d{4}-\d\d-\d\d", sys.argv[1])[0]

Z = zipfile.ZipFile(io.BytesIO(raw))
def R(n):
    p = [x for x in Z.namelist() if x.split("/")[-1] == n]
    return list(csv.DictReader(io.StringIO(Z.read(p[0]).decode("utf-8-sig")))) if p else []
mn = lambda s: int(s.split(":")[0]) * 60 + int(s.split(":")[1])

# kalendarz: data -> lista usług (calendar.txt + wyjątki z calendar_dates.txt)
dni = collections.defaultdict(set)
KOL = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"]
for c in R("calendar.txt"):
    d, e = (datetime.datetime.strptime(c[k], "%Y%m%d").date() for k in ("start_date", "end_date"))
    while d <= e:
        if c[KOL[d.weekday()]] == "1": dni[d.isoformat()].add(c["service_id"])
        d += datetime.timedelta(1)
for c in R("calendar_dates.txt"):
    k = "-".join((c["date"][:4], c["date"][4:6], c["date"][6:]))
    (dni[k].add if c["exception_type"] == "1" else dni[k].discard)(c["service_id"])

linie = {r["route_id"]: r["route_short_name"] or r["route_id"] for r in R("routes.txt")}
stopy = R("stops.txt"); nr = {s["stop_id"]: i for i, s in enumerate(stopy)}
czasy = collections.defaultdict(list)
for x in R("stop_times.txt"): czasy[x["trip_id"]].append((int(x["stop_sequence"]), mn(x["departure_time"]), nr[x["stop_id"]]))
wz, uslugi, kursy, ksz_wz = {}, {}, collections.defaultdict(list), {}
for t in R("trips.txt"):
    v = sorted(czasy[t["trip_id"]])
    if len(v) < 2: continue
    kier = re.sub(r"\s*/\s*", " / ", t["trip_headsign"].strip())
    w = (linie[t["route_id"]], int(t["direction_id"] or 0), kier, tuple(x[2] for x in v), tuple(x[1] - v[0][1] for x in v))
    u = uslugi.setdefault(t["service_id"], len(uslugi))
    kursy[u].append((wz.setdefault(w, len(wz)), v[0][1])); ksz_wz.setdefault(w, t.get("shape_id", ""))

daty = sorted(k for k, v in dni.items() if v)
n = sum(map(len, kursy.values()))
dzis = datetime.date.today().isoformat()
if n < 1500 or len(stopy) < 150 or len({w[0] for w in wz}) < 10 or not daty or ("--pobierz" in sys.argv and daty[-1] < dzis):
    sys.exit(f"Dane podejrzane (kursy {n}, przystanki {len(stopy)}, do {daty[-1:]}) – zostawiam poprzedni plik")
out = {"wydanie": wydanie, "od": daty[0], "do": daty[-1],
       "zrodlo": "Zarząd Infrastruktury Miejskiej w Słupsku", "url": STRONA,
       "dni": {k: sorted(uslugi[s] for s in dni[k] if s in uslugi) for k in daty},
       "p": [[s["stop_name"], s["stop_code"].split("/")[-1].zfill(2), round(float(s["stop_lat"]), 5), round(float(s["stop_lon"]), 5)] for s in stopy],
       "w": [list(w) for w in wz], "k": {u: sorted(v) for u, v in sorted(kursy.items())}}
# przebieg linii na mapę (shapes.txt): trasy.json, uproszczony do kilku metrów i wczytywany dopiero z mapą
def uprosc(P, eps=6):
    st, ost, kx = [(0, len(P) - 1)], {0, len(P) - 1}, math.cos(math.radians(54.5))
    while st:
        a, b = st.pop(); ax, ay, bx, by = P[a][1] * kx, P[a][0], P[b][1] * kx, P[b][0]; L = math.hypot(bx - ax, by - ay); naj = (0, None)
        for i in range(a + 1, b):
            px, py = P[i][1] * kx, P[i][0]; d = abs((bx - ax) * (ay - py) - (ax - px) * (by - ay)) / L if L else math.hypot(px - ax, py - ay)
            if d * 1.112 > naj[0]: naj = (d * 1.112, i)
        if naj[0] > eps: ost.add(naj[1]); st += [(a, naj[1]), (naj[1], b)]
    return [P[i] for i in sorted(ost)]
ksz = collections.defaultdict(list)
for x in R("shapes.txt"): ksz[x["shape_id"]].append((int(x["shape_pt_sequence"]), round(float(x["shape_pt_lat"]) * 1e5), round(float(x["shape_pt_lon"]) * 1e5)))
def koduj(v):
    P = uprosc([q[1:] for q in sorted(v)]); o = [*P[0]]
    for a, b in zip(P, P[1:]): o += [b[0] - a[0], b[1] - a[1]]
    return o
lista, ktory = [], {}
def ksztalt(i):
    if i not in ktory:
        k = koduj(ksz[i]) if ksz.get(i) else []
        if k not in lista: lista.append(k)
        ktory[i] = lista.index(k)
    return ktory[i]
json.dump({"wydanie": wydanie, "t": [ksztalt(ksz_wz[w]) for w in wz], "s": lista}, open("trasy.json", "w"), separators=(",", ":"))
json.dump(out, open("miasto.json", "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
print("miasto.json: wydanie", wydanie, "|", daty[0], "–", daty[-1], "| kursów", n, "| wzorców", len(wz))
