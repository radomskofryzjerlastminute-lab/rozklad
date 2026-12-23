# Kiedy odjazd? – Słupsk, Ustka i okolice

Adres: https://rozklad.naszlastminute.pl (GitHub Pages, plik `CNAME` – nie usuwać).

- `miasto.json` – autobusy miejskie, z otwartych danych ZIM Słupsk. Tworzy go `generuj.py`. GitHub robi to sam raz dziennie (zakładka **Actions**, zadanie „Aktualizacja rozkładu ZIM”). Gdy dane są podejrzane, zostaje poprzedni plik.
- `ustka.json` – pociągi i autobusy Słupsk–Ustka, przepisane ręcznie z tabliczek SKM, PKS Słupsk i Nord Express 23.12.2026. **Nie aktualizuje się samo.**
- Godzin nie wolno zgadywać. Brak pewnych danych = komunikat w `uwagi`.
- Po zmianie `index.html`, `app.js` lub `style.css` podnieść `?v=` w `index.html` i `sw.js` oraz numer `CACHE` w `sw.js`.
- Test z inną datą: `?teraz=2027-01-04T07:00`.

## Kiedy sprawdzić ręcznie
- przed 1 stycznia 2027: komunikat ZIM o linii 11 (ostrzeżenie jest w `app.js`, funkcja `uwaga11`),
- przed 14 marca 2027: nowy rozkład SKM R22,
- przed 1 maja 2027: rozkłady letnie PKS 200 i Nord Express 500.

## Kawa
Karta „Postaw kawę” jest pod każdą zakładką (`index.html`, sekcja `id="kawa"`), kod QR to `kawa-qr.png`. Link: https://buycoffee.to/kawadlalastminute. Nie usuwać.
