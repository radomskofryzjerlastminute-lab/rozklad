#!/usr/bin/env python3
"""Pobiera z OpenStreetMap (© autorzy OpenStreetMap, ODbL) adresy, miejsca, chodniki i przebieg tras Słupsk–Ustka.
Tworzy adresy.json (adresy i miejsca) oraz piesze.bin (sieć dróg dla pieszych). Uruchamia to GitHub raz w miesiącu.
Gdy dane są podejrzane, kończy się błędem i zostawia poprzednie pliki."""
import collections, heapq, json, math, re, struct, sys, time, urllib.parse, urllib.request
OBSZARY = ["54.400,16.930,54.530,17.160", "54.555,16.810,54.602,16.910"]  # Słupsk z okolicą, Ustka
KORYTARZ = "54.455,16.830,54.590,17.040"
SERWERY = ["https://overpass-api.de/api/interpreter", "https://overpass.private.coffee/api/interpreter", "https://maps.mail.ru/osm/tools/overpass/api/interpreter"]
LAT0, LON0 = 54.39, 16.80
GRAN = [tuple(map(float, o.split(","))) for o in OBSZARY + [KORYTARZ]]

def pytaj(q):
    q = "[out:json][timeout:180];" + q
    for proba in range(12):
        u = SERWERY[proba % len(SERWERY)]
        try:
            r = urllib.request.Request(u, urllib.parse.urlencode({"data": q}).encode(), {"User-Agent": "rozklad.naszlastminute.pl kontakt@naszlastminute.pl"})
            d = json.load(urllib.request.urlopen(r, timeout=240))
            if d.get("elements"): return d["elements"]
            print("pusto", u, d.get("remark", ""))
        except Exception as e: print("blad", u, e)
        time.sleep(12 + 6 * proba)
    sys.exit("OpenStreetMap nie odpowiada, zostawiam poprzednie pliki")

def m(a, b):  # metry
    return math.hypot((a[0] - b[0]) * 111200, (a[1] - b[1]) * 111200 * math.cos(math.radians(54.5)))
def poz(e): return (e["lat"], e["lon"]) if "lat" in e else (e["center"]["lat"], e["center"]["lon"]) if "center" in e else None
def sklej(f): return "(" + "".join(f.replace("BBOX", o) for o in OBSZARY) + ");"

# ---- adresy ----
ulice, widziane = collections.defaultdict(dict), 0
for e in pytaj(sklej('nwr["addr:housenumber"](BBOX);') + "out tags center;"):
    t, p = e["tags"], poz(e)
    if not p: continue
    miasto = t.get("addr:city") or t.get("addr:place"); ul = t.get("addr:street") or t.get("addr:place")
    if not miasto or not ul: continue
    for n in re.split(r"\s*[;,]\s*", t["addr:housenumber"]):
        if 0 < len(n) < 9: ulice[(miasto.strip(), ul.strip())].setdefault(n.upper() if re.match(r"\d+[a-z]$", n) else n, p); widziane += 1
miasta = sorted({k[0] for k in ulice})
W = lambda p: (round((p[0] - LAT0) * 1e5), round((p[1] - LON0) * 1e5))
kl = lambda n: (int(re.match(r"\d+", n)[0]) if re.match(r"\d+", n) else 9999, n)
u = [[s, miasta.index(c), [x for n in sorted(d, key=kl) for x in (n, *W(d[n]))]] for (c, s), d in sorted(ulice.items(), key=lambda x: (x[0][1], x[0][0]))]

# ---- miejsca ----
RODZ = {"hospital": "szpital", "clinic": "przychodnia", "doctors": "przychodnia", "school": "szkoła", "kindergarten": "przedszkole", "university": "uczelnia", "college": "szkoła", "townhall": "urząd",
        "courthouse": "sąd", "library": "biblioteka", "theatre": "teatr", "cinema": "kino", "police": "policja", "post_office": "poczta", "place_of_worship": "kościół", "marketplace": "targ", "community_centre": "dom kultury",
        "mall": "centrum handlowe", "supermarket": "sklep", "museum": "muzeum", "attraction": "atrakcja", "hotel": "hotel", "station": "dworzec", "stadium": "stadion", "sports_centre": "sport", "park": "park",
        "swimming_pool": "basen", "water_park": "aquapark", "cemetery": "cmentarz", "beach": "plaża", "public_transport": "dworzec", "government": "urząd", "nursing_home": "dom opieki", "social_facility": "pomoc społeczna", "lighthouse": "latarnia"}
