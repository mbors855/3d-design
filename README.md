# Digital Denture CAD

Scannen en ontwerpen in de browser: individuele lepels, beetplaten en protheses op een 3D-scan van de kaak, plus een orderoverzicht voor 3Shape-exports. Alles rekent op het toestel zelf; er gaat niets naar een server.

> Prototype · niet klinisch gevalideerd · niet voor productie zonder controle in slicer/CAM en door een tandtechnicus.

## Pagina's

| Pagina | Wat |
|---|---|
| `index.html` | Ontwerpen. **Eenvoudig**: scan kiezen, werkstuk kiezen, klaar. **Alle instellingen**: elke stap apart (opdrachtbon → scan → analyse → lepel / beetplaat → opstelling → basis → bewerken → controle → productie) |
| `scanner.html` | Scannen met de telefoon: met alleen een film rond het model (v95; de film wordt eerst gekeurd, v96), of met een geprint scanblad en een lijnlaser. De scan gaat meteen door naar het ontwerpen |
| `orders.html` | Orderoverzicht: 3Shape-export (ZIP of losse .3ox/.inf/.stl/.pts) inlezen, controleren, printsimulatie, naamgeving |
| `scan-lab/` | Scanlab V0.114 (ChatGPT): losse proef met film zonder laser, voor droge testmodellen. Geeft geen maat en geen export; staat onder *Alle instellingen → Scan*. Vanaf v95 doet `scanner.html` dit wél, met maat |

Nederlands, Engels en Duits; taalknop rechtsboven.

## Openen

Het programma gebruikt JavaScript-modules en heeft een webserver nodig (dubbelklikken op `index.html` werkt niet).

- **Online:** GitHub Pages van deze repository.
- **Lokaal:** `npm start` (of `python3 -m http.server 8000`) en dan `http://localhost:8000`.

De camera in `scanner.html` werkt alleen via https of op `localhost`.

## Eraan werken

Regels, werkwijze en valkuilen: [`AGENTS.md`](AGENTS.md). Waar wat staat: [`docs/KAART.md`](docs/KAART.md) (wordt vanzelf bijgewerkt). Wat er per versie veranderde en wat er gemeten is: [`CHANGELOG.md`](CHANGELOG.md).

| Opdracht | Wat | Duur (2 kernen) |
|---|---|---|
| `npm run snel` | korte unit tests | ± 20 s |
| `npm test` | alle unit tests (Node 20+) | ± 1,5 min |
| `npm run controle` | alles vóór oplevering: code, vertalingen, privacy, unit tests, korte ronde in Chrome, bediening, scannen | ± 5 min |
| `npm run controle -- --alles` | hetzelfde met alle 33 gevallen in Chrome | ± 10 min |
| `npm run versie -- 93` | nieuw versienummer op alle plekken | seconden |

Chrome-tests gebruiken Playwright en openen de pagina's rechtstreeks van schijf. `tests/browser/e2e.mjs` maakt per geval een volledig werkstuk en vergelijkt het met `tests/browser/ijkpunt.json`; schermafdrukken staan in `tests/browser/out/`.

## Wat is gemeten, en waarop

- **Ontwerpen** (v61, echte lab-export, 51 STL-bestanden): weefselzijde + nieuwe plaat 39/39 gesloten; beetplaten mediaan 0,04–0,13 mm afwijking van de 3Shape-buitenvorm.
- **Hoektanden en papil** (v93): alleen op nagemaakte kaken, nog niet op een echte scan van een tandeloze bovenkaak. De punten zijn in beeld te verslepen.
- **Maat uit waswal of oude prothese** (v94): alleen op nagemaakte wallen en protheses met bekende maat (hoektand 0–0,7 mm ernaast). Een echte scan van een waswal of oude prothese is nog niet geprobeerd.
- **Scannen** (v92): alleen in nagebootste camerabeelden van een kaak met bekende vorm, nog niet met een echte telefoon en laser. Zie `CHANGELOG.md`. Bedoeld voor individuele lepels; meet eerst zelf een bekend model na.
- **Scannen met een film** (v95): getoetst op één echte iPhone-film (een stuk fleecestof, zonder maat) en op nagebootste films van een gipskaak met bekende vorm. Een echte film van een gipsmodel op het scanblad is nog niet geprobeerd. Gladde, witte gipsmodellen hebben tekening nodig (occlusiespray, potloodstippen).

De kern van Scanlab heeft eigen tests: `node --test scan-lab/*.test.mjs`.

Licenties van gebruikte onderdelen: zie `NOTICE`.
