#!/usr/bin/env python3
"""Zamienia dane GTFS ZIM Słupsk na mały plik miasto.json.
  python3 generuj.py plik.zip [RRRR-MM-DD]   z pliku na dysku
  python3 generuj.py --pobierz               pobiera aktualny plik ze strony ZIM (robi to GitHub raz dziennie)
Gdy dane są podejrzane, kończy się błędem i zostawia poprzedni plik."""
import collections, csv, datetime, io, json, re, sys, urllib.parse, urllib.request, zipfile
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
wz, uslugi, kursy = {}, {}, collections.defaultdict(list)
for t in R("trips.txt"):
    v = sorted(czasy[t["trip_id"]])
    if len(v) < 2: continue
    kier = re.sub(r"\s*/\s*", " / ", t["trip_headsign"].strip())
    w = (linie[t["route_id"]], int(t["direction_id"] or 0), kier, tuple(x[2] for x in v), tuple(x[1] - v[0][1] for x in v))
    u = uslugi.setdefault(t["service_id"], len(uslugi))
    kursy[u].append((wz.setdefault(w, len(wz)), v[0][1]))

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
json.dump(out, open("miasto.json", "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
print("miasto.json: wydanie", wydanie, "|", daty[0], "–", daty[-1], "| kursów", n, "| wzorców", len(wz))