q = "".join(f'nwr["name"]["{k}"~"^({v})$"](BBOX);' for k, v in (
    ("amenity", "hospital|clinic|doctors|school|kindergarten|university|college|townhall|courthouse|library|theatre|cinema|police|post_office|place_of_worship|marketplace|community_centre|nursing_home|social_facility"),
    ("shop", "mall|supermarket"), ("tourism", "museum|attraction|hotel"), ("railway", "station"), ("leisure", "stadium|sports_centre|park|swimming_pool|water_park"), ("landuse", "cemetery"), ("natural", "beach"), ("office", "government"), ("man_made", "lighthouse")))
miejsca, byly = [], []
for e in pytaj(sklej(q) + "out tags center;"):
    t, p = e["tags"], poz(e)
    r = next((RODZ[t[k]] for k in ("amenity", "shop", "tourism", "railway", "leisure", "landuse", "natural", "office", "man_made") if t.get(k) in RODZ), None)
    if not p or not r or any(n == t["name"] and m(p, b) < 250 for n, b in byly): continue
    byly.append((t["name"], p)); miejsca.append([t["name"], r, *W(p), 1 if p[0] > 54.54 else 0])
miejsca.sort()

# ---- sieć ----
def siec(el, ok):
    N = {e["id"]: (e["lat"], e["lon"]) for e in el if e["type"] == "node" and any(a - .004 <= e["lat"] <= c + .004 and b - .006 <= e["lon"] <= d + .006 for a, b, c, d in GRAN)}; G = collections.defaultdict(dict)
    for e in el:
        if e["type"] != "way" or not (k := ok(e.get("tags", {}))): continue
        for a, b in zip(e["nodes"], e["nodes"][1:]):
            if a in N and b in N and a != b: G[a][b] = G[b][a] = min(G[a].get(b, 9e9), m(N[a], N[b]) * k)
    return N, G
def pieszo(t):
    h = t.get("highway")
    if h in ("motorway", "motorway_link", "trunk", "trunk_link", "construction", "proposed", "raceway", "bus_guideway", "corridor", "abandoned", "razed", "platform") or t.get("foot") in ("no", "private"): return 0
    if t.get("access") in ("no", "private") and t.get("foot") not in ("yes", "designated", "permissive"): return 0
    if t.get("area") == "yes" and h == "service": return 0
    return 1
N, G = siec(pytaj(sklej('way["highway"](BBOX);') + "out body;>;out skel qt;"), pieszo)
# zostają tylko duże, połączone części sieci
komp, seen = [], set()
for s in G:
    if s in seen: continue
    st, c = [s], []; seen.add(s)
    while st:
        x = st.pop(); c.append(x)
        for y in G[x]:
            if y not in seen: seen.add(y); st.append(y)
    komp.append(c)
zost = {x for c in komp if len(c) > 400 for x in c}
def uprosc(P, eps):  # Douglas–Peucker, zwraca indeksy
    st, ost = [(0, len(P) - 1)], {0, len(P) - 1}; kx = math.cos(math.radians(54.5))
    while st:
        a, b = st.pop(); ax, ay = P[a][1] * kx, P[a][0]; bx, by = P[b][1] * kx, P[b][0]; L = math.hypot(bx - ax, by - ay); naj = (0, None)
        for i in range(a + 1, b):
            px, py = P[i][1] * kx, P[i][0]; d = abs((bx - ax) * (ay - py) - (ax - px) * (by - ay)) / L if L else math.hypot(px - ax, py - ay)
            if d * 111200 > naj[0]: naj = (d * 111200, i)
        if naj[0] > eps: ost.add(naj[1]); st += [(a, naj[1]), (naj[1], b)]
    return sorted(ost)
wez = {x for x in zost if len(G[x]) != 2}; kraw, uzyte = set(), set()
for s in wez:
    for y in G[s]:
        if (s, y) in uzyte: continue
        c = [s, y]
        while c[-1] not in wez:
            n = [z for z in G[c[-1]] if z != c[-2]]
            if not n: break
            c.append(n[0])
        uzyte.add((c[0], c[1])); uzyte.add((c[-1], c[-2]))
        c = [c[i] for i in uprosc([N[z] for z in c], 4)] if c[0] != c[-1] else c
        for a, b in zip(c, c[1:]): kraw.add((min(a, b), max(a, b)))
ids = sorted({x for k in kraw for x in k}, key=lambda i: (round(N[i][0], 3), N[i][1])); nr = {x: i for i, x in enumerate(ids)}
if len(ids) > 65535: sys.exit("Za duża sieć: %d węzłów" % len(ids))
bin_ = struct.pack("<III", 0x504A4431, len(ids), len(kraw)) + b"".join(struct.pack("<HH", *W(N[i])) for i in ids) + b"".join(struct.pack("<HH", *sorted((nr[a], nr[b]))) for a, b in sorted(kraw, key=lambda k: (nr[k[0]], nr[k[1]])))

# ---- przebieg tras Słupsk–Ustka i przystanki w Ustce ----
prz = [(e["tags"].get("name", ""), e["tags"].get("ref", "") or e["tags"].get("local_ref", ""), poz(e)) for e in pytaj(f'(node["highway"="bus_stop"]({OBSZARY[1]});node["public_transport"="platform"]({OBSZARY[1]}););out;')]
print("PRZYSTANKI USTKA", [(a, b, round(p[0], 5), round(p[1], 5)) for a, b, p in prz])
st = [(e["tags"].get("name"), poz(e)) for e in pytaj(f'(nwr["railway"~"^(station|halt)$"]({KORYTARZ});nwr["railway"~"^(station|halt)$"]({OBSZARY[0]}););out tags center;')]
print("STACJE", st)
def droga(N, G, a, b):
    s, e = (min(G, key=lambda x: m(N[x], p)) for p in (a, b)); D, P, H = {s: 0}, {}, [(0, s)]
    while H:
        d, x = heapq.heappop(H)
        if x == e: break
        if d > D[x]: continue
        for y, w in G[x].items():
            if d + w < D.get(y, 9e18): D[y] = d + w; P[y] = x; heapq.heappush(H, (d + w, y))
    if e not in D: return None
    o = [e]
    while o[-1] != s: o.append(P[o[-1]])
    o = [N[x] for x in reversed(o)]; print("trasa km", round(sum(m(x, y) for x, y in zip(o, o[1:])) / 1000, 2)); return [W(o[i]) for i in uprosc(o, 8)]
SL_K, SL_A, US_K = (54.46725, 17.01710), (54.46790, 17.01560), (54.57880, 16.86070)
ust = next((p for n, p in st if n == "Ustka"), US_K); dab = next((p for n, r, p in prz if "browskiego" in n), None); wt = next((p for n, r, p in prz if "ęzeł" in n or "worzec" in n), None)
print("WEZLY", dab, wt, ust); dab = dab or ust; wt = wt or ust
Ns, Gs = siec(pytaj(f'(way["railway"="rail"]({KORYTARZ}););out body;>;out skel qt;'), lambda t: 1.0 if t.get("usage") == "main" or not t.get("service") else 4.0)
WAGI = {"trunk": 1, "primary": 1, "secondary": 1.1, "tertiary": 1.3, "unclassified": 1.8, "residential": 1.9, "service": 3, "trunk_link": 1, "primary_link": 1, "secondary_link": 1.1, "living_street": 3}
Nd, Gd = siec(pytaj(f'way["highway"~"^({"|".join(WAGI)})$"]({KORYTARZ});out body;>;out skel qt;'), lambda t: WAGI.get(t.get("highway"), 0))
trasy = {"R22": droga(Ns, Gs, SL_K, US_K), "200": droga(Nd, Gd, SL_A, dab), "500": droga(Nd, Gd, SL_A, wt)}
print("adresy", widziane, "ulic", len(u), "miejsc", len(miejsca), "sieć", len(ids), len(kraw), len(bin_), "trasy", {k: v and len(v) for k, v in trasy.items()})
if widziane < 4000 or len(ids) < 8000 or not all(trasy.values()): sys.exit("Dane podejrzane, zostawiam poprzednie pliki")
json.dump({"data": time.strftime("%Y-%m-%d"), "lat0": LAT0, "lon0": LON0, "m": miasta, "u": u, "x": miejsca, "trasy": trasy, "wezly": {"dab": dab, "dw": wt, "st": ust}, "przyst": [[a, b, *W(p)] for a, b, p in prz], "stacje": [[n, *W(p)] for n, p in st if n]},
          open("adresy.json", "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
open("piesze.bin", "wb").write(bin_)
