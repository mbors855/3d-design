# Wat er per versie veranderde

Nieuwste versie bovenaan, met wat er veranderde, waarom, en de meetresultaten. De [README](README.md) beschrijft hoe het programma nu werkt.

## Nieuw in 102: brede inhammen in de scanrand

### Voor de gebruiker

- **Brede inhammen in de scanrand (tot 14 mm) worden netjes aangevuld**, in plaats van open te blijven of de rand te laten inspringen. Het aangevulde stuk is paars (niet gescand) en staat in het verslag van *Scan voorbereiden*.
- **Geen vleugels meer aan de basis.** Waar de plooi niet gescand is, liep de rand soms 12 mm de wang in. Nu hooguit 1,5 mm verder van de kam dan op het gescande deel.
- **Geen scherpe punt meer** tussen een uitgespaard bandje en de rand ernaast.

### Hoe het werkt

- `js/border.js`: `fillInlets` vult inhammen tot 2 × de ingestelde inhambreedte. Slaat de vulling dubbel, dan wordt hij in een andere richting geknipt; lukt dat niet, dan gaat er een smal randje van de rafelige scanwand af (hooguit vijf driehoeken breed) en wordt opnieuw gevuld. Lukt het nog niet, dan blijft de scan zoals hij was. Een opening aan de tongzijde binnen de driehoek van de referentiepunten telt niet als inham.
- `js/anatomy.js`: `proposeOutline` begrenst de rand op aangevuld gebied (`limits`).
- `js/main.js`: `roundTips` nog eens na `carveFrena`, met straal 1,5 mm.

### Gemeten op nagemaakte onderkaken met steg en een grillige rand

| Werkstuk | v101 fout | v102 fout |
|---|---|---|
| Lepel | 1 van 9 | 0 van 17 |
| Prothese uit één stuk | 2 van 9 | 0 van 17 |
| Prothese met losse tanden | 1 van 5 | 0 van 13 |

- Acht van deze kaken zijn pas na het bouwen gemaakt en getest. In alle 47 werkstukken: 0 mm in de kaak, 0 snijdende driehoeken, hooguit 0,04 mm te krap.
- De 37 vaste testgevallen: allemaal gesloten, zonder snijdende driehoeken, 0 mm in de kaak. 33 veranderden hooguit 0,2 % in volume. *B_lepel_scanrand* (+8,5 %) en *B_beet_wal_regels* (+12 %) werden groter: de plaat stond naast de steg open en is nu dicht. *G_grillig_lepel* −0,7 %, *G_grillig_prothese* +1,8 %.

### Wat nog niet goed is

- Bij 2 van de 17 lepels zit nog een hoek van ongeveer 80° in de rand naast een inham.
- In *B_lepel_scanrand* zit een ondiep kuiltje aan de buitenkant naast de steg; de plaat is daar even dik.
- **Niet getoetst op de echte onderkaak met steg.** Niet geprint en niet op een telefoon geprobeerd.

## Nieuw in 101: grillige scanrand met diepe inhammen

### Voor de gebruiker

- **Een scan met een diepe, grillige inham in de rand** geeft veel minder vaak een werkstuk dat in de kaak steekt of te krap zit.
- **De basis kan niet meer stil wegvallen.** Ligt een werkstuk niet op de kaak omdat er een stuk ontbreekt, dan zegt het programma nu: niet gebruiken, en wat je kunt doen.

### Hoe het werkt

- `js/border.js`: een vulling van een inham die dubbelslaat over de scan wordt geweigerd (`foldLength`); daarna wordt alleen het binnenste, kleinere deel van de inham geprobeerd.
- `js/kruisingen.js`: groeien twee stukken aanvulling in een inham over elkaar heen, dan worden ze daar korter (`layeredColumns`). Ze kruisten niet, dus dat bleef onopgemerkt.
- `js/csg.js`: een onderdeel met één vrijwel plat driehoekje werd als 'niet gesloten' afgekeurd. Die fout zat er al langer in en kwam bij het bouwen van deze versie aan het licht: de hele basis viel weg terwijl er 'gesloten ✓' stond.

### Gemeten op 9 nagemaakte onderkaken met steg en een grillige rand

| Werkstuk | v100 fout | v101 fout | Diepste punt in de kaak v100 → v101 |
|---|---|---|---|
| Lepel (9) | 3 | 1 | 5,01 → 0,33 mm |
| Prothese uit één stuk (9) | 3 | 2 | 5,97 → 0,66 mm |
| Prothese met losse tanden (5) | 3 | 1 | 2,31 → 0 mm |

- Fout = meer dan 0,2 mm in de kaak, meer dan 0,2 mm te krap, of meer dan 50 snijdende paren. Eén lepel zat in v100 1,7 mm te krap; nu hooguit 0,07 mm.
- De 35 bestaande testgevallen: 22 gelijk, 13 anders, allemaal hooguit 0,07 % in volume, gesloten en zonder snijdende driehoeken.

### Wat nog niet goed is

- Twee van de negen prothesen die in v100 goed waren, zijn het nu niet: één steekt 0,66 mm in de kaak onder een steil aangevuld stuk, één heeft 66 snijdende paren bij een open gebleven inham (dat laatste meldt het programma). Eén lepel steekt 0,33 mm in de kaak, één andere heeft één snijdend paar.
- Scherpe hoeken in de rand van de lepel naast een inham zijn er nog.
- **Niet getoetst op de echte onderkaak met steg.** Niet geprint en niet op een telefoon geprobeerd.

## Nieuw in 100: tanden zonder basis eronder

### Voor de gebruiker

- **Een 7 waar geen basis onder zit, wordt weggelaten** (hals meer dan 2 mm buiten de rand). Hij is de laatste van de rij, dus er ontstaat geen gat. *Controle* meldt het. Niet bij handmatig opstellen, zelf gekozen elementen of een oude prothese als voorbeeld.
- **Geen wangbandje meer waar de scan ophoudt.** Het programma zag het einde van een scan soms aan voor een wangbandje en maakte daar een extra inkeping in de rand, juist onder de kiezen.
- **Een tand die buiten de rand staat, steekt daar niet meer in de kaak.**

### Hoe het werkt

- `js/anatomy.js`: een bandje telt alleen als de helling ernaartoe echt gescand is (hooguit 35 % aangevuld).
- `js/main.js`: het blok waarmee tanden op het tandvlees worden afgesneden hield 1,5 mm voorbij de rand op; het reikt nu tot 1,5 mm voorbij de verst uitstekende tand (`overReach`). Losse tanden in sockets worden daar ook ingekort. `dropUnsupportedSevens` haalt een 7 zonder basis weg.

### Gemeten op nagemaakte onderkaken met steg

| Proef | v99 | v100 |
|---|---|---|
| Rand 4 mm naar binnen bij de 37, prothese uit één stuk: diepste punt in de kaak | 0,07 mm | 0 |
| Zelfde proef, losse tanden (sockets) | 0,41 mm | 0 |
| Scan houdt linksachter op: verkeerde wangbandjes | 1 of 2 | 0 |

### Wat nog niet bewezen is

- **Niet getoetst op de echte onderkaak met steg** (prothese met sockets: 5,3 mm in de kaak bij element 37 in v98). De proef hierboven lijkt erop, maar gaf een veel kleinere fout. Tot het op dat model gemeten is: sockets daar niet gebruiken.
- Houdt de scan ook onder een 6 op, dan blijft de 6 staan en steekt hij nog tot 2 mm voorbij de scan naar beneden. Het programma meldt dat hij buiten de rand staat.

## Nieuw in 99: v97 en v98 samengevoegd

- v97 (het juiste advies bij een element boven een lip- of wangbandje) en v98 (rafelige scans) zijn in twee losse werksessies gemaakt. Dit is de samenvoeging; er zit verder niets nieuws in.
- v98 is teruggezet uit die andere sessie; de programmabestanden waren gelijk aan de voorbeeldpagina van v98.
- **Niet opnieuw gemeten op de echte onderkaak met steg:** dat bestand was er bij het samenvoegen niet. De getallen onder v98 zijn van v98 zelf. v97 veranderde alleen een melding, geen vormen.

## Nieuw in 98: rafelige scans, zoals ze echt van de scanner komen

### Voor de gebruiker

- **Een echte scan met losse flarden** (tong, wang, mondbodem) geeft nu een werkstuk zonder flarden. Vroeger bouwde het programma de plaat ook op stukken scan die over elkaar heen lagen: de plaat sneed zichzelf en stak in de kaak.
- *Scan voorbereiden* meldt hoeveel facetten zijn weggehaald waar de scan door zichzelf heen liep.
- Het aanvullen van de rand wordt vanzelf korter waar het anders zou omklappen. Loopt de rand recht naar beneden, dan komt er hooguit 3 mm bij (de prothese kreeg een flap van 12 mm aan de tongzijde).

### Hoe het werkt

- `js/kruisingen.js`: `cutCrossings` haalt snijdende facetten met één ring buren weg; `extendBorderSafe` maakt de aanvulling plaatselijk korter. Scanpunten worden niet verschoven.
- `js/border.js`: een vulling die iets kruist wordt niet gemaakt; het gat wordt dan ruimer geopend. Rond kruisende plekken gaan rafels tot 6 mm breed weg, en flapjes die binnen 1 mm over het oppervlak liggen. Een gaaf stuk achter een smalle hals (het trigonum) blijft staan.
- `js/meshcheck.js`: snijdende plekken in een werkstuk worden één voor één hersteld; een laatste spikkel wordt gladgestreken (hooguit 0,15 mm per punt).

### Gemeten op één echte onderkaak met steg (286.000 facetten, in Chrome)

| Werkstuk | Snijdende paren v96 → v98 | Diepste punt in de kaak v96 → v98 |
|---|---|---|
| Beetplaat over de steg | 16.117 → 0 | 2,11 → 0 mm |
| Beetplaat zonder steg | 4.511 → 0 | 2,11 → 0 mm |
| Lepel over de steg | 13.157 → 0 | 3,76 → 0,03 mm |
| Lepel zonder steg | 1.653 → 0 | 2,69 → 0,03 mm |
| Prothese uit één stuk, over de steg | 5.214 → 0 | 2,28 → 0 mm |
| Prothese uit één stuk, zonder steg | 7.089 → 0 | 2,28 → 0 mm |
| Prothese met sockets, over de steg | 7.913 → 803 | 2,28 → 5,3 mm (één punt) |

- De zes goede werkstukken zijn gesloten en uit één deel. Pasvlak van beetplaat en prothese uit één stuk: 99 % binnen 0,002 mm van de scan.

- De 33 vaste testgevallen: 31 precies gelijk, 2 (oude beetplaat met vinnen) minder dan 0,6 % anders, geen fouten.

### Wat nog niet goed is

- Prothese met losse tanden (sockets) op dit model: nog snijdende plekken achter links, waar element 37 3 mm buiten de basis staat.
- De prothese heeft op dit model een puntige uitloper in de wangrand rechts achter: de aanvulling is daar grillig. Nakijken en de lijn verslepen.
- Voorbereiden duurt op deze scan ruim 20 seconden langer. Niet getest op een telefoon en niet geprint.

## Nieuw in 97: het juiste advies bij een hoektand boven het wangbandje

### Voor de gebruiker

- **Verkeerd advies weg.** Stond een element buiten de basisrand, dan zei het programma altijd *teken de omtrek ruimer*. Staat het element boven een lip- of wangbandje, dan is dat fout: de prothese zou op het bandje drukken. Nu zegt het programma dat de rand daar met opzet is uitgespaard en zo moet blijven.
- **Alle elementen worden genoemd**, niet alleen het ergste (dus 13 én 23).
- Is de rand echt te krap, dan blijft het oude advies staan.

### Gemeten

- In v94 tot en met v96 stond dit als open punt: *element 23 staat 1,1 of 1,9 mm buiten de rand* (*T_bk_lang* en *T_bk_regel_tuber*). Oorzaak: op deze nagemaakte kaken ligt het wangbandje precies bij de hoektand. Zonder uitsparing loopt de rand daar 6 à 7 mm verder naar buiten. De 13 staat er net zo goed buiten (1,0 en 1,6 mm).
- De vorm van de werkstukken is niet veranderd.

### Wat nog niet bewezen is

- Of de uitsparing (7 mm breed, 4 mm diep) goed is op een echte kaak, moet een echte scan laten zien.


## Nieuw in 96: de film wordt gekeurd voordat het rekenen begint

### Voor de gebruiker

- **Je weet binnen een paar seconden of je film goed is.** Vroeger bleek pas na 1 à 2 minuten rekenen dat een film te weinig houvast gaf. Nu zegt het programma het meteen na het lezen, met wat eraan mis is en wat je eraan doet.
- **Slechte film:** het programma stopt en vraagt om een nieuwe film. *Toch uitrekenen* kan altijd.
- **Film die beter kan:** het rekenen gaat gewoon door. Onder de voortgang staan tips voor een volgende film.
- Er wordt gekeken naar: tekening op het model, te licht of te donker, bewogen beelden, te ver weg, en of je helemaal rond bent gegaan. In het Nederlands, Engels en Duits.

### Hoe het werkt (`js/scan/keuring.js`)

- Alleen het model telt mee: op het scanblad het stuk binnen de ring, anders het midden van het beeld.
- Houvast: ± 130 plekken op het model worden teruggezocht in het volgende bewaarde beeld, bij 14 beeldparen. Het getal is het deel dat duidelijk teruggevonden wordt.
- Rondgang: met scanblad uit de stand van de camera; zonder blad uit de draaiing van het beeld, en alleen als die goed te volgen is.
- Mislukt het keuren zelf, dan gaat het rekenen gewoon door.

### Gemeten

Tien nagebootste films (1080 × 1920, samengedrukt als H.264), eerst gekeurd en daarna helemaal uitgerekend:

| Film | Houvast | Oordeel | Scan binnen 0,2 mm |
|---|---|---|---|
| Gips met spetters | 0,96 | goed | 78 % |
| Gips met spetters, halve ronde | 0,88 | kan beter: niet rond | 64 % |
| Onderkaak, fijne korrel | 0,79 | kan beter: tekening | 48 % |
| Onderkaak, zwakke korrel | 0,78 | kan beter: tekening | 34 % |
| Gips met fijne korrel | 0,60 | slecht | 29 % |
| Glad gips | 0,59 | slecht | 16 % |
| Gips met zwakke korrel | 0,56 | slecht | 13 % |
| Spetters, zonder scanblad | 0,98 | goed | 54 van 55 beelden geplaatst (geen maat) |
| Glad gips, zonder scanblad | 0,57 | slecht | 32 van 52 beelden geplaatst |
| Fijne korrel, zonder scanblad | 0,54 | slecht | 39 van 55 beelden geplaatst |

- Keuren duurt 0,4–2,2 seconden op een rekenserver.
- Deze films zijn sterker samengedrukt dan die van v95 en hebben minder beelden; daardoor liggen de percentages lager dan in de tabel van v95. Gips met alleen een fijne korrel, zonder spray of stippen, haalt het dan niet.

### Ook

- v89 tot en met v95 stonden alleen in een eerdere werksessie en zijn teruggehaald. Alle programmabestanden (`js/`, `css/`) zijn gelijk aan de voorbeeldpagina van v95. De drie vaste gevallen met waslijnen en een oude prothese ontbraken eerst en staan weer in `tests/browser/cases.json`; het ijkpunt is opnieuw gemaakt met de code van v95.

### Wat nog niet bewezen is

- De grenzen komen van nagebootste films. Een echte film van een gipsmodel moet laten zien of ze goed staan.
- Hoe lang het keuren op een telefoon duurt is niet gemeten.

## Nieuw in 95: scannen met alleen een film, zonder laser

### Voor de gebruiker

- **Scannen met alleen de telefoon.** `scanner.html` begint nu met een keuze: *Alleen met je telefoon* of *Met een lijnlaser*. Bij de film: *Film maken* (opent de camera-app) of *Film kiezen*, 15 tot 30 seconden rustig rond het model. Het programma kiest zelf de scherpe beelden, volgt de tekening op het model van beeld tot beeld, rekent de stand van de camera in elk beeld uit en daarna per beeld de diepte. Daaruit komt het oppervlak, net als bij de lijnscan. Er gaat niets naar een server.
- **Met het scanblad eronder klopt de maat vanzelf** (alleen bladzijde 1, de schijf). Zonder blad kan ook: het programma laat dan de tafel weg en vraagt om twee punten in de scan aan te tikken en hun echte afstand in te vullen.
- **Tips op het scherm** voor een goede film: tekening op het model (occlusiespray van ± 40 cm, of potloodstippen), stil licht met de lamp van de telefoon uit, langzaam en het hele model in beeld. Lukt het niet, dan zegt het programma wat er misging, met dezelfde tips.
- Het rekenen loopt over alle kernen van het toestel (hooguit vier threads); de film blijft in beeld met de stappen eronder.

### Hoe het werkt (`js/scan/`)

- `volgen.js`: beeldpiramide; voor het volgen telt alleen de tekening (elk punt gedeeld door het gemiddelde eromheen), niet het schaduwverloop dat met de lamp meeschuift. Punten volgen met Lucas-Kanade (met de verwachte draaiing) en nameten met een vervormbare mal.
- `standen.js`: bundle adjustment (camera's, punten, brandpunt en lensvervorming samen), punten uit stralen, begin uit twee beelden, schuiven-draaien-schalen.
- `film.js`: beelden kiezen op scherpte en verschuiving, sporen, camerastanden (met scanblad direct uit de merktekens, zonder blad uit de sporen), elk punt nameten in alle beelden waar het te zien is (ook als de camera er later langskomt), dieptebeelden plannen, net maken, tafel herkennen.
- `diepte.js`: per beeld een dieptebeeld dat vanuit de punten groeit (scheve vlakjes, licht en contrast tellen niet mee), gaten vullen met een groter venster, randen bijknippen, en alle dieptebeelden tegen elkaar controleren.
- `filmwerker.js`: het rekenwerk in threads. Test: `tests/filmsim.mjs` maakt een nagebootste film van een gipskaak (perspectief, lamp, onscherpte, ruis), `tests/browser/filmscan.mjs` maakt daar een WebM van.

### Gemeten

Jouw film (iPhone 16, 4K 60 beelden/s HDR, 11,7 s, een fleecestof, geen scanblad):

- 38 van 38 gekozen beelden geplaatst. De eerste 0,8 s was onscherp (scherpstellen) en is vanzelf overgeslagen.
- Er zit in 4K niet meer detail dan in de helft: het programma leest op 1080 × 1920. Brandpunt 0,90 × de lange zijde, bijna geen lensvervorming.
- Met de lamp van de telefoon aan ziet de fleece er na 8–10° al anders uit; het programma meet dat en neemt dan dichter bij elkaar liggende beelden (7° in plaats van 11°).
- Wat aan het begin en aan het eind van de film gemeten is, valt op elkaar: mediaan 0,1 mm verschil (bij een aangenomen afstand van 200 mm).
- Ter controle dezelfde beelden door COLMAP (een bekend fotogrammetrieprogramma) gehaald: de camerastanden verschillen mediaan 0,17 mm, hooguit 0,25 mm, op een camerabaan van 240 mm.
- Een oppervlak van 124 000 driehoeken. In Chrome op een rekenserver met 2 kernen: 2 minuten.

Nagebootste films van een gipskaak (60–75 mm) op het scanblad, één ronde, 1080 × 1920; afwijking van het weefsel tot de scan:

| Film | Binnen 0,2 mm | Binnen 0,5 mm | Mediaan |
|---|---|---|---|
| Gips met fijne korrel | 92 % | 99,7 % | 0,04 mm |
| Gips met spetters (occlusiespray) | 92 % | 99,7 % | 0,05 mm |
| Fijne korrel, samengedrukt zoals een telefoonfilm | 88 % | 98,8 % | 0,06 mm |
| Vaste lamp in plaats van de lamp van de telefoon | 96 % | 100 % | 0,04 mm |
| Onderkaak | 86 % | 99,5 % | 0,05 mm |
| Zonder scanblad, maat uit één afstand (beste geval) | 81 % | 95,7 % | 0,09 mm |
| Glad gips met weinig tekening, samengedrukt | 45 % | 71 % | 0,24 mm |
| Glad gips | 34 % | 61 % | 0,34 mm |

- Met het scanblad: de hoeken van de merktekens 0,004–0,009 mm van hun plek op het blad, de camera's 0,06–0,1 mm van de echte plek zonder bijpassen, het brandpunt binnen 0,05 %.
- Bij glad gips meldt het programma gaten (of te weinig tekening); er wordt niets verzonnen.
- Duur van de hele keten (één thread, rekenserver): 1–1,5 minuut per film. In Chrome met de nagebootste film van 1080 × 1920: 1,5 minuut, met jouw film 2,3 minuten (rekenserver met 2 kernen).
- Alle controles groen: 169/169 unit tests (5 nieuw), 33 werkstukken in Chrome gelijk aan het ijkpunt, bediening 7/7, scanprogramma 5/5 (2 nieuw: film met scanblad tot en met de lepel, film zonder blad met de maat invullen, in het Engels).

### Wat nog niet kan of niet bewezen is

- **Nog geen echte film van een gipsmodel.** Alles hierboven met een kaak is nagebootst; de enige echte film was van een fleecestof, zonder maat.
- Glad, wit gips heeft tekening nodig (spray of stippen). Hoeveel tekening een echt model heeft, moet een echte film laten zien.
- Zonder scanblad hangt de maat af van de afstand die je invult: 1 % ernaast is 1 % in de hele scan.
- Hoe lang het op een telefoon duurt is niet gemeten; verwacht ± 1–2 minuten.
- Tijdens het filmen geeft het programma nog geen aanwijzingen; je filmt met de camera-app.

## Nieuw in 94: maat van de tanden uit de hoektanden, de kaak en de beethoogte; waswal en oude prothese als voorbeeld

### Voor de gebruiker

- **De hoektanden zijn de referentie voor de maat.** De voortanden vullen precies van hoektand tot hoektand, de zijtanden de rest van de kam, en de lengte volgt uit de beethoogte. Waar de hoektanden staan, komt in deze volgorde: een punt dat je zelf versleept hebt, de lijnen op een waswal, de hoektanden van een oude prothese, en anders de papil of het wangbandje.
- **Waswal met lijnen** (`js/tandmaat.js`). Het programma leest de groefjes die de tandarts in de wal kerft: middellijn, hoektandlijnen en lachlijn. De hoektanden komen op de lijnen, de middellijn gaat mee, en met een lachlijn reiken de voortanden tot daar. Staat er maar één hoektandlijn, dan wordt de andere kant gespiegeld; staan er geen lijnen, dan zegt het programma dat en komen de hoektanden van de kaak eronder.
- **Oude prothese (copy denture).** Elke tand wordt apart gelezen: waar hij begint en eindigt, hoe hoog hij staat. De nieuwe tanden krijgen dezelfde maat, dezelfde plek en dezelfde hoogte; voortanden en zijtanden hebben elk hun eigen maat. Ook vlak versleten protheses worden als prothese herkend, niet als wal.
- **Voorbeeld in een andere stand gescand? Het programma past het zelf op de kaak** (`js/passen.js`), als de binnenkant van de prothese of plaat is meegescand. Het meldt dat, met hoe goed het past. Past het nergens, dan zegt het dat op het scherm *Hoektanden en middellijn* en bij de controle; eerst werd zo'n voorbeeld stil overgeslagen.
- **Lengte van de tanden volgt de beethoogte.** Weinig ruimte tussen kam en occlusievlak: kortere kronen (tot 25 %), zodat ze niet meer afgesneden worden. Veel ruimte: tot 10 % langer. De snijranden blijven waar ze horen. Pas als kronen 8 % korter nog niet passen, gaat het occlusievlak hoger. Te zetten met *Lengte van de tanden volgt de beethoogte*; *Tandlengte (%)* komt erbovenop.
- **Beethoogte bijstellen** met + en − (0,5 mm per tik), bovenop de automatische hoogte of die van het voorbeeld. Handig bij een versleten oude prothese.
- **Middellijn en hoektandlijnen op de beetwal.** Een nieuwe beetplaat met wal krijgt drie fijne groefjes op de punten van de modelanalyse, om in de mond te controleren. Verzet de tandarts een lijn (een tweede groef ernaast), dan telt na het scannen die van de tandarts. Punten verslepen kan nu ook bij de beetplaat.
- **Eenvoudige bediening:** het voorbeeld staat als eigen knop op het scherm *Klopt dit?*, bij *Aanpassen* staan *Beethoogte* en *Lengte van de tanden*, en bij *Klaar* de maat van de voortand en waar de hoektanden vandaan komen. Meldingen staan op de telefoon bovenin, niet meer over de grote knop.
- **Proberen zonder eigen scan:** bij de voorbeeldkaak staan *Probeer een waswal* en *Probeer een oude prothese* (`js/proefvoorbeeld.js`).
- **Per patiënt.** Tandmaat, tandlengte en beethoogte gaan bij een nieuwe scan terug naar de beginwaarde; eerst kreeg de volgende patiënt ongemerkt dezelfde tandmaat. Ze staan wel in het project, net als het voorbeeld zelf en de lengte van de tanden.
- Voorbeeld en tegenkaak mogen ook PLY of OBJ zijn. Het bestandsvenster liet dat al toe, maar het openen lukte niet.

### Gemeten

| Op proefmodellen met bekende maat | Versie 93.1 | Versie 94 |
|---|---|---|
| Waswal: hoektand naast de lijn (4 wallen) | 0,4–3,2 mm | 0,0–0,3 mm |
| Oude prothese: breedte van de nieuwe tanden (6 protheses, 92–110 %) | 92–114 % van de oude | 99–104 % |
| Oude prothese: hoektand naast de oude | 0,4–2,3 mm | 0,1–0,7 mm |
| Oude prothese: gemiddeld over alle tanden (grootste) | 0,5–2,7 mm (5,1) | 0,3–0,4 mm (0,8) |
| Middelste bovensnijtand op een wal van 7,5 / 11 / 14 mm | 10,8 / 10,8 / 10,8 mm | 8,9 / 11,8 / 11,5 mm (lachlijn op 11) |

- Lijnen op de wal: alle gevonden op 0,3 mm nauwkeurig, vanaf 0,3 mm diep en met 0,1 mm ruis; op wallen zonder lijnen geen enkele verzonnen.
- Voorbeeld in een andere stand: 125 willekeurige standen, alle 125 goed, hooguit 0,004 mm ernaast, gemiddeld 1 s. Met 0,1 mm ruis 0,03 mm. De andere kaak of een wal zonder binnenkant wordt geweigerd.
- 33 volledige werkstukken in Chrome: alle gesloten, geen zelfdoorsnijding, niets in de kaak.

### Wat nog niet kan of niet bewezen is

- Alles is gemeten op proefkaken, proefwallen en protheses uit de computer. Er was geen echte scan van een waswal of een oude prothese op een tandeloze kaak om mee te proberen.
- Staan de lijnen verder uit elkaar dan de breedste voortanden (samen 53 mm langs de boog), dan blijven de hoektanden ervoor staan; bij lijnen op 54 mm 2 mm. *Controle* meldt het.
- Een wal die zonder binnenkant gescand is, moet wel in dezelfde stand als de kaak liggen.

### Werken aan het programma

- `js/tandmaat.js`: `rimLines` (groeven op de wal), `readTeeth` / `wornTeeth` / `oldPlace` / `oldHeight` (tanden van een oude prothese), `crownRoom` en `chooseHeights` (lengte uit de beethoogte). `js/passen.js`: `fitOnJaw`. In `js/main.js` `exampleRef()` (wat is er op het voorbeeld gelezen), `placeExample()`, `canineGoal()`, `fitHeights()`, `sizeToOld()`.
- `data-case` in `index.html`: instelling die bij één patiënt hoort (in het project, niet op het toestel). `data-persist` blijft een voorkeur van het toestel.
- `tests/browser/e2e.mjs` bewaart en vergelijkt ook de maat van de tanden en hoe ver de hoektanden van hun punt staan. Nieuwe gevallen `L_…`; een geval met een voorbeeld is fout als een hoektand meer dan 0,8 mm naast zijn punt staat.

## Nieuw in 93.1: glad pasvlak uit één snede, en ingestelde ruimte blijft ook onder de tanden vrij

### Voor de gebruiker

- **Glad pasvlak, uit één snede.** In het 3D-beeld van het pasvlak stonden ringen van fijne lijntjes, net barsten, overal waar een tand of het tandvlees door de basis heen stak. Het waren randjes van 0,005 mm: voor de pasvorm niets, voor het oog wel, en een ander programma toont ze ook. Het hele pasvlak komt nu uit één snede.
- **Ingestelde ruimte blijft ook onder de tanden vrij.** Met *Afstand tot scan* op bijvoorbeeld 0,2 mm liepen tanden en tandvlees tot op de scan door: precies onder de tanden lag de prothese toch tegen de kaak. Geldt ook voor de beetwal en het handvat op een beetplaat.
- **Beetplaat zonder wal drukt niet meer bij de lip- en wangbandjes.** De rand lag daar 0,11–0,13 mm in het slijmvlies. Bij een plaat mét wal en bij de prothese werd dat al weggesneden, zonder wal niet.
- **Melding na een herstel klopt.** Moet het programma een paar snijdende driehoeken herstellen, dan meldt het hoe ver de lap van het ontwerp ligt. Dat was de wortel van het getal: *0,24 mm* was in werkelijkheid 0,06 mm.

### Gemeten

| Pasvlak van de prothese | Eerst | Nu |
|---|---|---|
| Randjes op het pasvlak (11 protheses uit één stuk) | 400–2.733 | 0–54 |
| Ruimte 0,2 mm ingesteld: te dicht op de scan (99 %) | 0,195 mm | 0,021 mm |
| Ruimte 0,5 mm ingesteld: te dicht op de scan (99 %) | 0,495 mm | 0,018 mm |

29 volledige werkstukken in Chrome: alle gesloten, geen zelfdoorsnijding, in geen enkel geval nog iets in de kaak. Bij de protheses zonder ingestelde ruimte ligt het pasvlak voor 99 % binnen 0,002 mm van de scan (was 0,005 mm).

### Werken aan het programma

- `tests/browser/e2e.mjs` telt de randjes op het pasvlak (`weefsel.ledges`) en vergelijkt de pasvorm met het ijkpunt. Nieuw geval *R_prothese_ruimte*.
- `csg.unionSubtractClip` kent `spacer`: de laag tussen scan en pasvlak, alleen uit de andere delen gesneden. Het weefselblok ligt 0,002 mm ín de plaat (`CLIP_IN` in `main.js`) en snijdt ook de plaat zelf: de rand drukt anders bij de bandjes 0,1–0,2 mm in het slijmvlies. Tot 1 mm van de plaatrand ligt het er 0,005 mm onder (`shell.js`, `rimGap`): daar is het pasvlak gladgestreken en zouden de twee vlakken om en om door elkaar lopen.

## Nieuw in 93: hoektanden in de modelanalyse, het STL-bestand in 3D aan het einde, elementnummers aan de goede kant

### Voor de gebruiker

- **Hoektanden en middellijn in de modelanalyse** (`js/canines.js`, `js/steps/hoektanden.js`). Bovenkaak: het programma zoekt de papil op de scan en zet beide hoektanden op één lijn daarmee, loodrecht op de middellijn. Onderkaak: de eerste premolaar staat bij het wangbandje, de hoektand één premolaarbreedte ervoor. In beeld staan de middellijn, de hoektandlijn, de boog ertussen en de punten met hun nummer, met de hoektandafstand en de breedte van het front langs de boog. Elk punt is met de vinger te verslepen (met vergrootglas); de papil is ook aan te wijzen. Bij *Eenvoudig* op het scherm *Klopt dit?* en bij *Aanpassen*, bij *Alle instellingen* in stap Analyse.
- **De voortanden worden op die punten opgesteld.** De front (1–3) krijgt de maat die van de middellijn tot het hoektandpunt past, de zijtanden de maat die op de rest van de kam past. Ze schelen hooguit 15 %; is achter te weinig kam, dan worden de voortanden iets kleiner. Eerst hadden alle tanden één maat, bepaald door de lengte van de kam. *Controle* zegt hoeveel mm elke hoektand van zijn punt staat en waarschuwt boven 2 mm. Uit te zetten in stap Analyse. Niet bij een beetwal of een oude prothese als voorbeeld: die bepalen de opstelling zelf.
- **Geen houvast, dan niets verzinnen.** Is de papil (of een wangbandje) niet te herkennen, dan staan de punten op een gemiddelde, zegt het programma dat, en verandert de opstelling niet.
- **Het STL-bestand in 3D aan het einde** (`js/eindbeeld.js`). Op het scherm *Klaar* en in stap Productie staat het bestand zelf in beeld: geschreven als STL en weer ingelezen. Het draait één keer langzaam rond tot je het aanraakt. Knoppen: *Voor*, *Zij*, *Boven*, *Pasvlak*, en *Op de kaak* voor het ontwerp met de scan eronder. Naam, maat en grootte van het bestand staan erbij. Op de telefoon heeft het beeld op dit scherm meer ruimte gekregen.
- **Nameten** in het grote venster (*Groot bekijken*): tik twee punten, de afstand staat ertussen.
- **Plaatje met vier aanzichten** (PNG, op wit, met projectcode en maat) om te bewaren of mee te mailen naar iemand die geen STL kan openen.
- **Elementnummers stonden aan de verkeerde kant.** In het boogframe heette patiënt-rechts links en andersom: de 13 stond links in de mond, *27 weggelaten* was de 17, en wie losse elementen koos, kreeg ze aan de andere kant. Dat zat er al sinds v61 in; op symmetrische demokaken valt het niet op. Vorm en plaats van de tanden waren wel goed. Hersteld, met een test die de zijde los van het programma narekent. Ook de aanzichten *Rechts* en *Links*, de meldingen en de bestandsnamen per element kloppen nu. Een project van vóór v93 opent met elke tand op dezelfde plek en het juiste nummer.
- **Middellijn nauwkeuriger.** Het middenpunt was het hoogste scanpunt binnen 0,8 mm van de symmetrie-as; daardoor liep de middellijn op een volmaakt symmetrische bovenkaak 0,5–1 mm naast het midden, en alle tanden met hem mee. Nu ligt het punt op de as zelf (0,1–0,2 mm), en ligt de papil 0,5 mm of meer ernaast, dan loopt de middellijn door de papil.
- **Kortere kronen in plaats van afgesneden halzen.** Is er boven de kam te weinig hoogte, ook met het occlusievlak zo hoog als het mag, dan kiest het programma kortere kronen. Eerst werden de halzen afgesneden en volgde een waarschuwing.
- **Scanlab V0.114 (ChatGPT)** stond op `main` en is meegenomen als losse proef, onder *Alle instellingen → Scan*. Op drie nagebootste films (12 beelden, met de exacte cameragegevens) gaf het steeds *Geen betrouwbaar oppervlak*; er komt geen maat en geen bestand uit. Voor scannen blijft de lijnscan de weg.

### Waar de regels vandaan komen

Hoektand–papil–hoektand: in 93 % van 250 betande kaken lopen papil en hoektandpunten op één lijn, bij 79 % door het midden van de papil en bij 14 % door de achterrand (Solomon en Arunachalam 2012). Eerste onderpremolaar bij het wangbandje: modelanalyse volgens P. Lerch. Het blijven gemiddelden: de papil schuift bij het slinken van de kam 1 à 2 mm naar voren. Daarom zijn de punten te verslepen.

### Gemeten

Alles op **nagemaakte** kaken; nog niet op een echte scan van een tandeloze bovenkaak.

| Papil zoeken op 618 nagemaakte bovenkaken (ruis, torus, plooien, smal of scheef verhemelte, papil op de kam, middellijn 2 mm ernaast) | |
|---|---|
| Papil aanwezig (393): gevonden | 380 (13 gemist: dan wijs je hem aan) |
| Afstand tot de echte plek, mediaan / 99 % binnen | 0,15 mm / 0,7 mm |
| Op een verkeerde plek gevonden (meer dan 2 mm) | 0 |
| Geen papil op de kaak (225): toch iets aangewezen | 3 |
| Middellijn naast het midden, symmetrische bovenkaak | 0,5–1,0 mm → 0,2 mm |

| Hoektand ten opzichte van zijn punt, na het opstellen | Afstand | Voortanden / zijtanden |
|---|---|---|
| Gewone demokaak, kam te kort voor de maat die de punten vragen | 1,2–1,8 mm | 105 % / 90 % |
| Langere kam met tuber (*T_bk_regel_tuber*) | 0,1 mm | 110 % / 102 % |
| Lange kam, met 7-en (*T_bk_lang*) | 0,7–0,8 mm | 110 % / 105 % |

28 volledige werkstukken in Chrome: alle gesloten, geen zelfdoorsnijding, niets in de kaak. Alleen het herstel van links en rechts veranderde aan de vorm niets (volume binnen 0,3 %, 28 van 28 zonder fout).

### Werken aan het programma

- `tests/browser/e2e.mjs` meldt per prothese hoe ver de hoektanden van hun punt staan. `tests/browser/bediening.mjs` loopt het hoektandscherm, het slepen met een vinger, het STL-beeld, het plaatje, het nameten en het openen van een oud project na.
- `demo.js`: de demokaak kan nu een papil op een andere plek, plooien in het verhemelte en wangbandjes op een gekozen plek krijgen. De voorbeeldkaak in het programma heeft de wangbandjes bij de eerste premolaar, zoals in de mond.
- `placeTeeth` en `layoutArch` nemen een maat per element (`scale` als functie) en een hoogte per element (`heightOf`).
- De losse weergave van een uitvoerbestand van vóór v72 stond er nog half in en is weg.

## Nieuw in 92: eenvoudige bediening, scannen met telefoon en lijnlaser, sneller werken aan het programma

### Voor de gebruiker

- **Eenvoudige bediening** (standaard; *Alle instellingen* staat rechtsboven). Scan kiezen, lepel / beetplaat / prothese kiezen, klaar. Eén vraag per scherm, grote knoppen, de hoofdknop altijd in beeld, meldingen in gewone taal. Daarna aanpassen met schuifstappen (dikte, ruimte, handvat, grootte en vorm van de tanden), de rand of een tand verslepen, en bewaren of mailen. Op de telefoon stonden over 10 stappen 199 knoppen en 111 velden in beeld, bijna allemaal lager dan 40 px; bij *Alle instellingen* zijn dat er nu 71 en 53 (de rest zit in inklapbare stukken).
- **Boven- of onderkaak wordt herkend** aan de vorm (en aan *bk* / *ok* in de bestandsnaam). Niet zeker genoeg, of vorm en naam spreken elkaar tegen: dan vraagt het programma het.
- **Scannen staat als knop op het beginscherm**, naast het openen van een bestand. Op een pc staat het vlak om een scan op te slepen zichtbaar in beeld.
- **PLY en OBJ** openen naast STL, ook in meters of centimeters (scan-apps). Het laatste werkstuk wordt vanzelf bewaard en is verder te zetten.
- **Scannen met de telefoon** (`scanner.html`): een geprint scanblad (PDF, twee bladzijden), een lijnlaser en de telefoon op een standaard. Het scherm zegt wat er nog niet goed staat, laat zien wat al gemeten is, en de scan gaat meteen door naar het ontwerpen. Een film van tevoren opnemen kan ook.
- **Lip- en wangbandjes smal uitgespaard.** Het gladstrijken van de rand maakte van de smalle V een boog van 6–8 mm, waardoor de flens ernaast te kort werd. Nu volgt de uitsparing het bandje zelf (`js/frena.js`, doorsneden om de 0,4 mm) en loopt de rand ernaast gewoon tot in de plooi.
- **Handvat en beetwal steken niet meer in de kaak.** De onderkant van het handvat was vlak en stak midden voor tot 3,4 mm door de plaat heen in het lipbandje of de kam; de beetwal tot 0,7 mm. De onderkant volgt nu de plaat. Geen enkele eerdere controle zag dit; er is een nieuwe bij (zie onder).
- **Weefselstops staan altijd op de lepel.** Hield de scan vlak bij een referentiepunt op, dan hing de stop los ernaast, terwijl *klaar voor de printer* gemeld werd. Losse stukken worden nu gemeld.
- **Te korte lepel wordt gemeld.** Ontbreekt achter een stuk kaak op de scan, dan werd het werkstuk daar stilletjes korter en stond er toch *klaar*. Loopt het achter aan één kant 4 mm of meer minder ver door, dan zegt het programma dat nu.
- **Scans met gaten.** Gaten tot 25 mm worden gedicht vóór het bijsnijden (daarna werden het inhammen waar de omtrek in vastliep: *De rand kruist of raakt zichzelf*), en verkeerd om gedraaide facetten (scan-apps) worden per vlek goed gezet.

### Het scanprogramma: wat er was en wat er nu is

`scanner.html` was de silhouetscanner die ChatGPT/Codex maakte (V1.6 · 4K). Die leidt de vorm af uit de omtrek van het model in een film. Een verhemelte, plooi of kam is aan de omtrek niet te zien, dus voor kaken kan dat niet werken. Hij staat nog in `legacy/scanner-silhouet.html`. De nieuwe meet met een laserlijn: de merktekens op draaischijf en wandkaart geven in elk beeld de maat, de stand van de camera en het vlak van de laser.

Getoetst op een demokaak waarvan de vorm precies bekend is, met **nagebootste** camerabeelden (perspectief, lensvervorming, onscherpte, ruis, kleur op halve resolutie zoals een echte camera; 2 rondes, 540 beelden van 1080 × 1920):

| | Silhouet, bovenkaak | Silhouet, onderkaak | Lijnscan, bovenkaak | Lijnscan, onderkaak | Onderkaak, brede laserlijn (2,8 mm) |
|---|---|---|---|---|---|
| Afwijking, mediaan | 2,3–3,4 mm | 2,0–2,9 mm | **0,02 mm** | **0,03 mm** | 0,07 mm |
| 90% binnen | 8,7–12,3 mm | 6,8–8,8 mm | 0,12 mm | 0,13 mm | 0,37 mm |
| 99% binnen | – | – | 0,24 mm | 0,33 mm | 1,5 mm |
| Kaak gemeten (binnen 0,1 / 0,5 mm) | – / 10–14% | – / 10–17% | 94 / 99,8% | 91 / 99,6% | 61 / 94% |

Een lepel maken op zo'n scan lukt in alle geteste gevallen (ook op ruwe scans met gaten).

- **Veel licht.** Op fel verlicht wit papier verdwijnt de laserlijn bijna. Van 30 proefbeelden waren er eerst 7 bruikbaar, nu 81 van 90. Kan het toestel het, dan zet het programma de belichting zelf lager; anders zegt het *Te veel licht: doe een lamp uit of ga uit de zon*.
- **Brede laserlijn.** De lijn van een gewone waterpaslaser is vaak ± 2 mm breed. Met een nagebootste lijn van 2,8 mm viel eerst 38% van de beelden af en ontbrak twee derde van de kaak. Nu doen alle beelden mee (6% valt op het eind nog af) en is 94% van de kaak gemeten: het zoekvenster groeit met de lijn mee, de lijn op wand en schijf wordt alleen op blanco papier gemeten, de lijn op de schijf moet bij die op de wand horen, en twijfelachtige punten aan de rand van een lijnstuk tellen licht in plaats van niet. De scan blijft minder scherp op de kam en in de plooi (tot ± 1 mm). De pagina laat de breedte zien en zegt boven 2 mm: *plak het venster van de laser af tot een staande spleet van 1 mm*.
- **Kam en plooi bij een smalle lijn.** Door de breedte van de lijn kwam een smalle kam iets te laag uit en de plooi te ondiep. Bij een duidelijke lijn telt nu alleen de heldere kern.
- **Nog niet getoetst met een echte telefoon en laser.** Glimmend gips, strooilicht, een bewegende standaard en een scheef geplakt blad zitten niet in de nabootsing. Daarom: alleen voor individuele lepels, tot je zelf een bekend model hebt nagemeten. Het programma zegt dat ook.

### Werken aan het programma

- **Unit tests** lopen nu naast elkaar (`npm test`), met een korte ronde van ± 20 s (`npm run snel`).
- **Chrome-gevallen**: de vorige versie hoeft niet meer mee te draaien. De uitkomst wordt vergeleken met `tests/browser/ijkpunt.json`; alle 28 gevallen kosten ± 5,5 minuut in plaats van 2 × 7,5, de korte ronde van 6 gevallen ± 1 minuut.
- **Nieuwe controle in Chrome: hoe ver steekt het werkstuk in de kaak?** (`tests/browser/weefsel.mjs`). Nieuw zijn ook `bediening.mjs` (vier keer van scan tot klaar werkstuk op telefoon en pc, met de hoogte van elke knop) en `scanner.mjs` (scannen met een nagebootste camera tot en met de lepel).
- **Voorbeeld vóór het samenvoegen.** `node scripts/voorbeeld.mjs` zet alleen de bestanden van het programma in een map, om een versie als besloten voorbeeldpagina te proberen voordat hij op `main` staat. Bewaren loopt op alle pagina's via `js/bewaren.js`; dat werkt ook in zo'n voorbeeldpagina (de camera niet: daar kies je *Film gebruiken*).
- **Eén opdracht vóór oplevering**: `npm run controle`. **Eén opdracht voor een nieuw nummer**: `npm run versie -- 93`.
- `AGENTS.md` (met `CLAUDE.md`): dezelfde korte startinstructie voor Claude en ChatGPT/Codex. `docs/KAART.md`: waar wat staat, vanzelf bijgewerkt. De geschiedenis staat in dit bestand in plaats van in de README.
- In `tests/run.mjs` stond een bestandsnaam met een achternaam en ordernummer uit een lab-export; die is vervangen door een verzonnen naam.

### Gemeten

| | v91 | v92 |
|---|---|---|
| Werkstuk in de kaak, beetplaat met beetwal en handvat (*D_beet_boven_wal_handvat*) | 3,4 mm | 0 |
| Idem, lepel op de demo-onderkaak (*D_lepel_demo_onder*) | 2,4 mm | 0 |
| Idem, beetplaat met wal over een steg (*C_beet_wal_regels*) | 0,7 mm | 0 |
| Idem, alle 28 gevallen | – | 26 × 0; 2 × 0,14 mm (afronding van de rand) |
| Rand op 4 mm of meer naast een bandje, grootste afstand tot de plooi (demo-bovenkaak / -onderkaak, basis) | 1,4 / 1,2 mm | 0,7 / 0,4 mm |
| Alle 28 gevallen | gesloten, 1 deel, 0 snijdende paren | idem; volume + 0,5 tot + 3,5% (langere flens) |

- **Nog niet goed:** bij 5 prothesegevallen meldt het programma nog *element 13/23 staat 1,1–1,4 mm buiten de basisrand* (was 1,2–1,8): op de demokaak zit het wangbandje precies bij de hoektand.

## Nieuw in 91: lipbandjes blijven in de scan, de rand spaart ze uit — en geen snijdende driehoeken meer te herstellen

- **Wat er mis was.** *Scan voorbereiden* (ook ⚡) snijdt de scan bij langs de voorgestelde omtrek + marge. Die omtrek had bij elk frenulum (lipbandje) al de V-uitsparing voor het werkstuk. Na het bijsnijden was dat een inham in de scanrand, en *Rand strak* maakte die inham dicht met een ontworpen vulling, recht over het frenulum heen (tot 4 mm onder het echte frenulum). Daarna zag de analyse het frenulum niet meer (of veel lager), kreeg de rand geen uitsparing en lag het werkstuk over het lipbandje: op de testkaken tot 3,0 mm in het echte frenulum (gemeten tegen de scan vóór het voorbereiden). De vulling sneed bovendien zichzelf (1–4 paren in de scan), en na het samenvoegen moest de monoblock 26–67 snijdende driehoekparen herstellen (lap tot 0,92 mm van het ontwerp).
- **Nu** heeft de bijsnijlijn geen uitsparing bij de frenula (`proposeOutline(…, { notchFrena: false })` in `prepareScan`), zoals het commentaar daar al zei (*vloeiende bijsnijlijn, geen inkepingen bij de lipbandjes*). De frenula blijven in de scan, de analyse vindt ze, en de omtrek van het werkstuk krijgt zijn uitsparing. *Rand strak* maakt op de demokaken nu 1–2 inhammen dicht in plaats van 4–5: alleen die achter het tuber, waar de scan ophoudt.
- **Geen frenulum bij het tuber of de pad** (`summarizeArch`, |t| > 0,7): daar wordt de plooi vanzelf ondieper, of ligt een aangevuld stuk scan; dat telde soms als frenulum en gaf een inkeping in de rand juist waar die moet afsluiten (v90: *D_prothese_boven* en *C_prothese* bij t = −0,90, *F_prothese_glad* bij +0,90).
- **Afgeronde rand zonder lusje** (`unfoldRings` in `js/shell.js`): waar de randnormaal of de buitenhoogte over een paar tiende mm veel verandert (een hoek in de lepelrand langs de scanrand, naast de steg), liep de bovenste randring even achteruit (zwaluwstaart) en sneden de rand en de aansluiting op de buitenkant zichzelf. Daar worden hoogte, normaal en richting langs de rand gladgemaakt (eerst over ± 2,4 mm), zo nodig ruimer (tot 5 rondes), tot elke ring overal vooruit loopt; lukt dat niet, dan blijft de rand zoals hij was.
- Geen nieuwe teksten in het programma (de vertalingen blijven gelijk).

Getoetst (alle 28 Chrome-gevallen; *in het weefsel* = hoe ver het werkstuk onder de oorspronkelijke scan komt, niet binnen 1,5 mm van de rand van die scan):

| Geval | v90 | v91 |
|---|---|---|
| Lange testkaak (*T_bk_lang*) | 67 snijdende paren hersteld (lap tot 0,92 mm); 1 van de 3 frenula gevonden; tot 3,0 mm in het labiale en 2,5 mm in het buccale frenulum | niets te herstellen; 3 frenula; tot 0,01 mm in het weefsel |
| Kaak met tuber, plooiregel en beetwal (*T_bk_regel_tuber*, *T_bk_wal_tuber*) | 26 paren hersteld (lap tot 0,35 mm); 1 frenulum; tot 2,9 mm in het weefsel | niets te herstellen; 3 frenula; tot 0,02 mm |
| Lepel langs de scanrand naast de steg (*B_lepel_scanrand*) | 32 paren hersteld (lap tot 0,53 mm): lusje in de bovenste randring | niets te herstellen |
| Weefselzijde met vinnen (*F_prothese_vinnen*) | 1 paar hersteld (0,06 mm) | niets te herstellen |
| Demo-bovenkaak (*D_prothese_boven*, *F_prothese_glad*) | 4 frenula, waarvan één bij het tuber (vals); tot 0,01–0,02 mm in het weefsel | 3 frenula; tot 0,01 mm |
| Demo-onderkaak (*D_lepel_demo_onder*, *W_ok_wallen*) | 4 frenula, maar 2,4–3,1 mm hoog (deels weggesneden) | 4 frenula, 3,7–5,9 mm hoog (zoals *A_prothese* al in v90) |
| Alle 28 gevallen | 5 werkstukken met herstelde paren | geen enkel werkstuk hoeft nog iets te herstellen; alle gesloten, 1 deel, 0 paren; 8 precies gelijk, de rest met een iets andere rand (pasvlak binnen 0,05 mm: −0,2 tot +0,9 procentpunt) |

Unit tests: 138/138 (nieuw: het voorbereiden van de demo-bovenkaak, normaal en lang, sluit zonder uitsparing hooguit 2 inhammen (met uitsparing 4–5) en de analyse vindt daarna alle 3 frenula; een randring die op één punt achteruit loopt wordt daar gladgemaakt en de rest blijft precies gelijk).

- **Nog niet goed:** de uitsparing van een frenulum wordt breed: het gladstrijken van de omtrek (in `proposeOutline` en bij *Automatische omtrek*) maakt van de V een boog van ± 6–8 mm. Op de demokaken staan de buccale frenula bij de hoektand, dus lopen de labiale en buccale uitsparing in elkaar over en eindigt de flens in het front ± 3 mm boven de plooi. Daardoor meldt de prothese nu in 5 gevallen *element 13/23 staat 1,2–1,8 mm buiten de basisrand* (*D_prothese_boven*, *F_prothese_glad*, *F_prothese_vinnen*, *T_bk_regel_tuber*, *T_bk_lang*); in v90 alleen bij *C_prothese* en *C_prothese_zonder*. Volgende stap: een smalle V die het gladstrijken overleeft, zodat de flens naast het frenulum tot in de plooi blijft.
- Achter het tuber, waar de demoscan ophoudt, maakt *Rand strak* de inham nog steeds dicht met een vlakke vulling, en de plaatrand ligt daar op dat ontworpen (paarse) stuk.
- **Nog niet getoetst op echte scans** (die staan niet in de repo).

## Nieuw in 90: ook op een beetwal of met een kopieprothese geen 7 op het tuber of de pad

- **Wat er mis was.** Sinds v86 laat de plooiregel een 7 weg die geen ruimte heeft boven het tuber (BK) of de pad (OK). Met een beetwal of een kopieprothese gebeurde dat niet: die bepalen de hoogte zelf, dus *Controle* meldde het alleen. Op de echte bovenkaak stond de 27 daardoor op het tuber, met de kroon 2,8 mm in het slijmvlies (zie *Nog niet goed* bij 86).
- **Nu** geldt dezelfde regel als bij de plooiregel (`roomPlan`: een 7 die ≥ 1 mm te laag staat én ≥ 1 mm meer dan de 6 ernaast, dus op een eigen bult):
  - **Op een beetwal** (`roomForTeeth` met `omitOnly`): de wal bepaalt de hoogte, dus er gaat niets omhoog; alleen de 7 valt weg en de rest wordt opnieuw op de wal opgesteld.
  - **Met een kopieprothese** (`buriedSevens` in `copySetupFromSource`): na het overnemen. De 7 valt weg en de rest wordt opnieuw overgenomen met dezelfde tandmaat (`buildTeeth({ exclude, keepScale })`; zonder vaste maat werden de kronen 105 % in plaats van 103 % en paste de rest minder goed op de oude kronen).
  - Niet als de elementen in de opdrachtbon gekozen zijn, en niet bij handmatig opstellen of een ideale opstelling uit een bibliotheek.
- Het verslag van de opstelling, het verslag van het overnemen en *Controle* zeggen het: *17, 27 weggelaten: geen ruimte boven het tuber* (bestaande vertalingen, ook in het Engels en Duits).
- **Testkaak** (`js/demo.js`): `anatomicJaw` kreeg `xEnd` (een langere kam; op de demokaken passen geen 7-en) en `tuber` (een bult op het einde van de kam, onder het distale deel van de 7: midden 1 mm vóór het kameinde, σ 3,5 mm langs en 4,5 mm dwars op de kam). Zonder die twee blijft de demokaak precies gelijk. Nieuwe testscans in `make-cases.mjs`: *t_bk_tuber* (kam tot 29 mm opzij, tuber 3,5 mm), *t_wal_tuber* (één bovenwal, vlak als bij W) en *t_bk_lang* (dezelfde kaak zonder tuber). Drie nieuwe Chrome-gevallen.

Getoetst:

| Geval | v89 | v90 |
|---|---|---|
| Beetwal op de kaak met tuber (*T_bk_wal_tuber*) | 14 elementen; kroon in het slijmvlies bij 27 (3,6 mm) en 17 (2,3 mm) | 12 elementen, 17 en 27 weggelaten; geen kroon in het slijmvlies; monoblock gesloten, 1 deel, 0 snijdende paren |
| Kopieprothese op de kaak met tuber (extra geval, niet in de repo: de oude prothese is de monoblock van *T_bk_lang*) | 14 elementen; kroon in het slijmvlies bij 27 (2,7 mm) | 12 elementen, 17 en 27 weggelaten (bij het overnemen 2,7 en 3,1 mm te laag); tandmaat 103 % zoals eerst; de rest gemiddeld 0,10 mm van de oude kronen (v89: 0,09); monoblock gesloten, 0 paren |
| Plooiregel op de kaak met tuber (*T_bk_regel_tuber*) | 17 en 27 weggelaten (v86) | precies gelijk |
| Zelfde kaak zonder tuber (*T_bk_lang*) | 14 elementen, occlusievlak achter 0,4 mm hoger | precies gelijk |
| De 25 vaste gevallen | — | precies gelijk aan v89 (facetten, volume, meldingen) |

- **Nog niet goed:** op de kaak met tuber moet de monoblock op de beetwal 26 snijdende driehoekparen herstellen (lap tot 0,35 mm van het ontwerp), in v89 en in v90 hetzelfde. Hij is daarna gesloten met 0 paren, maar het is een plek om naar te kijken.
- **Nog niet getoetst op de echte bovenkaak** met beetwal en kopieprothese: die scans staan niet in de repo.

## Nieuw in 89: dunne vinnen uit een weefselzijde (flapjes van het product)

- **Wat er mis was.** Haal je de weefselzijde uit een gescande beetplaat of prothese (*Scan & mesh*), dan komt een dun flapje van dat product (pers- of slijprest, een uitlopende flensrand) met beide kanten mee: twee lagen rug aan rug, 0,2–0,4 mm uit elkaar, die van de weefselzijde naar het weefsel steken. Bij de echte beetplaat (*V_binnenkant_wal*) gaf dat 456 snijdende driehoekparen in de monoblock, labiaal van de voorkam. Een werkstuk erop krijgt zo'n vin als dun mesje hars in het pasvlak (tot 1,5 mm het slijmvlies in), en is het flapje tegen het oppervlak gedrukt (de scan snijdt zichzelf), dan snijdende driehoeken.
- **Nu** (`js/fins.js`, nieuw): bij een weefselzijde (naam met *weefselzijde*) zoekt *Scan voorbereiden* (ook ⚡) de vinnen. De normalen van de scan wijzen het product in, dus vanaf een laag van een vin raakt een straal langs de normaal binnen 0,45 mm de andere laag, met een tegengestelde normaal; ook als er een laag van het oppervlak tussen ligt (aangedrukt flapje). Een glad oppervlak, een diepe plooi of het kanaal voor een steg (v88, wanden ≥ 2,4 mm uit elkaar) doet dat niet; stukjes van minder dan 6 facetten zijn ruis.
- **Weghalen**: de vin plus één ring facetten (punt en voet), oortjes en vlinders aan de nieuwe rand, en een steil randje dat nog aan het oppervlak hangt (de voet van een aangedrukt flapje: meer dan 60° van het oppervlak eromheen en binnen 0,45 mm van een gevonden laag, zodat een steil frenulum ernaast blijft staan). Losgeraakte stukjes weg.
- **Dichtritsen**: het gat waar de vin stond gaat dicht met de kleinste oppervlakte, zonder platte driehoeken (punten op een rechte zijkant gaven anders driehoeken zonder oppervlak), en de vulling volgt de kromming: ribben langer dan de scanribben eromheen worden gehalveerd en de nieuwe punten komen op een kwadratisch vlak door de scan tot 2 mm eromheen (alleen als er aan minstens drie kanten scan ligt en het vlak past, rms ≤ 0,05 mm; anders blijft de rits vlak). Een vlakke rits over de plooi lag tot 0,2 mm naast het oppervlak. De vulling is paars: ontworpen, niet gescand.
- **Aan de scanrand**: een vin dwars op de rand laat een smalle inham achter; die gaat dicht met de opening als nieuwe rand (langs de nieuwe rand ≥ 2× zo lang als de opening, opening ≤ 5 mm). Een brede, zoals een omgeslagen flensrand langs de rand, blijft rand.
- In de worker (`removeFinsAsync`): 25.000 facetten 0,2 s. Pas na bijsnijden, aanvullen en de referentiepunten, zoals in de eerste poging: eerder weghalen verschoof bij de kopieprothese de referentiepunten 5 mm. Een gewone kaakscan niet: daar zijn twee lagen dicht tegenover elkaar echt (tanden met een contactpunt).
- Het verslag van *Scan voorbereiden* zegt wat er gebeurde, bijvoorbeeld *Dunne vinnen: 5 vinnen van het product weggehaald (2.089 facetten) · 5 gaten dichtgeritst (paars = ontworpen, niet gescand)*.

Getoetst op een nieuwe testscan (`node tests/browser/make-cases.mjs`: *bk_vinnen_weefselzijde*), de demo-bovenkaak als weefselzijde met twee rechte vinnen (0,2 en 0,3 mm), twee omgeslagen flapjes langs het oppervlak (0,4 mm met 0,08 mm spleet, en 0,3 mm aangedrukt: de scan snijdt zichzelf, 44 paren) en een vin dwars over de plooi tot de scanrand. De vinnen worden gemaakt met `tests/blade.mjs`.

| Testscan met vinnen | v88 | v89 |
|---|---|---|
| Monoblock (*F_prothese_vinnen*) | 892 snijdende paren, 2 niet-manifold randen; het anatomische tandvlees sloot niet (terug op de band); waar de vinnen zaten tot 2,95 mm in het weefsel | gesloten, 0 paren (1 paar hersteld, lap 0,06 mm), anatomisch tandvlees; tot 0,05 mm in het weefsel |
| Beetplaat (*F_beet_vinnen*) | 55 snijdende paren hersteld (lap tot 0,37 mm); tot 0,79 mm in het weefsel | gesloten, niets te herstellen; tot 0,17 mm (op het smalle frenulum, zie onder) |
| Zelfde kaak zonder vinnen (*F_prothese_glad*) | 173.202 facetten, 11.481,0 mm³ | precies gelijk |

*In het weefsel*: hoe diep het werkstuk onder het echte oppervlak (de kaak zonder vinnen) komt, op de plekken van de vinnen. De andere 22 vaste gevallen zijn precies gelijk aan v88 (facetten, volume, meldingen): de stap draait alleen bij een weefselzijde.

- **Vulling t.o.v. het echte oppervlak** (unit test, zelfde kaak zonder frenula): labiaal in het front tot 0,021 mm, buccaal 0,012, flapje in de plooi 0,045, vin dwars tot de rand 0,030. Onder het aangedrukte flapje (gat van 2,5 × 6 mm) gemiddeld 0,020, hooguit 0,17 mm. Over een smal frenulum (σ 0,7 mm) kan de vulling het frenulum niet terugmaken: tot 0,24 mm. Wat onder een vin zat, is nooit gescand; daarom is het paars.
- **Niet geraakt**: de demo-boven- en onderkaak, alle testscans met een steg en het kanaal voor een steg: 0 vinnen gevonden, de scan blijft precies dezelfde. Een vin van 0,6 mm (geen flapje meer) blijft ook staan.
- **Nog niet getoetst op de echte gevallen** *V_binnenkant_wal* en *K_kopieprothese*: die staan niet in de repo. Bij de symmetrische testkaak schoof het midden 1 mm door de vinnen (gelijkspel op het raster van 0,5 mm; de referentiepunten worden vóór het weghalen bepaald). Een beetwal volgens de regels kwam daardoor voor op 12,0 in plaats van 13,1 mm, omdat de plooi in het front net niet als gescand telde. Met het midden van de gladde kaak is het weer 13,1. Ook de opstelling op de monoblock verschilt daardoor iets van die op de gladde kaak (elementen 4.030 tegen 4.172 mm³).

## Nieuw in 88: weefselzijde met een kanaal voor een steg — analyse eronder, werkstuk eroverheen

- **Wat er mis was.** De weefselzijde van een beetplaat of prothese die over een steg gemaakt is, heeft het kanaal voor de steg erin: een smalle band met loodrechte wanden, 5–7 mm boven de kam. De analyse zag het plafond van dat kanaal als kamtop: het middelste referentiepunt kwam 5 mm te hoog en het hele frame kantelde 11°. Het vlak uit de wal werd daardoor voor 6,8 / achter 9,5 mm (voor lager dan achter), en de opstelling zette 14 elementen op 104 % met kronen tot 4,3 mm 'in het slijmvlies'. (In v86 schreef ik dat aan de onderkant van de wal toe; het was het kanaal.)
- **Nu** (`js/channel.js`, nieuw): bij een weefselzijde een kopie voor de analyse waarin het kanaal plat ligt. Hoogteveld langs de occlusale as, morfologische opening (schijf van 3,5 mm) haalt smalle verhogingen weg, maar alleen als het een tafelberg is: mediaan ≥ 3 mm boven het tandvlees ernaast, binnen 1 mm erbuiten ≥ 2,5 mm lager, en vrijwel rondom een wand. Het kanaal voor de steg: 7 mm, 5,9 mm, 84 % wand. De smalle, hoge voorkam van de echte bovenkaak (kopieprothese, beetwal): 2 mm, 0,6–0,9 mm, haast geen wand, en blijft dus staan (de eerste versie haalde die ook weg en brak de kopieprothese). Zelfde facetten in dezelfde volgorde, dus zones en kleuren blijven kloppen. Langs het midden van het kanaal een flauwe rug (0,6 × de afstand tot de rand): op een vlak plateau knikte de kamlijn en brak de walanalyse af (*te kort*).
- Referentiepunten, kamlijn en weefselzones komen uit de kopie; het werkstuk wordt op de echte weefselzijde gebouwd, kanaal en al.
- **Kronen boven het kanaal**: niet meer *kroon in het slijmvlies*, maar *boven het kanaal voor de steg: de basis om de steg komt tot … mm boven de hals* (monoblock: één geheel met de kroon, ter info; met sockets een waarschuwing, want de sockets moeten over de steg).
- Alleen bij een weefselzijde (naam met *weefselzijde*): een gewone kaakscan heeft geen kanaal, en een partiële heeft smalle, steile tanden.

| *C_binnenkant_wal* | Eerst | Nu | Zelfde kaak, steg als onderdeel (*C_wal_regels*) |
|---|---|---|---|
| Frame | 11,3° gekanteld | 1,5° | — |
| Vlak uit de wal | voor 6,8 / achter 9,5 mm | 13,6 / 9,0 mm | 12,9 / 9,0 mm |
| Opstelling | 14 elementen, 104 % | 12 elementen, 90 % (zonder 7-en: te weinig kamlengte) | 12 elementen, 88 % |
| Kronen | 8 'in het slijmvlies', tot 4,3 mm | 6 boven het kanaal, tot 2,3 mm (basis om de steg) | — |
| Monoblock | gesloten, 0 snijdende paren | gesloten, 0 snijdende paren | gesloten |

De andere 33 vaste gevallen zijn identiek (bij de kopieprothese en de echte beetplaat wordt geen kanaal gevonden). Geprobeerd en weggelaten: punten óp de scan niet als wal meetellen. De weefselzijde bevat ook een stukje van de wal zelf, en dan kreeg de wal gaten.

## Nieuw in 87: projectcode in het werkstuk gegraveerd, front met overbeet én overjet

- **Projectcode graveren** (`js/label.js`, nieuw). Elke prothese, lepel en beetplaat krijgt de projectcode uit de opdrachtbon in de polijstzijde, zoals de forensische literatuur het aanraadt: in de bovenkaak posterolateraal in het verhemelte, in de onderkaak linguaal bij de molaren. Nooit in de middellijn (daar breekt een bovenprothese het eerst), niet tegen de elementen (≥ 1,2 mm), alleen waar onder de groef nog minstens 1,5 mm materiaal blijft, en op een gelijkmatig vlak (niet over een festoen of papil). Tekst: de projectcode in hoofdletters, de eerste woorden tot 14 tekens (`1234 jansen beetplaat bk` → `1234 JANSEN`).
- **Letters** zoals van een graveermachine: enkellijnsletters A–Z, 0–9, `- . / : +` (nul met schuine streep: geen verwarring met de O), 3, 2,5 of 2 mm hoog op één of twee regels (de grootste die past), lijndikte 0,35–0,5 mm, 0,35 mm diep. De omtrek van de lijnen komt uit marching squares op de afstand tot de lijnen (raster 0,04 mm), wordt een gesloten stempel (0,4 mm boven het oppervlak, 0,35 mm erin, de bodem volgt het oppervlak) en gaat er in de worker met Manifold af.
- **Plek**: per kant (links eerst) aanzetpunten bij de 5/6, de 6, de 4/5 en de 6/7 (zonder elementen uit het boogframe: ⅕, ⅓ en 1/12 van de boogdiepte), bovenkaak 7,5–12 mm van de middellijn, onderkaak 2–7 mm onder de hals (lepel en beetplaat: 0–6 mm onder de kamtop; een ondiep gescand model gaf soms maar een flens van 6 mm). Het vlak van de tekst is de gemiddelde normaal onder de tekst; van alle plekken die passen wint de gelijkmatigste (hoogteverschil plus grootste kanteling).
- **Instellen**: *Projectcode in het werkstuk graveren* in de opdrachtbon (staat aan; zonder projectcode gebeurt er niets). De melding van het werkstuk en *Controle* zeggen wat er waar gegraveerd is, of waarom niet; *Controle* waarschuwt als de projectcode daarna veranderd is (een verkeerde code op een prothese). Het productierapport noemt de gravure.

Getoetst met projectcode `1234 jansen prothese`:

| Werkstuk | Plek | Hoogte |
|---|---|---|
| Monoblock en sockets onderkaak (A_prothese, A_prothese_sockets, A_prothese_sockets_zonder) | linguaal bij 36 | 3,0 mm |
| Monoblock bovenkaak (C_prothese, D_prothese_boven, C_prothese_zonder) | in het verhemelte bij 16 / 26 | 2,5 mm |
| Echte bovenkaak (V_vb_prothese) | in het verhemelte bij 17 | 2,5 mm |
| Lepels onderkaak (A, B_scanrand, B2, D) | linguaal links / rechts | 2,0–3,0 mm |
| Lepel bovenkaak (C) | in het verhemelte rechts | 2,5 mm |
| Beetplaten (A en B3 onder, D boven met wal en handvat) | linguaal / in het verhemelte | 2,0–3,0 mm |

Alle 15 gesloten, 1 deel, 0 snijdende paren. Buiten de tekst blijft het werkstuk precies gelijk (grootste afwijking 0 mm, ook het pasvlak); er gaat letteroppervlak × 0,35 mm af (A_prothese: 11,4 mm³ bij 34 mm² letters). Kost 1–2 s per werkstuk. In de eerste versie werd het overal 2 mm: het vlak in het midden van de tekst als maat (± 1,2 mm, 37°) was op een gebogen flens te streng; nu de gemiddelde normaal onder de tekst (± 2,5 mm, 44°). Zonder projectcode (alle vaste gevallen) verandert er niets.

- **Front: overbeet én overjet** (`js/arrange.js`: `frontRelation`). Is er te weinig speling, dan gaat de overbeet nu eerst tot de helft omlaag, dan hooguit 1 mm meer overjet, dan de rest van de overbeet en pas dan meer overjet. Na een horizontale stap komt de overbeet terug zover de speling het toelaat (bij een steil palatinaal vlak hielp minder overbeet niets, en bleef de overbeet onnodig 0). Met de wallen blijft de volgorde: eerst de hele overbeet, de stand uit de wal zo lang mogelijk. Onderkaak ontworpen, bovenfront sluit (A_prothese, A_prothese_sockets, A_prothese_sockets_zonder): snijtanden overbeet 0,13–0,17 → 0,5 mm, overjet 2,0 → 2,6 mm, speling 0,30 mm; de overige gevallen en de twee met wallen blijven gelijk. Alleen de elementen van de tegenkaak bewegen: de werkstukken van de ontworpen kaak zijn in alle 34 vaste gevallen identiek.
- **Geprobeerd en niet overgenomen: flappen uit de weefselzijde** (gescande beetplaat als scan, *V_binnenkant_wal*). Omgeslagen flapjes (rug aan rug binnen 0,4 mm) weghalen en het gat met een gladde vulling dichten gaf 456 → 378 snijdende paren in de monoblock, maar bij de kopieprothese (*K_kopieprothese*) verschoof de schatting van het vlak achter van 6,1 naar 9,2 mm boven de kam. Te veel risico voor die winst. Bij het voorbereiden van elke scan maakte het de echte gevallen veel slechter (tot 6.423 paren).

## Nieuw in 86: ruimte boven de kam bij het opstellen (occlusievlak hoger of de 7 van het tuber weg)

- **Opstellen met ruimte voor de basis** (`js/main.js`: `roomForTeeth`; `js/sockets.js`: `roomPlan`). De controle uit v85 liet zien dat de opstelling volgens de plooiregel op de demo-onderkaak de kronen in de kam zette: de hals van de molaren 0,5 mm en die van de hoektanden 1,9 mm ín het slijmvlies (de kam is daar hoog, en zonder gevonden retromolaire pad ligt het vlak achter 4 mm lager dan voor). Op de echte bovenkaak stond de 27 op het tuber. Nu meet het opstellen na de eerste ronde voor elke kroon hoe ver de bodem (*Bodem onder de elementen*, 1,0 mm) boven de tandvleesrand in de kroon zou komen, tegen het draagvlak (de omtrek van de basis, of de omtrek die de anatomie voorstelt; niet de hele scan, want daar horen lip en wang bij). Een 7 die als enige geen ruimte heeft (minstens 1 mm, en 1 mm meer dan de 6 ernaast: tuber of pad) valt weg; voor de rest gaat het occlusievlak recht omhoog, voor en achter apart, zo weinig mogelijk en hooguit 2,5 mm. Daarna een tweede opstelling met dezelfde tandmaat. De melding zegt wat er gebeurde; *Controle* ook.
- Alleen bij de plooiregel: een beetwal, een kopieprothese of een vast occlusievlak bepalen de hoogte zelf; daar meldt *Controle* het alleen (en blijven gekozen elementen staan).
- **Tandboog-STL** bij een monoblock: snijdende driehoeken worden ook daar hersteld (één paar in een contact na het hoger zetten).
- **Terugval van het tandvlees** (band, eenvoudig profiel): het resultaat telt nu ná het herstel van snijdende driehoeken.

Getoetst:

| Geval | Eerst | Nu |
|---|---|---|
| Demo-onderkaak (monoblock) | vlak 10,1 / 6,1 mm boven de kam; hals 33/43 −1,9 mm, premolaren −0,4…−0,7, molaren −0,5 (in de kam); kroon 33/43 tot 2,1 mm boven de hals in het slijmvlies | vlak 2,5 / 1,8 mm hoger (12,6 / 7,9); hals 33/43 +0,3, premolaren +1,3…+1,7, molaren +1,3; geen kroon in het slijmvlies |
| Demo-onderkaak met sockets (A_prothese_sockets) | kroon zichtbaar korter: 33/43 tot 3,0 mm boven de hals, 36/46 2,0, premolaren 1,5–1,8; ingekort tot 5,2 mm | geen kroon korter dan de tandvleesrand; ingekort tot 3,1 mm, bodem ≥ 1,01 mm |
| Echte bovenkaak (plooiregel) | 27 op het tuber, kroon tot 3,3 mm boven de hals in het slijmvlies | 27 weggelaten (13 elementen, tandmaat 99 % zoals eerst); vlak ongewijzigd |
| Demo-bovenkaak | — | niets nodig, ongewijzigd |

Monoblock van de demo-onderkaak 19 % meer volume (meer basis onder de hogere elementen). Alle andere vaste gevallen ongewijzigd.

Nog niet goed:
- *V_vb_terugval* (het gedwongen terugvalpad op de echte bovenkaak): zonder 27 sluit de band niet (7 niet-manifold randen) en houdt het eenvoudige profiel 229 snijdende paren die het herstel niet wegkrijgt. Het anatomische tandvlees sluit daar wel (geval *V_vb_prothese*: 0 en 0).
- *C_binnenkant_wal* (weefselzijde van een gescande beetplaat met wal): de weefselzijde neemt de onderkant van de wal mee waar die labiaal over de plaat uitsteekt (7.390 facetten tot 6 mm boven de kam). Het frame kantelt daardoor 11°, het vlak uit de wal wordt 6,8 / 9,5 mm in plaats van ± 11, en de front komt tot 4,3 mm boven de hals in die 'scan'. Met de wal apart gescand (*C_wal_regels*) klopt het wel. Volgende stap.
- Met een beetwal of kopieprothese staat de 27 op de echte bovenkaak nog op het tuber (kroon 2,8 mm in het slijmvlies; *Controle* meldt het).

## Nieuw in 85: losse elementen in sockets basaal aangepast aan de kam (pasvlak zonder gaten), ruimte boven de kam

- **Sockets gingen door de basis heen** (`js/sockets.js`). De sockets werden uitgesneden met de hele elementen, wortelstift en al. Die stiften staken 1–3 mm in de kaak (de wortellengte wordt bij het opstellen geschat en de elementen schuiven daarna nog), dus elke socket ging dwars door de basis: onder elk element een gat in het pasvlak, en de losse elementen staken door het pasvlak in het slijmvlies. Een monoblock had dat niet (daar snijdt het weefselblok alles onder het pasvlak weg), dus het viel alleen op aan het pasvlakgetal van de basis.
- Nu wordt elk element **basaal aangepast aan de kam**, zoals *Under teeth min. thickness* bij exocad: wat dichter dan socketspeling + bodem bij het pasvlak komt, gaat eraf, langs een vlak dat de kam op die afstand volgt (hoogteveld van de scan onder het element, uitgezet met een bol; op een steile helling, zoals het tuber, nog eens met een grotere straal tot de bodem klopt). Onder elke socket blijft zo overal minstens de ingestelde bodem (nieuw veld *Bodem onder de elementen*, standaard 1,0 mm), het element staat met zijn onderkant op de bodem van de socket, en het pasvlak is dicht. De Elementen-STL bij sockets zijn de aangepaste elementen. Alleen tegen het pasvlak: buiten de omtrek staan in de scan ook lip en wang, en die kwamen bij een hoektand tot 2 mm boven de kam.
- **Ruimte boven de kam** (resultaat en *Controle*). Steekt een kroon boven de tandvleesrand in het slijmvlies (monoblock: daar snijdt het weefselblok hem af), of wordt hij bij sockets boven de tandvleesrand korter, dan staat er welk element en tot hoe ver boven de hals. Daaronder is basaal inkorten gewoon, zoals in het lab. Dat laat zien wat eerst onzichtbaar bleef: op de echte bovenkaak staat de 27 op het tuber (kroon tot 3,3 mm boven de hals in het slijmvlies; met wal of kopieprothese 2,8 mm), en op de demo-onderkaak staan de hoektanden te laag (33/43: 2,1 mm in het slijmvlies; met sockets tot 3,0 mm korter, de zijdelingse elementen 1,5–2,0 mm).

Getoetst (pasvlak van de basis binnen 0,05 mm van de scan, 99e percentiel; bodem = dunste basis tussen socket en pasvlak):

| Geval | Eerst | Nu | Bodem | Ingekort tot |
|---|---|---|---|---|
| Demo onderkaak | 82,3 %, 2,2 mm | 100 %, 0,000 mm | 1,01 mm | 5,3 mm |
| Demo bovenkaak | 96,8 %, 1,0 mm | 100 %, 0,000 mm | 1,02 mm | 2,2 mm |
| A_prothese_sockets (steg) | 86,9 %, 2,1 mm | 99,9 %, 0,000 mm | 1,01 mm | 5,2 mm |
| A_prothese_sockets_zonder | 81,7 %, 2,2 mm | 100 %, 0,000 mm | 1,01 mm | 5,2 mm |
| V_vb_sockets (echte bovenkaak) | 93,7 %, 1,5 mm | 99,9 %, 0,000 mm | 1,00 mm | 4,8 mm |

Basis 5–9 % meer volume, elementen 8–21 % minder; alles gesloten, 1 deel (elementen 12 of 14 losse delen), 0 overlap. Alle andere producten van de vaste gevallen zijn ongewijzigd (zelfde facetten en volume). *V_binnenkant_wal* gaf nu twee keer een monoblock met 0 niet-manifold randen en 456 snijdende paren (het anatomische tandvlees sluit nu); dat geval wisselt tussen runs (v84: 674–893 paren, 1–3 randen) en blijft op de lijst.

## Nieuw in 84: front zonder contact in centrische occlusie, compensatiecurve volgens het boekje, anatomische kronen niet meer gespiegeld

- **Front zonder contact** (`js/arrange.js`: `frontRelation`; `js/setup-tools.js`: `occludeJaws`). Bij een volledige prothese hoort de front in centrische occlusie niet te raken: een onderfront die tegen de bovenfront drukt, duwt de bovenprothese los, en een steile incisale geleiding haalt de zijdelingse elementen bij het vooruitschuiven uit contact. Tot nu toe sloot elk element van de front op de andere kaak, zoals de zijdelingse elementen: overbeet 2,2–2,5 mm, de onderhoektand 1 mm eerder op de hoektand van boven, en dus contact. Nu sluiten alleen de zijdelingse elementen (twee keer, met de contacten opnieuw gelegd), en krijgt de front van de kaak die sluit een vaste overbeet en overjet: eerst de overjet (labiaal vlak tot labiaal vlak bij de snijranden, alleen bij de snijtanden: de hoektand houdt zijn plek op de boog), dan de overbeet (snijrand tot snijrand), met minstens 0,3 mm speling tot de andere kaak. Is er te weinig speling, dan eerst minder overbeet (een vlakkere incisale geleiding is bij een volledige prothese beter) en pas daarna meer overjet (die bepaalt de lipsteun).
- **Instellen** in *Occlusie en contact*: overbeet, overjet en de speling in centrische occlusie. Het opstelconcept zet overbeet en overjet (Gysi, Gerber, gelingualiseerd en individueel 1,0 / 2,0 mm; monoplane 0 / 2,0 mm). Met beide wallen komt de horizontale stand uit de wallen (de lipsteun is in de mond bepaald): alleen de overbeet wordt gezet. *Controle* meldt overbeet, overjet en kleinste afstand van de front (of welk element raakt), en vraagt bij een overjet van meer dan 4 mm tussen de wallen of de labiale vorm van de onderwal klopt.
- **Compensatiecurve** (`js/setup.js`). Eerst liep de curve kwadratisch vanaf de hoektand (Gysi, bovenkaak 4 −0,4 / 5 −0,7 / 6 −1,0 / 7 −2 mm): de premolaren en de 6 raakten het occlusievlak niet, en de onderkaak sloot tot 1,7 mm voorbij het vlak. Nu zoals in het boekje (Gysi; Heartwell): de premolaren en de mesiale knobbels van de eerste molaar op het vlak, de molaren 3° per mm Spee gekanteld (Gysi 6°; distale knobbels van de 6 ongeveer 0,5 mm van het vlak), de 7 bovendien Spee/2 (Gysi 1 mm) van het vlak.
- **Anatomische kronen** (`js/crowns.js`, zonder bibliotheek). Ze stonden in spiegelbeeld: de mesiale kant lag distaal (de mesiopalatinale knobbel van de 6 distaal, de scherpe snijhoek van de 1 distaal, de punt van de 3 distaal van het midden). Nu ligt de mesiale kant mesiaal. Het voorbeeldgebit (`js/demo-dentate.js`) had dezelfde fout andersom en is mee rechtgezet.
- **Contacten**. Het masker over de uitsparing van de steg hangt nu van de stand van het element af (per verschuiving opnieuw): één masker vooraf liet een contact meetellen dat na het verschuiven in de uitsparing lag, en het uitsnijden nam het dan weg (tandboog als los deel in 3 delen, 0,1 mm spleet bij 33/34 en 43/44). Losse elementen in sockets mogen elkaar nergens raken, ook niet met hals en wortelstift (in het smalle onderfront kwamen de halzen 0,1 mm in elkaar; na het inkorten gaf dat 73 snijdende paren). En als de afstand verspringt (een knobbeltje dat vrijkomt), blijft de beste stand aan de goede kant staan in plaats van de laatste.

Getoetst (mm, per snijtand / hoektand; speling = kleinste afstand tot de andere kaak):

| Geval | Overbeet | Overjet | Speling |
|---|---|---|---|
| Bovenkaak ontworpen, onderfront sluit (A_prothese_sockets, C_prothese, demo) | 0,9–1,0 / 1,0 | 2,0 / 3,5–4,0 | 0,30 / 0,8–0,9 |
| Onderkaak ontworpen, bovenfront sluit (A_prothese, C_prothese_zonder) | 0,1–0,2 / 1,0 | 2,0 / 4,3 | 0,30 / 1,4 |
| Twee wallen, boven of onder ontworpen | 1,0 / 0,3–0,55 | 2,4–3,1 (uit de wallen) / 1,4–1,5 | ≥ 0,30 |

Met de onderkaak als werkkaak heeft de bovenfront bij 1 mm overbeet geen 0,3 mm speling (de snijrand van een bovensnijtand is dikker dan die van een ondersnijtand); de overbeet wordt dan 0,1–0,2 mm. Met de wallen blijven beide ontwerpen gelijk (gemiddeld / grootst): bovenkaak zijwaarts 0,12 / 0,20 mm (de linkerhelft schuift 0,1–0,2 mm langs de boog: contacten die elk 0,03 mm anders sluiten), hoogte 0,03 / 0,07 mm, 0,8°; onderkaak 0,07 / 0,13 mm, 0,07 mm, 1,0°.

Alle vaste gevallen (23 + 11, plus de twee met wallen): monoblock en elementen gesloten, 1 deel (sockets: 12 of 14 losse elementen), 0 overlap. Het volume van de elementen verandert 6 % minder tot 5 % meer (kronen goed om, molaren gekanteld). Nog steeds niet goed: de gescande beetplaat met wal als scan (*V_binnenkant_wal*): monoblock 1 niet-manifold rand en 893 snijdende paren (was 3 en 648).

## Nieuw in 83: boven- en onderwal samen (in occlusie gescand), tegenkaak op de tegenwal

Werkwijze: de tandarts past beide wallen in de mond aan en registreert de beet. Scan de wallen samen op de modellen in occlusie (of elk apart, in dezelfde stand als de kaakscans) en laad dat bij *Voorbeeld: oude prothese of beetwal*; meerdere STL-bestanden tegelijk kan ook. Het programma deelt het voorbeeld zelf in: de wal van de werkkaak en die van de tegenkaak. ⚡ stelt de tanden op de werkwal op; met *Ook de tegenkaak opstellen* komen de elementen van de tegenkaak op de tegenwal. Of je nu de bovenkaak of de onderkaak ontwerpt: de opstelling is dezelfde.

- **Wallen scheiden** (`js/biterim.js`: `splitJaws`). Per samenhangend deel: wat vlak boven de kam van de werkkaak begint (binnen 6 mm), hoort bij de werkkaak, de rest bij de tegenkaak. Zitten de wallen aan elkaar vast (één deel: de bovenkant ligt dan voor en achter meer dan 17 mm boven de kam, bij de testwallen 22 mm), dan zegt de melding dat: laad ze als aparte delen.
- **Tegenwal lezen** (`analyseOppRim`). In het gespiegelde frame (zelfde X en Y, N omgekeerd), met het occlusievlak van de werkwal als maat: de tegenwal moet dat vlak raken (spleet of overlap tot 3 mm). De tegenkaak zelf (een tandeloze kam) of een wal die er ver vanaf ligt, wordt niet gebruikt.
- **Walanalyse los van de referentieboog** (`analyseRim`, tweede ronde). De stations lagen langs de kam: bij de tegenwal is dat de kam van de andere kaak, en dan stonden ze schuin op de wal. Nu eerst langs de kam en dan nog eens langs het walmidden zelf (glad, rechtdoor verlengd langs een rechte lijn door de laatste 8 mm), en stations aan de uiteinden zonder volledige doorsnede (smaller dan 85 % van de wal ervoor) vallen weg. Dezelfde wal geeft zo hetzelfde walmidden, langs welke boog ook gemeten (verschil 0,05 mm; aan de uiteinden eerst tot 4 mm).
- **Boog op de wal** (`rimPlan`). De boog is het walmidden plus een zijdelingse verschuiving: in het front naar de labiale lijn (het labiale vlak op de labiale walrand), zijdelings 0. Alleen die verschuiving wordt glad gemaakt (σ 2,5 mm), niet de boog zelf: een gladgemaakte boog krimpt in elke bocht, en de zijdelingse elementen stonden dan tot 0,3 mm naast het midden van de wal. Nu staan tweede premolaar en molaren op 0,00–0,02 mm van het walmidden. De eerste premolaar staat in de overgang van de hoektand naar het walmidden (zijn buccale vlak in het verlengde van de hoektand), 0,0–0,5 mm buccaal.
- **Tegenkaak op de tegenwal** (`js/setup-tools.js`). Dezelfde regels als op de werkwal: front labiaal op de walrand, zijdelings op het walmidden. Tandmaat en 7-en passen op beide wallen (de kortste wal beslist); één middellijn voor beide kaken, uit de symmetrie-as van de labiale rand van de bovenwal (`rimSymmetryAxis`: los van de kam, 1,5 mm verschoven wal → as 1,54 mm verschoven).
- **Occlusie**: de bovenkaak staat op zijn wal (de bovenkant van de bovenwal is het occlusievlak), de onderkaak sluit daarop, ook als de onderkaak de werkkaak is. Zo is de opstelling gelijk, welke kaak je ook ontwerpt.
- **Stand**: langs de boog schuiven draaide een element van de tegenkaak de verkeerde kant op (het gespiegelde frame is linkshandig: draaien om X × Y in plaats van om N). Na alle verschuivingen wordt elk element rechtgezet, loodrecht op de koorde tussen zijn mesiale en distale kant op de boog (`alignToRow`; een golfje in de wal korter dan het element draait het niet mee).
- **Antagonist zonder gebit**: sluiten op een tandeloze tegenkaak trok de tanden 9–12 mm weg. Ligt de antagonist gemiddeld meer dan 4 mm van de tanden, dan blijven de tanden staan en zegt de melding waarom.

Getoetst met een paar wallen op een boven- en onderkaak (`tests/browser/make-cases.mjs`: `w_bk.stl`, `w_ok.stl`, `w_wallen.stl`), één keer de bovenkaak ontworpen en één keer de onderkaak (gemiddeld / grootst):

| Elementen | Zijwaarts | Hoogte | Draaiing |
|---|---|---|---|
| Bovenkaak (werkkaak vs. tegenkaak) | 0,07 / 0,13 mm | 0,02 / 0,06 mm | 0,8° / 1,0° |
| Onderkaak (tegenkaak vs. werkkaak) | 0,09 / 0,18 mm | 0,06 / 0,13 mm | 0,9° / 1,5° |

Eerst stonden de laatste molaren tot 8° (en na de eerste versie van de tweede ronde tot 17°) anders. Beide monoblocks gesloten, 1 deel, 0 overlap. De wallen van v82 (één wal) blijven even goed: front 0,00–0,02 mm van de labiale walrand, snijranden 0,00–0,01 mm, tweede premolaar en molaren 0,00–0,01 mm van het walmidden.

**Contacten na draaien en sluiten.** Het rechtzetten (draaien om de eigen as) en het sluiten op de andere kaak (per element langs N) openden contacten die al gesloten waren: tot 0,14 mm, en buren in de onderkaak schoven 0,5–1,5 mm anders in hoogte. De monoblock bleef heel (het tandvlees houdt alles bij elkaar), maar de tandboog als los deel (*Elementen*) viel in 2–7 delen. Na het draaien en na het sluiten worden de contacten nu opnieuw gelegd (alleen langs de boog), en het sluiten gebeurt twee keer. Tandboog weer 1 deel, alle contacten 0,04–0,065 mm in elkaar.

**Stand van de bovenkaak, ook zonder wal.** Het frame van de bovenkaak is linkshandig (X × Y = −N). Bij het aansluiten draaide `moveAlong` een element van de bovenkaak om N, dus bij elke verschuiving langs de boog de verkeerde kant op. Dat gold voor elke opstelling van de bovenkaak: gemeten tegen de koorde van de boog over het element stonden de eerste premolaren 33–39° gedraaid, de hoektanden 15° en de laterale snijtanden 6–10° (gemiddeld 11°). Nu draait het om X × Y: premolaren 1–13°, hoektanden 1–4°, gemiddeld 3,5°; de onderkaak (rechtshandig) blijft gelijk. Het volume van de elementen in de vaste gevallen van de bovenkaak verandert daardoor 0,8–1,6 % (maat en overlap bij het aansluiten); gesloten en 1 deel blijven ze allemaal.

Nog niet: de onderfront sluit per element op de bovenfront. Dat geeft een overbeet van 2,2–2,5 mm, en de onderhoektand stopt 1 mm eerder op de hoektand van boven. Voor een volledige prothese is een vaste overbeet en overjet zonder contact in centrische occlusie beter; dat is een volgende stap. De hoogte van de onderkaak verschilt tussen beide ontwerpen tot 0,13 mm (iets andere knobbelhellingen als de elementen 0,1–0,2 mm anders staan). De weefselzijde van een gescande beetplaat met wal als scan (echte bovenkaak) geeft nog steeds snijdende driehoeken in de monoblock (v82: 1 niet-manifold rand en 480 paren; nu 3 en 648, en het tandvlees valt terug op de band).

## Nieuw in 82: opstellen op de beetwal, en een plaatrand op een overhangende wand

Werkwijze: de tandarts past de beetwal in de mond aan. De bovenkant wordt het occlusievlak, de labiale kant de lipsteun. Scan de wal op het model, in dezelfde stand als de kaakscan, en laad hem in stap *Opstelling* bij *Voorbeeld: oude prothese of beetwal*. Of open de gescande wal met zijn basisplaat en haal in stap *Scan & mesh* de weefselzijde eruit: de wal blijft dan als voorbeeld bewaard (laag *Voorbeeld*, in waskleur). ⚡ stelt de tanden daarna op de wal op. Het programma bepaalt zelf wat het voorbeeld is en zegt het in de melding: een beetwal, een oude prothese (dan wordt de opstelling overgenomen zoals in v81), of geen van beide (een beetplaat zonder wal, een kap over een steg). Dat laatste wordt niet gebruikt.

- **Wal lezen** (`js/biterim.js`: `analyseRim`). Per millimeter langs de kamlijn: de bovenkant, de labiale/buccale en de linguale kant en het midden van de wal. Het occlusievlak is een robuust vlak door de vlakke bovenkant, ook als het zijdelings gekanteld is (de melding geeft de kanteling). Wat de wal plaatselijk hoger of lager is dan dat vlak, bijvoorbeeld een front die de tandarts korter maakte, telt ook mee (tot 1,5 mm). Een wal heeft een vlakke, glad verlopende bovenkant over minstens 25 mm aan elke kant van de middellijn; tanden hebben knobbels en tandzwikken.
- **Opstellen op de wal** (`rimPlan`, `rimToothFit`). Front tot en met de hoektand: het labiale vlak op de labiale walrand en de snijrand op de bovenkant. Zijdelings: het tandcentrum op het midden van de wal; de knobbels volgen vanaf het vlak van de wal de compensatiecurve van het opstelconcept (Gysi, bovenkaak: 4 −0,4 / 5 −0,7 / 6 −1,0 / 7 −2 mm). Die curve loopt nu tot de tweede molaar, ook als die er niet staat: zonder 7-en kreeg de 6 anders de hele curve van 2 mm. Daarna de contacten zoals altijd (monoblock 0,05 mm), en de front nog een keer op de wal.
- **Controle** meldt hoe ver de front van de labiale walrand staat, de snijranden van de bovenkant en de zijdelingse elementen van het midden van de wal.

Getoetst op wallen op het model, waarvan de maten bekend zijn (mm; vlak = hoogte boven het boogvlak / zijdelingse helling / helling voor-achter):

| Wal | Vlak gemeten | Vlak gemaakt | Front – walrand | Snijranden – bovenkant | Zijdelings – walmidden | Monoblock |
|---|---|---|---|---|---|---|
| C, bovenkaak, front 6 mm labiaal, 2° gekanteld | 10,97 / −0,035 / 0,098 | 10,97 / −0,035 / 0,098 | 0,00 | 0,00 | 0,02 | gesloten, 1 deel, 0 paren |
| A, onderkaak, 1,6° gekanteld | 9,01 / −0,028 / 0,060 | 9,00 / −0,028 / 0,060 | 0,00 | 0,00 | 0,02 | gesloten, 1 deel, 0 paren |
| Echte bovenkaak, wal volgens de regels | — | — | 0,00 | 0,00 | 0,01 | gesloten, 1 deel, 0 paren |
| Echte bovenkaak, wal = omhulsel van de oude prothese | — | — | 0,00 | 0,01 | 0,04 | gesloten, 1 deel, 0 paren |

**Plaatrand op een overhangende wand** (`js/trim.js`). Op de echte bovenkaak had de beetplaat **611 snijdende driehoekparen**, de beetplaat met wal 1.093. De omtrek ligt daar labiaal op een steile wand, en onder de rand buigt de wand onder een overhang terug naar binnen. Het uitsnijden gebeurt langs de insteekas: die strook onder de overhang lag dan binnen de lijn en kwam via een paar plekken van de wand mee. Het 'gat' tussen strook en plaat werd dichtgemaakt, en dat gaf een flap onder de plaatrand die door de wand stak. Facetten vlak bij de lijn die lager liggen dan de omtrek daar én onder ander uitgesneden oppervlak vallen, horen nu niet meer bij het plaatoppervlak; wat alleen via die facetten vastzat, valt ook weg. Dat gebeurt alleen als de uitsnede zo'n gat heeft, dus een schone uitsnede blijft precies gelijk. Een echte ondersnijding ligt boven de rand (de rand ligt in de omslagplooi) en blijft. Beetplaat 611 → 0 paren, beetplaat met wal 1.093 → 3, lepel 150 → 64 (daarna hersteld, zie hieronder). De 20 vaste gevallen veranderen niet.

**Snijdende driehoeken herstellen** (`js/meshcheck.js`: `repairSelfIntersections`, in de worker). Na het samenvoegen bleven soms een paar snijdende driehoeken over. Die gaan er nu met een ring buren uit, en het gat wordt met de kleinste-oppervlak-triangulatie dichtgemaakt. Dat wordt alleen aanvaard als het werkstuk daarna gesloten en manifold is en uit evenveel delen bestaat. De melding zegt hoeveel paren er hersteld zijn en hoe ver de lap hooguit van het ontwerp ligt. Lepel aan de scanrand 32 → 0, kopieprothese 12 → 0, monoblock van de echte bovenkaak 4 → 0, lepel op de echte bovenkaak 64 → 0; de lap ligt daar hooguit 0,04–0,6 mm van het ontwerp. Ook een enkele niet-manifold rib gaat zo mee: de terugval (band) op de echte bovenkaak ging van 5 niet-manifold ribben en 246 paren naar 0 en 2 (lap tot 1,1 mm).

Nog niet goed: op de echte bovenkaak zit aan de labiale plaatrand een opgekruld velletje slijmvlies van ± 1 mm in de scan. De beetplaat met wal houdt daar 3 snijdende paren over. Een monoblock op de weefselzijde van die beetplaat heeft er 1 niet-manifold rand en 480 paren.

## Nieuw in 81: opstelling overnemen van de oude prothese (kopieprothese)

Werkwijze: open de oude prothese en haal in stap *Scan & mesh* de weefselzijde eruit. De oude prothese blijft dan als voorbeeld bewaard (laag *Oude prothese*, doorschijnend) en ⚡ zet de nieuwe elementen op de plek van de oude. In stap *Opstelling* kan het ook met de hand (*Opstelling overnemen*). Daar kun je ook een oude prothese laden die in dezelfde stand als de scan staat.

- **Passen** (`js/copysetup.js`). Eerst de hele opstelling als één geheel naar de kronen van de oude prothese (punt-naar-vlak-ICP op de zichtbare kroon, van grof naar fijn). Daarna elk element apart, in hoogte, boog en stand, maar niet langs de boog: de plek langs de boog volgt uit de contacten (v78). Anders sprong een premolaar soms naar de oude buurman (3 mm overlap aan de ene kant, 5 mm spleet aan de andere). Draaien ten opzichte van de beginstand kost iets en is begrensd op 15°: een ronde kroon bleef anders bij elke poging 10–19° verder draaien. Een element met weinig houvast (alleen basis, of sterk versleten) blijft staan zoals de opstelling als geheel; het wordt niet weggelaten.
- **Daarna** dezelfde contacten als altijd (monoblock 0,05 mm, sockets 0,02 mm speling), met de middellijn waar de oude prothese die had.
- De weefselzijde halen loopt nu in de worker: bij een oude prothese van 350.000 facetten blokkeerde dat de pagina 3,1 s.
- Controle meldt hoe goed de nieuwe elementen op de oude kronen staan.

Echte bovenkaak (Dental Wings-kopieprothese), hoogte van onze kroon ten opzichte van de oude (mediaan over de voetafdruk):

| | 11 | 12 | 13 | 14 | 15 | 16 | 21 | 22 | 23 | 24 | 25 | 26 | 27 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| v80 (regels) | −1,1 | −1,4 | −0,9 | −0,3 | −1,9 | −2,0 | −0,4 | −0,2 | −0,9 | −1,3 | −1,5 | −1,4 | −1,3 |
| v81 (overgenomen) | +0,2 | −0,2 | 0,0 | +0,1 | +0,2 | −0,9 | +0,5 | −0,1 | +0,2 | +0,4 | +0,1 | −1,0 | +0,1 |

Snijrand 11/21: oude prothese z 10,7 / y 24,1, v80 10,5 / 26,1 (2 mm te ver labiaal), v81 10,6 / 23,7. De eerste molaren blijven ± 1 mm lager: de oude kiezen zijn vlak gesleten, de nieuwe hebben knobbels en fissuren. Gemiddeld staan de kronen 0,31 mm van de oude.

## Nieuw in 80: occlusievlak op de juiste hoogte als de plooi niet gescand is, robuuste terugval en sockets op een echte scan

Getoetst aan de kopieprothese (Dental Wings) die bij de echte bovenkaak hoort: de bovenkaak is de binnenkant van die prothese. In v79 stonden de elementen 3,5–3,8 mm te hoog.

| Echte bovenkaak (z, mm) | Kopieprothese | v79 | v80 |
|---|---|---|---|
| Snijrand 11/21 | 10,7 | 14,5 | 10,5 |
| Molaren links / rechts (hoogste knobbel) | 11,4 / 10,2 | 15,1 / 13,7 | 9,9 / 8,4 |
| Occlusievlak volgens plooiregel (voor / achter, boven de kam) | — | 15,9 / 13,1 | 11,9 / 7,5 |

- **Plooiregel** (`js/anatomy.js`: `occlusalPlaneRule`). De regel rekent vanaf de diepste plooi: BK 22 mm voor en 18 mm bij het tuber, OK 18 mm. Bij deze scan houdt de scan op bij de rand van de oude prothese: een opgekrulde rand 2,6–6,9 mm onder de kam, en de echte plooi zit dieper. De rand werd als plooi gelezen, dus kwam het occlusievlak 4 mm te hoog. Een plooi telt nu alleen als de wand erna minstens 2 mm stijgt én nog minstens 3 mm doorloopt, of als ze minstens 7 mm onder de kam ligt. Anders geldt: minstens zo diep als de scan en minstens de randdiepte van een functionele afdruk (BK 10 mm, OK 7 mm onder de kam; mediaan over de kaak). De opstellingstekst meldt het: *plooi niet gescand: 10 mm onder de kam aangenomen*. Bij een gescande plooi (de demokaken) verandert er niets.
- **Losse eilandjes in het weefsel** (`js/mesh.js`: `dropTissueIslands`). Met de lagere opstelling stak een wortelstompje van 17 dieper in de kaak dan het weefselblok. Na het wegsnijden bleef het als los eilandje over: de monoblock telde 2 delen en viel terug op de band. Delen die (bijna) helemaal aan de weefselkant van de scan liggen, vallen nu weg. Een los element boven de basis blijft een fout die gemeld wordt.
- **Diep weefselblok als iso-oppervlak.** De terugval (band) en de basis met sockets gebruikten een blok van 8 mm als normaal-offset. Dat sneed zichzelf op de echte bovenkaak 94.628 keer; als iso-oppervlak nog 208 keer, en het is sneller. De terugval gaf daar 11.507 niet-manifold randen, nu 5. **Sockets op de echte bovenkaak**, voor het eerst getest: basis gesloten, 1 deel, 0 snijdende paren; 14 losse elementen zonder overlap.

## Nieuw in 79: prothesebasis zonder plooi in de omslagplooi, gaten in de scan netjes dicht

De monoblock van de echte bovenkaak had **1.473 elkaar snijdende driehoekparen**. Ze kwamen uit de basisschil (1.172), niet uit het tandvlees of de elementen, en hadden twee oorzaken.

- **Rand onderin een overhangende omslagplooi** (`js/shell.js`: `tiltRimFrame`). De scan houdt op de bodem van het vestibulum op en de wand erboven hangt over (ondersnijding). Langs de randnormaal (omhoog) bleef de afstand tot die wand klein, dus de bovenste randring kwam 6 mm hoog te liggen. De buitenkant (2,2 mm van de wand) liep er buitenlangs: een plooi langs het hele labiale front. Waar de dikte langs de randnormaal pas boven 1,3 × de wanddikte bereikt wordt, kantelt het randframe nu naar buiten (stappen van 7,5°, hooguit 75°, langs de rand gladgemaakt). De rand vult dan de bodem van de omslagplooi en sluit aan op de buitenkant langs de wand.
- **Vullen voorbij de rand liep weg** (`js/isosheet.js`). Voorbij de rand van een open oppervlak wisselt de getekende afstand van teken (+d naast −d). Die cellen leken doorsneden, waardoor het vullen daarlangs eindeloos kon doorlopen. Een echte doorsneden cel heeft alle hoekwaarden binnen de celdiagonaal van het niveau (de afstand is 1-Lipschitz); de rest wordt nu overgeslagen.
- **Gaten in de scan** (`js/mesh.js`: `minAreaTriangulation`). Bij het frenulum zat een smalle, gebogen spleet in de scan (4,7 × 0,7 mm, 2 mm diep). Het platgeslagen oorknippen gaf daar lange waaiers die door de wanden ernaast staken (108 paren in het pasvlak). Gaten tot 200 randpunten worden nu met de kleinste oppervlakte in 3D gevuld; zo'n spleet wordt dichtgeritst met korte driehoekjes.

**Kamlengte bij een hangend tuber** (`js/anatomy.js`: `trimCrestEnds`). Na het verbeterde dichten van de gaatjes koos de echte bovenkaak ineens 12 elementen in plaats van 14. Links liep het tuber geleidelijk 2–3 mm op en daarna weer af. De regel 'meer dan 2 mm boven de mediane kamhoogte = niet meer op de kam' sneed het daardoor net wel of net niet af: 47,6 of 52,3 mm beschikbare kamlengte, dus zonder of met 7-en, afhankelijk van een paar gedichte gaatjes. In de bovenkaak telt omhoog nu pas als afwijking bij een sprong (meer dan 1,2 mm ten opzichte van het vorige profiel, bijvoorbeeld wang of tong) of ver erboven (meer dan 5 mm). In de onderkaak blijft de oplopende retromolaire pad het einde van de kam.

**Tandvlees als één gesloten lichaam** (`js/gingiva.js`, `js/mesh.js`: `largestComponent`). Bij die opstelling gaf het anatomische tandvlees bij de dunne plooi van het frenulum een los vlekje van 12 facetten en 6 omgekeerde facetten. Het samenvoegen weigerde het tandvlees, waardoor de prothese terugviel op de band: 7.284 niet-manifold randen en 161.557 snijdende paren. Nu blijft alleen het grootste deel over en wordt de oriëntatie gelijkgetrokken.

| Echte bovenkaak | v78 | v79 |
|---|---|---|
| Basisschil: snijdende driehoekparen | 1.172 | 0 |
| Monoblock: snijdende driehoekparen | 1.473 | 64, allemaal in een dunne plooi van de scan zelf (de scan heeft er 81; Controle telt ze bij de scan) |
| Opstelling | 14 elementen, 98 % (bij kleine scanverschillen 12) | 14 elementen, 99 %, stabiel |

## Nieuw in 78: contactpunten op de echte kronen

De elementen werden langs de boog op hun mesiodistale breedte gezet. Met de echte kroonvorm op een gebogen boog gaf dat **spleten tot 1 mm** in het front (hoektand–premolaar) en **indringing tot 1 mm** tussen premolaren en molaren (15↔16). Losse elementen pasten dan niet zonder slijpen in de sockets.

- Voor alle tandvormen (`js/arrange.js`: `crownDistance`, `contactPack`): per paar wordt de werkelijke kleinste afstand tussen de kronen gemeten (getekend: negatief = indringing) en schuift het element, met alles distaal ervan, langs de boog tot die klopt. Vanaf de middellijn naar buiten; het middelste paar schuift symmetrisch.
- **Monoblock**: 0,05 mm in elkaar (na het samenvoegen een kleine contactvlakte, geen spleet en geen puntcontact). **Losse tanden in sockets**: 0,02 mm speling, zodat ze zonder slijpen naast elkaar in de basis passen.
- Elk element houdt daarbij zijn afstand tot de kam (`restoreCrestOffsets`); anders kwam de eerste premolaar in de overgang naar de hoektand terecht (2,6 mm buccaal, statiekwaarschuwing).
- Ook na het verslepen van één element en in de tegenkaak.
- **Over een steg** worden de elementen ingekort waar de steg zit, bij de echte onderkaak tot halverwege de kroon van de snijtanden. Daar zat juist het dichtste punt, dus na het inkorten stonden 31/41 open (0,07 mm bij sockets). Bij het maken van de basis wordt daarom opnieuw aangesloten op het deel van de kroon dat overblijft (`contactMasks`): punten meer dan 0,03 mm in de uitsparing tellen niet mee. Een punt dat blijft en in de buurman steekt, steekt ook in de ingekorte buurman; indringing wordt dus exact gemeten. Nu 0,02 mm, zonder dat de ingekorte elementen elkaar ergens raken.
- **Elementen.stl bij een monoblock** is nu één gesloten tandboog: eerst de elementen samenvoegen, dan één keer de steg eruit. Dat is precies het tanddeel van de monoblock (1 deel, geen snijdende driehoeken), in plaats van twaalf schillen die elkaar snijden (85–535 paren). *Losse elementen per FDI* blijven los.
- **Tandmaat**: na het aansluiten werd de rij 1,5–2,7 mm per kant korter dan de ruimte tot het tuber/de pad. Een tweede ronde kiest de maat die precies tot daar reikt (echte bovenkaak 93 → 98 % met 7-en, demobovenkaak 89 → 92 %).

| Echte bovenkaak | v77 | v78 |
|---|---|---|
| Grootste indringing tussen buren | 1,13 mm (14↔15) | 0,05 mm |
| Grootste spleet tussen buren | 1,01 mm (23↔24) | geen |
| Losse elementen (sockets): snijdende driehoeken tussen buren | 85 | 0 |

## Nieuw in 77: natuurlijke palatinale vorm, gladde kap ook in de prothese, lepelrand zonder snijdende driehoeken

**Palatinaal en linguaal zoals een kopie-prothese** (`js/gingiva.js`): onder de hals liep het tandvlees palatinaal als een 'rok' tot 4,2 mm breed door en daalde dan loodrecht naar het verhemelte — een dikke wal met een rechte binnenwand (bij de premolaren tot 10 mm dik). Nu daalt het tandvlees direct onder de palatinale hals naar de basis (rok hooguit 1,4 mm) en loopt de basis als een gelijkmatige laag van ± 2,5 mm het verhemelte in; in doorsnede valt het nu vrijwel samen met de kopie-prothese van het voorbeeld. Meer tongruimte; de prothesen worden 4–8 % lichter.

**Overkappingsprothese over een steg**: de gladde, afgeronde kap (v75) nu ook in de prothese zelf. Daar zat nog de prismakap met een verticale wand vol streepjes linguaal achter het front.

**Plaatranden zonder snijdende driehoeken**
- Automatische omtrek: eerst gelijkmatig herbemonsteren (rond pad en tuber lagen de punten 3–10 mm uit elkaar, zodat het gladstrijken daar niets deed: een scherpe V), en bolle punten minstens 3,5 mm rond (`roundTips`); holle uitsparingen (frenula) blijven.
- Schaal (`js/shell.js`): de randnormaal wordt over 6 mm gladgemaakt in plaats van 2,5 mm; op de steile pad draaide hij zo snel dat de afgeronde randringen door de buitenkant staken. Terugleggen op de afstand gaat vanaf het eigen scanpunt (geen punten meer die in een holle plooi over elkaar schuiven).

| Snijdende driehoekparen | v76 | v77 |
|---|---|---|
| Lepel over de steg (A, B2, B3) | 165 · 161 · 180 | 0 · 0 · 0 |
| Lepel zonder steg, demo onderkaak | 114 · 107 | 0 · 0 |
| Lepel langs de scanrand | 158 | 32 |
| Beetplaat met handvat | 91 | 0 |
| Prothesen (monoblock) | 0–2 | 0–2 |

## Nieuw in 76: opstelling in verhouding met de kaak, en niet meer bevriezen

Gemeld: *"De elementen moeten in verhouding staan met de kaak en de situatie. Stl file lukte niet en de scan bevroor."*

**Middellijn uit de symmetrie van de kaak** (`js/analysis.js`: `symmetryAxis`, `autoLandmarks`)
- Het midden (M) en de richting van de middellijn komen uit de spiegelsymmetrie van het hoogteveld (verhemelte, kam, plooi), niet meer uit 'het meest zijdelingse kampunt langs de hoofdas'. Op een echte bovenkaak lag M **7–8 mm** naast het midden (hoofdas 15° gedraaid), op de demokaken 3 mm: de hele opstelling liep scheef en stak aan één kant voorbij het tuber.
- R en L liggen op dezelfde hoogte langs de middellijn, elk op de **eigen kamtop**: het hoogste duidelijke maximum met naar buiten een daling. Niet zomaar het hoogste punt: bij een ongelijk geresorbeerde kaak lag de buccale scanrand hoger dan de lage kam.
- `archFrame` legt O óp de middellijn en laat het occlusievlak **niet zijdelings kantelen** met een ongelijke kamhoogte (dat was 6–10°). Zet je R, M of L zelf, dan bepalen die punten de middellijn, zoals voorheen.

**Kam tot het echte einde** (`js/anatomy.js`: `analyseJaw`, `trimCrestEnds`): de tweede ronde volgt de gemeten kam 8 mm voorbij de uiteinden; wat daar niet meer op kamhoogte ligt (insnoering achter het tuber, retromolaire pad, van de kam af) telt niet mee. Een aan één kant langer gescande boog wordt niet meer afgekapt.

**Tandmaat en aantal uit de kaak** (`fitDentition`), voor alle tandvormen (ook de bibliotheek):
- De opstelling past op de gemeten kam met het **tuber vrij** (BK, 4 mm vóór het einde) of de **retromolaire pad vrij** (OK, 2 mm). Links en rechts dezelfde maat; de kortste kant telt.
- Past 1–7 met minstens 92 %: alle elementen, maat = beschikbare / benodigde lengte (hoogstens 105 %). Anders **zonder 7-en** en 1–6 zo groot als past (hoogstens 100 %), nooit kleiner dan 88 %; wat dan nog niet past, meldt de statiek.
- *Tandmaat %* komt erbovenop; de tegenkaak krijgt dezelfde maat. Uit te zetten met het vinkje *Tandmaat en aantal in verhouding met de kaak*.

**Niet meer bevriezen**
- Het zware rekenwerk loopt in een **eigen thread** (`js/csg-worker.js`, aangeroepen via `js/csg-async.js`): samenvoegen en aftrekken van lepel, beetplaat en basis (Manifold), meten en herstellen van het resultaat, de zelfdoorsnijdingscontrole bij *Controle* en het vereenvoudigen van een zware scan bij het openen. De weefselblokken worden pas gemaakt als de thread erom vraagt. Lukt de thread niet (oude browser, laden mislukt), dan gaat alles gewoon in de pagina, zoals voorheen.
- Tandvlees en kap worden in stappen berekend (de browser krijgt elke 40 ms de beurt), het afstandsveld van het pasvlak ook; het iso-oppervlak buiten de huid wordt eerst bijgesneden (minder driehoeken).
- Bij *Scan voorbereiden* tussenstappen tussen bijsnijden, rand strak maken en anatomie; de controle liep na ⚡ dubbel (nu één keer); het zoeken naar de symmetrie-as is 2× sneller.

| Langste blokkade van de pagina (⚡ Alles automatisch, prothese, Chrome) | v75 | v76 |
|---|---|---|
| Echte bovenkaak, 153.000 facetten | 7,5 s | 0,9 s |
| Zware labscan, 615.000 facetten (wordt vereenvoudigd) | > 7 s | 1,7 s |
| Tandvlees (demokaak, CPU 4× trager) | 30,7 s | < 1 s |

| Gemeten (⚡ Alles automatisch in Chrome) | v75 | v76 |
|---|---|---|
| Echte bovenkaak (kopie-prothese als scan): midden | 7,3 mm naast het midden | ± 1 mm |
| — opstelling | 14 elementen 100 %, scheef, één kant voorbij het tuber | 14 elementen 92 %, symmetrisch, tuber vrij |
| Demo bovenkaak (kleine boog) | 12 elementen 100 %, M 3 mm naast | 12 elementen 88 %, M op het midden |
| Demo onderkaak over steg | 12 elementen 100 %, scheef | 12 elementen 93 %, symmetrisch, pad vrij |
| Middellijn bij gedraaide kaak, één kant 6 mm korter gescand (test) | 5–10 mm, 8–55° | 0 mm, < 1° |

## Nieuw in 75: de kap over de steg is glad en afgerond

De kap over de steg (lepel, beetplaat) was een prisma op een raster van 0,2 mm: rechte, verticale wanden met fijne trapjes ('streepjes'), een scherpe hoek waar hij op de plaat stond en vlak bij de plaatrand een dun randje plaat onder een wand van 6 à 8 mm. Dat moest analoog worden afgewerkt.

**Nu** (`js/capsmooth.js`) is de kap het iso-oppervlak van een veld, net als het tandvlees in v74:
- **Koepel**: alles binnen de wanddikte van de uitsparing (steg + ruimte). Rond over de bovenkant; de zijkanten volgen de steg op wanddikte.
- **Holle overgang** (± 1,6 mm) naar het buitenoppervlak van de plaat: geen scherpe hoek en geen trede meer.
- **Bij de plaatrand** loopt de kap schuin (± 63°) af naar de rand, in plaats van als wand boven een dun randje te blijven staan. Rond de uitsparing blijft altijd minstens 1,5 mm (of de wanddikte).
- Onder de plaat (halverwege de wand) en ver van de steg ligt het lichaam in de plaat; losse snippers bij de rand worden weggelaten. Daarna licht gladgemaakt (Taubin, krimpt niet), wat ook de rasterstreepjes van het tandvlees wegneemt.
- Lukt het niet, dan valt het programma terug op de kap van v73/v74.

| Gemeten (⚡ Alles automatisch in Chrome) | v74 | v75 |
|---|---|---|
| Kap over de steg | verticale wanden met trapjes, scherpe hoek op de plaat | rond, holle overgang, geen trapjes |
| Beetplaat / lepel over de steg (7 gevallen) | gesloten, 0 niet-manifold | gesloten, 0 niet-manifold, 1 deel |
| Facetten beetplaat met steg | ± 58.000 | ± 80.000 (de afgeronde kap) |

**Getest:** 93 automatische tests (1 nieuw: gladde kap gesloten, overal minstens de wanddikte boven de uitsparing, samen met de plaat één deel zonder overlap). In Chrome alle 20 gevallen zonder fouten.

## Nieuw in 74: anatomisch tandvlees — festoenen, papillen, wortelreliëf, vloeiende flens

Het tandvlees van de prothese wordt nu gemodelleerd zoals een tandtechnicus het in was zou doen, als één gesloten lichaam (`js/gingiva.js`). In v73 viel het programma bij de demokaken en bij een echte kaak altijd terug op een rechte band: *"eenvoudig profiel: de anatomische vorm sloot niet bij deze opstelling"*.

**Hoe:** het tandvlees is het iso-oppervlak van een veld (`js/isofield.js`: surface nets met oplossing van dubbelzinnige cellen, dus altijd gesloten en manifold). Het veld bestaat uit:
- **Festoen per element**: de rand van het tandvlees volgt de hals (*Over de hals*, standaard 1 mm), laag in het midden met het zenit iets distaal (centralen, hoektanden), en loopt tussen de elementen op tot een spitse papil (*Papillen*, standaard 100 %: front ± 3 mm, premolaren 2,2 mm, molaren 1,6 mm). Achter het laatste element en bij een lege plek loopt hij laag uit.
- **Rand**: boven de festoenlijn ligt het tandvlees ín de kroon (onzichtbaar); eronder komt het vrij van de tand en wordt het binnen ± 2 mm 1,5 mm dik: een afgeronde, gerolde rand zonder trede.
- **Onder de hals** loopt het tandvlees langs de halsdoorsnede naar de basis en wordt het met de diepte breder: mesiodistaal sluiten de buren aan (geen gaten tussen de wortels), palatinaal/linguaal een glooiing van ± 4 mm die daarna in het verhemelte overgaat, labiaal bijna recht.
- **Wortelreliëf (juga)**: labiaal/buccaal een langgerekte welving boven elke wortel, de hoektand het sterkst, met vanzelf een holte ertussen (*Wortelreliëf*).
- **Overgang naar de basis**: kraag en basis gaan met een afronding van ± 1,8 mm in elkaar over; labiaal is de flens iets voller.
- **Elementen over de basisrand**: de flens loopt vanaf de hals bol terug naar de rand. Staat een element meer dan 1 mm buiten de rand, dan meldt het programma welk element en hoeveel.

**Robuust samenvoegen.** De wortelstompen worden voor de monoblock tot 2,5 mm onder de hals ingekort (ze staken anders onder een flens uit), en het tandvlees stopt halverwege de basiswand. Daardoor is het diepe weefselblok niet meer nodig: het dunne blok (iso-oppervlak) volstaat. Het diepe blok sneed zichzelf op een echte scan duizenden keren. Lukt het anatomische tandvlees toch niet, dan probeert het programma de band van v70 en daarna het eenvoudige profiel, en houdt het beste resultaat (vroeger: het laatste). Een paar losse niet-manifold randen na het samenvoegen worden plaatselijk hersteld.

**Instellingen** (Prothese → Tandvlees): *Tandvleesvorm* (anatomisch / band zoals in v73), *Over de hals*, *Papillen (%)*, *Wortelreliëf (%)*. *Bandbreedte* geldt alleen voor de band.

| Gemeten (⚡ Alles automatisch in Chrome) | v73 | v74 |
|---|---|---|
| Demo-bovenkaak, monoblock | rechte band (terugval), 224 overlapjes | anatomisch, gesloten, 0 overlapjes |
| Demo-onderkaak, monoblock | rechte band (terugval), 11 niet-manifold, 382 overlapjes | anatomisch, gesloten, 0 / 0 |
| Onderkaak met steg, monoblock | gesloten, 47 overlapjes | anatomisch, gesloten, 0 overlapjes |
| Echte bovenkaak (weefselzijde van een kopieprothese) | rechte band, 16.245 niet-manifold, 2 delen, 124.651 overlapjes | anatomisch, 0 niet-manifold, 1 deel, 1.998 overlapjes, pasvlak 100 % binnen 0,05 mm |

**Bekend:** staan de elementen ver buiten de basisrand (bij die echte kaak tot 3,4 mm: de opstelling volgt de kam, de scan houdt op bij de oude flens), dan is de overgang van de flens naar de basisrand nog zichtbaar. Het programma meldt het; zet de elementen meer naar de kam of teken de omtrek ruimer. De basis met sockets had al vóór v74 een onvolledig pasvlak (de sockets komen door de basis heen).

**Getest:** 92 automatische tests, waarvan 2 nieuw (iso-oppervlak gesloten en manifold, ook bij bijna rakende vormen; tandvlees met festoen, papil en flens op twee centralen). In Chrome alle 20 gevallen van ⚡ Alles automatisch zonder fouten, plus de demo-onderkaak en de echte bovenkaak met prothese.

## Nieuw in 73: alles over de steg klopt — omtrek, scanrand, beetwal en prothese

Getest op nagebootste kaken met een gefreesde steg op 2 en 4 implantaten (ook een scan die vlak naast de steg ophoudt, met een inham of zelfs een gat onder de steg). In v72 mislukte de lepel op de onderkaak met steg helemaal, en gaven lepel en beetplaat bij een scan die naast de steg ophoudt honderden niet-manifold randen.

**Omtrek om de steg** (`keepOutlineClear` in `js/parts.js`). v72 schoof elk omtrekpunt dat te dicht bij de steg lag los opzij. Bij een frenulum-inkeping vlak naast een abutment raakte de volgorde van de punten dan door elkaar: *"De omtrek kruist zichzelf"* en geen lepel.
- Nu wordt het plaatgebied verenigd met de voetafdruk van de steg, verbreed met de benodigde afstand (raster van 0,25 mm), met afgeronde hoeken. Alleen waar het gebied echt groter wordt, komt een nieuw stuk omtrek; de rest blijft punt voor punt gelijk. De nieuwe omtrek kan zichzelf niet kruisen.
- **Afstand per werkstuk**: de kap (ruimte + 0,3 mm + wand) moet helemaal binnen de plaat passen. Lepel 6,5 mm, beetplaat 3,2 mm, basis 3,4 mm (was 3 mm voor alles: bij een lepel sneed de uitsparing dan door de zijkant van de kap).
- **Geen overextensie**: de omtrek gaat niet verder naar buiten dan de omtrek zelf al liep (alleen een inkeping vlak naast de steg wordt opgevuld). Alleen het minimum (een kap met 1,5 mm wand) mag ook voorbij de plooi.

**Scan houdt vlak naast de steg op** (`surroundParts` in `js/main.js`, `extendBorder` met gewicht in `js/prep.js`). Rond de steg was dan geen tandvlees om de plaat op te bouwen.
- Bij *Scan voorbereiden* en vóór 🧭 Automatisch wordt de scanrand daar vloeiend verlengd (paars = ontworpen), met een zachte overgang naar de rest van de rand. Elders verandert niets.
- De aanvulling mag zichzelf en de scan niet snijden; anders korter, en anders eerst losse flarden scan naast de steg weg en een gat onder de steg dicht (ook als het groter is dan 25 mm). Lukt het niet, dan zegt het programma dat (bij het voorbereiden en bij de plaat).

**Beetwal boven de kap** (`capUnderRim` in `js/construct.js`). Bij een wal van 8 mm stak de kap over de steg tot 0,2 mm onder de bovenkant van de wal.
- Nieuw veld *Wal boven de kap over de steg* (standaard 2 mm, alleen zichtbaar bij een steg). Ligt de kap hoger dan de walhoogte min die marge, dan gaat de hele wal evenveel omhoog: het occlusievlak blijft evenwijdig, geen bult in de wal. De melding noemt hoeveel en waarom; boven 3 mm een waarschuwing (weinig ruimte boven de steg).
- Ligt de kap deels naast de wal en komt hij daar te hoog, dan meldt het programma dat ook.

**Prothese over de steg.**
- **Pasvlak**: de gingivaband bleef bij een steg tot 9 mm in het weefsel hangen (pasvlak 63 % binnen 0,05 mm). Het wegsnijden onder het pasvlak gebeurt nu in dezelfde stap als samenvoegen en uitsparen (`unionSubtractClip` in `js/csg.js`), zonder tussentijdse STL: 99,3 %. Ook zonder steg minder overlapjes (bovenkaak 313 → 224).
- **Materiaal rond de steg**: na het opbouwen meet het programma de wanddikte rond de holte voor de steg, met een straal recht door het materiaal (`wallAroundRelief`, nieuwe `ray` in `js/bvh.js`). Te dun (boven < 1,5 mm of opzij < 1 mm): waarschuwing met het element.
- **Losse elementen** (sockets en de export *Elementen*) worden ingekort waar de steg zit; bij sockets met de dunste plek per element.

**Ook:**
- **Kap op een helling**: de onderkant van de kap ligt midden in de plaatwand, ook op een steile helling ((ruimte + ½ wand) / cos helling). Op ± 50° lag hij precies op het pasvlak van de lepel: niet-manifold randen naast de steg. Waar het tandvlees naast de steg hoger oploopt dan de steg, komt geen kap meer in de afdrukruimte.
- **Naaldjes**: punten die na de booleaanse bewerking binnen 0,01 mm van elkaar liggen maar net in een buurcel van het raster vielen, worden nu ook samengevoegd. Dat gaf losse niet-manifold randen.

| Gemeten (⚡ Alles automatisch in Chrome) | v72 | v73 |
|---|---|---|
| Lepel onderkaak met steg | mislukt (omtrek kruist zichzelf) | gesloten, 0 niet-manifold |
| Lepel, scan houdt 1 mm naast de steg op / inham onder de steg | mislukt (omtrek kruist zichzelf) / gaten naast de steg (de uitsparing sneed door de te smalle kap) | gesloten, 0 niet-manifold / gesloten, kap helemaal om de steg |
| Lepel / beetplaat, scan mist onder én naast de steg | 244 / 576 niet-manifold, vlies over de tongruimte | 0 / 0 |
| Beetplaat, wal 8 mm: wal boven de kap | 0,2 mm | 2,0 mm (wal 1,9 mm hoger, gemeld) |
| Prothese bovenkaak met steg: pasvlak binnen 0,05 mm | 63 % | 99,3 % |
| Prothese onderkaak met steg: niet-manifold / overlapjes | 2 / 362 | 0 / 47 |

**Bekend:** de basis met sockets (losse tanden) op de demo-onderkaak heeft, ook zonder steg, duizenden overlapjes en een onvolledig pasvlak (de sockets komen door de basis heen). Dat zat er al in en is nog niet opgelost; monoblock werkt goed.

**Getest:** 90 automatische tests, waarvan 8 nieuw (omtrek met inkeping naast de steg, geen overextensie, kap onder de wal, samenvoegen + wegsnijden in één keer, aanvullen met gewicht, BVH-straal, wanddikte, kap op een helling). In Chrome is ⚡ Alles automatisch voor 20 gevallen doorlopen zonder JS-fouten: lepel, beetplaat (met en zonder wal) en prothese (monoblock en sockets) op onder- en bovenkaak met steg, vier varianten van de scanrand bij de steg, en de demokaken zonder steg.

## Nieuw in 72: steg apart, rand strak, altijd terug, 3D-voorbeeld, handvat vormen

**Steg en andere losse onderdelen.** Een STL uit exocad of 3Shape met een steg op implantaten bevat de steg als apart, gesloten deel naast de (open) kaakscan. Vroeger verdween de steg bij *losse delen weg*, of erger: *Scan voorbereiden* hield de steg over en gooide de kaak weg. Nu wordt elk gesloten deel bij het openen apart gezet (`js/parts.js`). Per onderdeel, bij Scan & mesh of in het paneel van het werkstuk:
- **Over de steg**: lepel, beetplaat en basis krijgen een kap over de steg (2 mm, of de wanddikte), de steg met alles eronder wordt uitgespaard langs de insteekas (geen ondersnijding, schroefkanalen dicht), opzij 0,3 mm speling. Zoals een technicus onder een steg uitblokt. Bij een lepel blijft rondom de afdrukruimte. Geen weefselstop onder de steg.
- **Zonder steg**: het werkstuk ligt alleen op de kaak; de steg blijft doorzichtig zichtbaar (laag *Steg*).
- Bestandsnamen krijgen `_over_steg` of `_zonder_steg`, zodat je beide varianten kunt bewaren. De steg is los te downloaden (en staat als referentie in de ZIP). De keuze gaat mee in het project en is terug te draaien.
- Het pasvlakverslag telt de uitgespaarde ruimte onder de steg niet mee.

**Rand strak** (`js/border.js`, bij *Scan voorbereiden* en met de knop *Rand strak maken*):
- **Franjes weg**: dunne tongetjes, draadjes en haakjes aan de scanrand (scanruis, wang, tong) die smaller zijn dan 3 mm verdwijnen ('opening' over het oppervlak). Brede delen blijven precies zoals gescand. Direct onder een steg blijft alles staan.
- **Inhammen dicht** (tot 10 mm breed, instelbaar): een smalle inham in de rand, zoals het gat in het front onder een steg, wordt glad dichtgemaakt. Een uitstekend stuk (het eind van de kam, een tong) wordt niet overbrugd: een inham ligt met de klok mee om lege ruimte, een tong tegen de klok in om het oppervlak.
- **Gaten** in de scan (de opening rond een implantaat, een niet gescand stukje tandvlees) tot 25 mm worden gedicht. Dichtgemaakte stukken horen bij het scanoppervlak: een werkstuk *langs de scanrand* gaat eroverheen.
- Op een echte scan met steg: van 7.278 rafelpunten naar één gladde rand.

**Automatische omtrek scheef bij een scheve boog.** Bij een ongelijke kaak (één kant langer gescand) lag het middenpunt M 10–15 mm opzij, en dan liep de hele omtrek scheef en kruiste hij zichzelf. M ligt nu op de middelloodlijn van R en L. Een automatische omtrek kruist zichzelf nooit meer: lusjes worden eruit gehaald. *Aanvullen* van de plooi gaf bij een grillige rand een verfrommelde rok; de richtingen worden nu over 3 mm gladgestreken.

**Altijd terug (↶/↷).** Eén logboek over alle stappen: scanbewerking, markeringen, was, omtrek, handvat, opstelling, slijpen en boetseren. ↶ werkt in elke stap; hoort de laatste handeling bij een andere stap, dan meldt het programma welke. Ronde knoppen linksonder in het beeld (ook op de telefoon).

**3D-voorbeeld van de STL's** (👁 bij Productie): eigen venster met de echte STL-bytes, aanzichten, scan erbij, doorsnede en downloaden/delen.

**Handvat met de vinger vormen** (lepel en beetplaat): één vinger sleept hoogte, voorover en draai, twee vingers knijpen de breedte en draaien. Voorkeuzes recht, schuin en L. Het handvat is een gebogen buis met afgeronde top, gesloten en manifold.

## Nieuw in 71: Nederlands, English, Deutsch

**Taalkeuze rechtsboven in het hoofdmenu** (🌐 NL / EN / DE). Het hele programma is in drie talen: menu's, knoppen, uitleg, hulp en sneltoetsen, meldingen en foutteksten, het controle- en productieoverzicht, het orderoverzicht, het productierapport (`rapport.txt`) en de CSV-export.
- De keuze wordt onthouden (ook op de telefoon). De eerste keer volgt het programma de taal van de browser; is dat geen van de drie, dan Engels.
- Wisselen kan midden in het werk: scan, opstelling en werkstukken blijven staan. Terug naar Nederlands geeft precies de oorspronkelijke tekst.
- Getallen: in het Engels met een punt (12.5 mm, 12,345 facetten), in het Nederlands en Duits met een komma.
- Kaakafkortingen per taal: Nederlands BK/OK, Engels UJ/LJ (upper/lower jaw), Duits OK/UK (Ober-/Unterkiefer). Let op: het Duitse *OK* is de bovenkaak.
- Vaktermen volgens de tandtechniek: lepel = *custom tray* / *individueller Löffel*, beetplaat = *baseplate* / *Basisplatte*, beetwal = *bite rim* / *Bisswall*, plooi = *vestibular fold* / *Umschlagfalte*, pasvlak = *fitting surface* / *Passfläche*, uitblokken = *block out* / *Ausblocken*.
- Namen van geëxporteerde bestanden (STL, JSON, ZIP) blijven ongewijzigd, zodat bestaande werkwijzen in het lab niet veranderen. Patiëntnamen, ordernummers en bestandsnamen worden nooit vertaald.

**Hoe het werkt.** De programmatekst blijft Nederlands; `js/i18n.js` vertaalt alles wat op het scherm komt (ook teksten die later verschijnen) met het woordenboek `js/i18n-data.js`. Meldingen met getallen of namen worden herkend als sjabloon (`Element {0} geselecteerd · kroon {1} × {2} × {3} mm.`), samengestelde meldingen per deel. Vertalingen staan als gewone tekst in `i18n/*.txt`, één regel per tekst: `Nederlands ⟫ English ⟫ Deutsch`. Na een wijziging: `node scripts/i18n-build.mjs`. Een test controleert dat elke zichtbare tekst in `index.html` en `orders.html` een vertaling heeft.

## Nieuw in 70: lepel op een betande scan, nauwkeuriger afdrukruimte, schoon weefselblok

**Lepel op een betande scan liep vast.** Na ±25 s kwam de melding *"Het oppervlak voor de buitenkant werd te groot"*. De automatische omtrek volgens de anatomie (plooi, kam) is op een scan met tanden onbruikbaar: hij liep als een smalle strook langs de tanden.
- **Lepel → Rand** werkt nu zoals bij de beetplaat. Bij *Automatisch* houdt de scan op vóór de plooi (intraorale scan, strak bijgesneden model), en dan volgt de lepel de scanrand, eventueel met *Afstand tot scanrand* erbinnen. Anders blijft het de anatomische omtrek, 2 mm korter dan de plooi. Er is ook een vaste keuze *Langs de scanrand* of *Volgens de anatomie*.
- Dunne punten aan de scanrand worden weggelaten, net als bij de beetplaat. De melding vermeldt hoeveel.
- Op de nagebootste betande scan (onder- en bovenkaak) is de lepel in ± 7 s klaar, gesloten, met handvat en weefselstops.

**Afdrukruimte nauwkeuriger.** Het pasvlak van de lepel (iso-oppervlak op 2 mm) wordt op een fijner raster gemaakt dan de buitenkant: ± 0,45 mm in plaats van 0,9 mm. De rechte stukjes tussen de punten zakten op bolle delen tot 0,1 mm te dicht naar de scan.

**Weefselblok (wegsnijden wat door het pasvlak steekt) bij beetplaat met wal of handvat.** Dit blok werd nog met de oude normaal-offset gemaakt, 8 mm dik. Aan de weefselkant van een smalle kam of tussen tanden sneed het zichzelf duizenden keren. Op een betande scan met handvat en 2 mm afstand gaf dat een kapotte plaat: **8.602 niet-manifold randen en 50.727 overlappingen**.
- Nu een dun blok (2,5 mm) als iso-oppervlak: gesloten en (bijna) zonder overlappingen. Dezelfde plaat is nu gesloten, met 63 overlappingen; die zitten al in de ruisende scan zelf.
- De prothese houdt voorlopig het diepe blok van v69. De gingivaband steekt daar nog tot 9 mm onder de scan (zie *Bekend*).
- Een dik iso-blok (8 mm) liep rond de plaatrand weg: 26 s rekenen en dan 'te groot'. Dat is opgelost: punten voorbij de rand tellen nu altijd als buiten.

| Gemeten (⚡ Alles automatisch in Chrome) | v69 | v70 |
|---|---|---|
| Lepel op betande scan (onder / boven) | faalt na ± 25 s | 7 s, gesloten, 1 deel |
| Lepel 2 mm, te dicht bij de scan (99 %): demo-boven / demo-onder / betand | 0,072 / 0,098 / 0,055 mm | 0,018 / 0,025 / 0,019 mm |
| Beetplaat betand + handvat + 2 mm: niet-manifold randen / overlappingen | 8.602 / 50.727 | 0 / 63 (ruis van de scan) |
| Beetplaat demo-boven met wal + handvat: overlappingen | 65 | 4 |
| Beetplaat demo-onder met wal: overlappingen | 14 | 11 |

**Ook:** `clipToOutline` in `js/csg.js` houdt een onderdeel binnen een omtrek (prisma langs de insteekas, met Manifold). Hij is getest maar nog niet in gebruik; hij is bedoeld voor de nieuwe gingiva.

**Bekend / volgende stap (prothese):** het anatomische tandvlees valt op de demokaken nog steeds terug op het eenvoudige profiel. De oorzaken zijn gevonden:
1. De gemeten kamboog heeft knikjes met een kromtestraal tot 2 mm. Daarop snijdt de 15 mm brede band zichzelf.
2. Alleen de onderste twee punten van het profiel worden op de scan gelegd. Daardoor hangt de band tot 9 mm in het weefsel en is het diepe weefselblok nodig, met ± 100–250 overlappingen in de prothese.
3. De band stopt in de laatste molaar, want de boog eindigt daar. Daardoor ontstaat de trede erachter.

Een eerste oplossing (gladde boog, band binnen de omtrek, flank op de scan, dun weefselblok) gaf wel een schone prothese: gesloten, 0 overlappingen, anatomisch tandvlees. Maar linguaal kwam er een richel te staan. Daarom zit die nog niet in deze versie.

Bij een lepel op de demo-onderkaak blijven achteraan, in een smalle trog bij de achterrand, enkele tientallen overlapjes. Dat was in v69 ook al zo.

**Getest:** 71 automatische tests, waarvan 4 nieuw: lepel op betande scan langs de scanrand, afdrukruimte fijner raster, dun weefselblok (+ 8 mm loopt niet weg), `clipToOutline` met een inham. In Chrome is ⚡ Alles automatisch voor 12 gevallen doorlopen, zonder JS-fouten:
- beetplaat op de demo-boven- en demo-onderkaak, met en zonder wal/handvat;
- beetplaat op een betande scan, ook met handvat en 2 mm afstand;
- lepel op de demo-boven- en demo-onderkaak en op de betande onder- en bovenkaak;
- prothese op de demo-boven- en demo-onderkaak.

## Nieuw in 69: gladde buitenkant zonder 'scherven', ook op een betande scan

**Het probleem (foto van de eerste beetplaat in 3Shape 3D Viewer).** De buitenkant werd gemaakt door elk scanpunt 2 mm langs zijn eigen normaal te verschuiven. Op een betande intraorale scan (ruis van een paar honderdste mm, piepkleine driehoekjes, smalle ruimtes tussen de tanden) wijzen die normalen alle kanten op: de buitenkant klapte om en stak door zichzelf heen. Gemeten op een nagebootste betande scan van 317.000 facetten: **482.816 paren driehoeken die elkaar snijden** (168.603 facetten), 9 % van de buitenkant minder dan ⅓ van de dikte van de scan.

**Nieuwe opbouw van de schaal (`js/shell.js`, `js/isosheet.js`, `js/offset.js`).**
- **Buitenkant = iso-oppervlak.** Alle punten liggen op precies *ruimte + dikte* mm van de scan (Minkowski-offset). Het oppervlak wordt rechtstreeks uit het afstandsveld gehaald ('surface nets' op een dun raster van 0,4 mm, alleen de cellen waar het oppervlak doorheen loopt): het kan niet omklappen, overbrugt smalle spleten tussen tanden vanzelf en is op bolle delen rond. Daarna Taubin-glad en terug op de afstand gezet.
- **Wanddikte overal gelijk:** gemeten 1,99–2,18 mm bij 2 mm ingesteld (mediaan 2,000). De oude 'hoekcompensatie' is niet meer nodig.
- **Pasvlak blijft exact de scan** (ruimte 0: beetplaat, basis). Met afdrukruimte (lepel, of beetplaat met afstand) is het pasvlak óók een iso-oppervlak op precies die afstand: op de betande scan nergens meer dan 0,03 mm te dicht (99 %), waar de oude methode de scan op plekken raakte (2,0 mm te dicht).
- **Afgeronde plaatrand:** rechte wand vanaf de scanrand, bovenkant met een straal van 0,9 mm (kleiner bij een scherpe punt van de omtrek). De rand ligt op het iso-oppervlak zelf, dus ook op een schuine vestibulumwand sluit de afronding netjes aan.
- **Kartelige scanrand gladgestreken:** randpunten schuiven in het raakvlak naar een gladde lijn (hooguit 0,3 mm, zonder dat een driehoekje omklapt). Zo krijgt de wand geen ribbels. Die laatste 0,5 mm telt niet mee in de pasvlakcontrole; dat staat erbij in de melding.
- **Dunne uitsteeksels** aan de rand (smaller dan 2 mm, bv. een punt die het bijsnijden liet staan) worden weggelaten: die gaven breekbare splinters en overlappingen.
- Met *Rand ligt op de scan* (afsluitzone) loopt het pasvlak in een schuine strook van de scanrand naar de afdrukruimte.
- Het weefselblok (wegsnijden wat door het pasvlak steekt bij wal/handvat/tanden) gebruikte hier nog de oude offset (`method: 'normal'`); in v70 vervangen.

**Controle (stap Controle).** Nieuwe regel per plaat: zelfdoorsnijding (`js/meshcheck.js`). Snijdt de scan zichzelf al (ruis, dubbel gescande stukken), dan erft het pasvlak dat; de melding zegt hoeveel daarvan al in de scan zat. 'Gesloten' met alleen platte driehoekjes van het samenvoegen gaf eerst de verwarrende melding '0 niet-manifold randen'; dat is nu gewoon *gesloten ✓*.

| Nagebootste betande scan, 317.000 facetten | v68 | v69 |
|---|---|---|
| Beetplaat 0 mm: elkaar snijdende driehoekparen | 482.816 | 8.900 (= de ruis van de scan zelf: 8.885) |
| Wanddikte (ingesteld 2 mm) | 0,09 … ±4 mm, 9 % te dun | 1,99 … 2,18 mm |
| Lepel 2 mm: te dicht bij de scan (99 %) | 2,0 mm (raakt) | 0,03 mm |
| Lepel 2 mm: zelfdoorsnijding | duizenden | 0 |
| Tandeloze demokaak, beetplaat: zelfdoorsnijding | 2.271 / 1.290 (onder / boven) | 0 / 12 |
| Rekentijd schaal (Node) | 1,7 s | ±4 s |

**Testscan:** `js/demo-dentate.js` maakt een betande onderkaak (tandvlees + anatomische kronen, met Manifold verenigd, met scannerruis); de tests gebruiken hem.

**Bekend:** bij een heel scherpe hoek in de omtrek (bv. de rechte achterrand van de demo-bovenkaak) kunnen nog enkele tientallen piepkleine overlapjes ontstaan; de controle meldt het. De onderste 0,5 mm van de wand volgt de echte (kartelige) scanrand.

**Getest:** 67 automatische tests (4 nieuw: zelfdoorsnijding-check, betande beetplaat 0 mm, betande lepel 2 mm met en zonder afsluitzone, plaatrand). In Chrome: ⚡ Alles automatisch voor beetplaat (betande scan en demo-onderkaak), lepel (demo-bovenkaak) en prothese (demo-onderkaak), zonder JS-fouten.

## Nieuw in 68: niet meer vastlopen, en plaatrand = scanrand

**Vastlopen opgelost.** Met *Afstand tot scan* > 0 mat het programma de ruimte punt voor punt met een trage rasterzoeker. Op een betande scan van 300.000 facetten met was stond de pagina zo bijna 3 minuten stil ("Deze pagina reageert niet").
- Afstanden meten met een BVH (`js/bvh.js`): exact dezelfde uitkomst, tientallen keren sneller. Alleen punten die in de vorige ronde zijn verschoven worden opnieuw gemeten.
- Randentabel, dubbele facetten, oriënteren, rand opschonen en spikes zoeken in typed arrays: 2–9× sneller, met een bit-voor-bit gelijke uitkomst (getest tegen v67).
- Splinters na een booleaanse bewerking worden in JS weggelaten in plaats van met `decompose()` (dat kostte 4–9 s). Mislukt het weefselblok omdat de plaat zelf niet omgezet kan worden, dan stopt het direct in plaats van drie dure pogingen te doen.
- Tussen alle zware stappen ademt de browser even. De schaal rekent in stukjes van ±0,1 s (`shellAsync`). De voortgang staat in beeld (analyseren, repareren, bijsnijden, rand bepalen, plaat opbouwen, controle).
- Gemeten in Chrome, automatische beetplaat met was, afstand 2 mm, betande scan van 300.000 facetten: **178 s, waarvan 174 s aan één stuk vast → 20 s, langste blokkade 2,4 s.** Afstand 0 mm: 15–19 s. Tandeloze demokaak: 4 s.

**Plaatrand = scanrand (Beetplaat → Rand).**
- *Automatisch*: houdt de scan op vóór de plooi (intraorale scan, 3Shape-weefselzijde, strak bijgesneden model), dan loopt de beetplaat precies tot de rand van de scan. Anders gaat de rand tot in de plooi volgens de anatomie, zoals voorheen. Ook te kiezen: *Langs de scanrand* of *Volgens de anatomie*.
- *Afstand tot scanrand*: laat de plaat X mm binnen de scanrand stoppen. Gemeten langs het oppervlak, dus niet geprojecteerd; de bolling van een kroon boven de rand blijft heel.
- Bij een beetplaat langs de scanrand wordt de scan niet meer *aangevuld* (het paarse ontworpen deel). Daar liep de plaat voorbij de echte scanrand.
- *Rand ligt op de scan*: met afstand > 0 loopt de afstand in de laatste 2 mm (instelbaar) vloeiend naar 0, zodat de plaatrand precies op de scan ligt in plaats van 2 mm erboven te zweven.
- Laag *Scan buiten de rand* (🗂 Lagen) met een fader: met een werkstuk is de scan buiten de plaatrand doorschijnend (standaard 20 %). Op 0 is de scan precies op de plaatrand afgeknipt, op 100 zie je het origineel.
- Sleep je de lijn van een rand langs de scanrand, dan wordt het een gewone omtrek; de rest blijft exact de scanrand. ↶ zet de scanrand terug.

**Overig**
- De was blijft behouden als de beetplaat bij het openen eerst de scan voorbereidt. Voorheen werd de aangebrachte was dan stilletjes gewist.
- De onderkant van de beetwal sluit nu over de hele breedte op de plaat aan (7 punten in plaats van alleen de 2 hoeken). Hij steekt daardoor niet meer door de afdrukruimte of het pasvlak.
- Een beetwal *volgens de regels* wordt overgeslagen als de plooi niet gescand is of het occlusievlak onder de kam (tanden) zou liggen. Het programma meldt dat; wil je toch een wal, zet dan *Volgens de regels* uit.
- Waarschuwing als de buitenkant van de plaat in smalle ruimtes (tussen tanden) te dicht bij de scan komt.
- Afstand langs het oppervlak (afsluitzone, afstand tot scanrand) met de driehoeksupdate van fast marching. Daarbij is ook een afrondingsfout opgelost waardoor punten werden overgeslagen.

**Bekend (opgelost in 69):** op een scan mét tanden schoot de buitenkant van de plaat in smalle ruimtes tussen de elementen over de scan heen.

**Getest:** 63 automatische tests (waarvan 9 nieuw, o.a. BVH tegen alle driehoeken, randentabel tegen de v67-versie, rand langs de scanrand, afsluitzone, was overnemen, splinters). Daarnaast in Chrome een betande intraorale scan (520.000 → 300.000 facetten) met afstand 0 en 2 mm, een betand model, en de demo-onder- en bovenkaak.

## Nieuw in 67: zware scans en de omtrek tekenen met vinger of muis

**Zware scans (labscanner, 1–3 miljoen facetten).** Voorheen stopte een lepel of beetplaat met *"Gebruik een uitgesneden scan met maximaal 400.000 facetten"*.
- Bij het openen wordt een scan boven 400.000 facetten automatisch vereenvoudigd tot ca. 300.000 (instelbaar bij Scan & mesh → 🔻 Vereenvoudigen, en uit te zetten). ↶ Terug zet de originele scan terug.
- Methode (`js/decimate.js`): quadric edge collapse als *half-edge collapse*: er blijven alleen originele scanpunten over, de rand blijft exact, en elk weggehaald scanpunt wordt bij elke stap nagemeten. Standaardgrens 0,01 mm (eis 0,05 mm); alleen als het anders niet onder de grens komt mag hij voor een plaat oplopen tot 0,025 mm. De gemeten afwijking staat in beeld.
- Gemeten: 1.563.232 facetten (ruisige testkaak) → 311.020, max. 0,010 mm; realistische scan 777.724 → 300.000, max. 0,009 mm, gemiddeld 0,0005 mm. Beetplaat daarna gesloten, pasvlak 100 % binnen 0,05 mm.
- Vangnet: is de scan bij *Genereer* toch nog te groot (oud project, automatisch uitgezet), dan wordt hij eerst vereenvoudigd, met melding. Ook de schaalberekening zelf vereenvoudigt in plaats van te stoppen.
- Sneller: lassen van punten 5× sneller (zelfde uitkomst), uitsnijden langs de omtrek per scan gecachet: een omtrekwijziging op een scan van 780.000 facetten kost 0,2 s in plaats van 3,3 s.

**Omtrek bewerken** (`js/steps/contour-tools.js`, rekenkern `js/contour-edit.js`):
- **Slepen op elke plek van de lijn**, niet alleen op een punt. De meeneemzone licht geel op (bij zweven met de muis en tijdens het slepen) en gaat zacht mee.
- **✏️ Teken**: één vinger of de linkermuis tekent de lijn in één beweging. Begin óp de lijn en eindig óp de lijn: dat stuk wordt vervangen (overtekenen). Een hele rondgang = nieuwe omtrek. Tikken zet losse punten zoals voorheen.
- Tijdens het tekenen: twee vingers of de rechtermuisknop draaien het beeld, knijpen of scrollen zoomt naar de vingers/muis toe. Esc breekt een streek af.
- **Vergrootglas** boven de vinger op een aanraakscherm, tijdens tekenen en slepen.
- **〰 Glad**: strijkt de hele omtrek gladder.
- De lijn is dikker, met een donkere rand, en blijft zichtbaar óp een gegenereerde plaat (de overlay test alleen tegen de diepte van de scan). Achter de kam wordt hij een vage schim.
- Na een wijziging staat bij het werkstuk *"Omtrek gewijzigd: tik op Genereer …"*.
- Punten die in de insteekrichting op elkaar vallen (steile wand) geven geen onterechte melding *"kruist zichzelf"* meer.
- Op de telefoon staat de aanwijzing onder de knoppen in plaats van in een smalle, hoge kolom, en de modusmelding is kort.

**Getest:** 54 automatische tests (waarvan 11 nieuw), plus in Chrome: desktop met de scan van 1,5 miljoen facetten (17 controles: laden + vereenvoudigen, beetplaat, slepen, zone, ongedaan maken, overtekenen, nieuwe rondgang, glad, draaien/zoomen tijdens tekenen, Esc, STL), telefoon met aanraken (11 controles, o.a. vergrootglas, twee vingers, tikken) en een rooktest van lepel, beetplaat en prothese met ⚡ (7 controles).

## Nieuw in 66

- **Bijsnijden met een strakke rand.** De bijsnijlijn van *Scan voorbereiden* loopt vloeiend, zonder inkepingen bij de lipbandjes. Daarna wordt de rand opgeschoond: bijna-dubbele snijpunten samengevoegd, losse "oortjes" en vlinders weg, spleetjes en gaatjes dicht, en de buitenrand gladgetrokken op het oppervlak. Gemeten op de demokaak: 1 rand in plaats van 3, geen nul-lange randen, scherpe knikken van 53 naar 11. Lasso en gum ruimen ook de oortjes langs hun nieuwe rand op.
- **Bovenbalk:** ◀ vorige en ▶ volgende stap, en ↶/↷ ongedaan maken of opnieuw in de stap waarin je bent (ook Ctrl+Z / Ctrl+Y). Bij de scan worden lepel, beetplaat en basis na het terugzetten opnieuw gemaakt.
- **Opstellen zonder voorwerk.** *Stel tanden op* zet zelf de referentiepunten en analyseert de kaak; je krijgt geen foutmelding meer over ontbrekende punten.
- **Prothesebasis:**
  - Anatomisch tandvleesprofiel: licht bol, vloeiend afgerond naar de halslijn.
  - Wortelreliëf (juga): de hoektand het sterkst, instelbaar in %.
  - De labiale flens loopt nu zonder trede door tot de rand, en achter het laatste element loopt de gingiva uit.
  - Zachte schaduw in de weergave, zodat de facetstrepen weg zijn, en de basis is ondoorzichtig.
  - De automatische rand is licht gladgestreken, frenulum-uitsparingen blijven.
  - Controle na het samenvoegen: sluit de anatomische vorm bij een grillige opstelling niet, dan kiest het programma zelf het eenvoudige profiel, zodat de prothese altijd gesloten blijft. Het programma meldt dat.

## Nieuw in 65.3: opruimen, betrouwbaar laden en betere scanbewerking

**Betrouwbaar laden.**
- Elke module laadt met een versienummer (`js/version.js` → `node scripts/stamp.mjs` zet het in de import-maps). Na een update gebruikt de browser dus nooit oude en nieuwe bestanden door elkaar. Dat gebeurde eerder door de cache van GitHub Pages (10 minuten) en dan werkte er niets.
- Opstartcontrole: open je `index.html` direct vanaf schijf, of gaat er bij het laden iets mis, dan staat er een duidelijke rode melding in beeld in plaats van een stil scherm.

**✂️ Scan bewerken** (stap Scan & mesh):
- **Lasso**: trek een lijn rond wat weg moet. Kies weg binnen de lijn of houd alleen binnen de lijn, en alleen de zichtbare kant of door en door.
- **Gum** en **Gladmaken**: penseel met instelbare straal; tijdens het vegen zie je de selectie in kleur.
- De geknipte rand wordt automatisch strak getrokken; de oorspronkelijke scanrand blijft exact.
- **Sokkel afsnijden**: op een instelbare hoogte onder de kam, met live voorbeeld van het vlak; de rand wordt exact gesneden.
- **Losse delen weg** en **Gaten dichten** (de buitenrand blijft open).
- Alles is terug te draaien met ↶. Lepel, beetplaat en basis worden daarna automatisch opnieuw gemaakt; de opstelling blijft staan.
- Tijdens het bewerken van de scan zijn de werkstukken verborgen, zodat je de scan zelf goed ziet.

**Opbouw.** Nieuwe code staat in losse modules met één taak:
- `js/scan-edit.js`: rekenkern van de scanbewerking, zonder interface en los getest.
- `js/steps/scan-tools.js`: interface van de scanbewerking.
- `js/setup-tools.js`: opstelling.
- `js/version.js`: het versienummer.

`main.js` wordt stap voor stap verder opgesplitst per programmastap.

## Nieuw in 65 — opstelling zoals in 3Shape/exocad, met verbeteringen

**📚 Eigen tandenbibliotheek (exocad-indeling).** Kies de ZIP (ook een ZIP in een ZIP of met wachtwoord: WinZip-AES) of de uitgepakte map. Herkend worden `teeth/<set>/{upperjaw,lowerjaw}/1…8.eoff` en `metadata/<set>/{upperjaw,lowerjaw}.xml`. Thimble-/cutback-varianten worden genegeerd. Kronen worden gesloten met een korte, taps toelopende wortelstomp (manifold, klaar voor de basis), gespiegeld voor de andere kaakhelft. De bibliotheek blijft **alleen op het apparaat** (IndexedDB): niets gaat naar een server of in deze repository.

**Automatisch ideaal of handmatig.** *Automatisch ideaal* neemt per element de angulatie, torque en hoogte (curve van Spee/Wilson) over uit de ToothBow van de bibliotheek en zet ze op de gemeten kamlijn. De breedtes langs de boog komen uit de echte kronen; daarna worden de approximale contacten exact nagemeten (≤ 0,05 mm). *Handmatig*: kies een element en tik op de kam, waarna het volgende element wordt voorgesteld.

**BK en OK tegelijk.** De tegenkaak wordt mee opgesteld op een eigen boog (front ~3 mm, zijdelings ~1 mm binnen of buiten de werkboog) en in occlusie gebracht. Download: *Elementen tegenkaak.stl*.

**Selecteren en slepen.** Selecteer per element, groep (front 3–3 of zijdelingse delen), kaak (blok) of BK + OK.
- Tikken selecteert.
- **Vasthouden + slepen** verplaatst; met de muis kun je direct slepen. De rij schuift mee en klikt bij loslaten weer aan, met de middellijn vast. Een groep slepen verschuift ook de middellijn.
- *↔ Naast elkaar zetten*: tik element A en dan B, en A komt aan die kant naast B te staan (volgorde wisselen).
- *Rij aansluiten* uit: vrij plaatsen.

**Morphen en draaien.** Grootte, breedte, hoogte en dikte in stappen van 2 %, met de rij die meeschuift. Angulatie, torque en draaien om de as: in stappen van 1° of met de vinger (horizontaal slepen). De gizmo blijft beschikbaar.

**🎨 Live contactkleuren** tijdens slepen, draaien, articuleren en slijpen. Magenta/rood = penetratie, oranje = contact, geel < 0,05, groen < 0,15, blauw < 0,35 mm.

**Articulator** (half-instelbaar, Bonwill 105 mm, condylusafstand 110 mm, Balkwill 22°): protrusie, laterotrusie rechts/links (Bennett-hoek, directe zijverschuiving) en openen. Er is een schuif per stand, *▶ Afspelen* en *Bewegingscontacten*: de kleinste afstand over de hele baan, zodat interferenties zichtbaar worden.

**Inslijpen.**
- *Automatisch*: in centrische stand of ook in de bewegingen. Penetrerende punten gaan naar het oppervlak van de antagonist, zoals bij een inslijpfolie.
- Instelbaar: in OK, BK of verdeeld; rest-speling; maximaal weg te nemen materiaal (de app meldt waar dat maximum is bereikt, zodat je daar de opstelling of geleiding aanpast); front wel of niet slijpen in de bewegingen.
- *Handmatig*: slijpkop wegnemen / opbouwen / gladmaken met straal en sterkte.
- De mesh blijft gesloten. Ingeslepen vormen gaan mee in het projectbestand.

## Nieuw in 64

**Werkwijze per werkstuk.** Lepel = plaat (met of zonder handvat), beetplaat = alleen de plaat, prothese = basis met elementen. Stappen en downloads die niet bij het werkstuk horen, zijn verborgen.

**🧹 Scan voorbereiden** (Scan & mesh, en de eerste stap van ⚡ Alles automatisch). Scanpunten worden nooit verschoven:
- analyse: delen, losse vlekjes, spikes, niet-manifold randen, gaten, open of gesloten (model met sokkel);
- reparatie: kapotte en dubbele facetten, losse delen, spikes (PCA-vlak van de buren) en niet-manifold facetten weg, kleine gaten dicht;
- bijsnijden tot het prothesegebied plus marge: sokkel, wang, tong en artefacten eruit, met alleen het deel dat de kam bevat;
- aanvullen: is de plooi niet gescand (scan stopt bij de plaatrand, zoals bij een 3Shape-weefselzijde), dan wordt de rand vloeiend verlengd en de plooidiepte geschat (mediaan van de rest van de kaak, anders BK 8 / OK 7 mm). Het ontworpen deel is paars en telt niet mee in de pasvlakcontrole.

**Omtrek: automatisch, en met de vinger aan te passen.** De omtrek wordt langs de insteekas exact uitgesneden, onafhankelijk van het camerastandpunt. Facetten binnen de lijn worden ongewijzigd overgenomen; facetten op de lijn worden exact gesneden (bisectie, rand ≤ 0,05 mm van de lijn).
- Sleep een punt: punten in de meeneemzone (instelbaar) gaan vloeiend mee en blijven op de scan.
- Tik op de lijn: er komt een punt bij. Houd een punt vast: het punt verdwijnt. ↶ en ↷ werken voor elke wijziging.

**Belijning volgens de literatuur:**
- lepel 2 mm korter dan de plooi (2–3 mm, ruimte voor randvormen), BK 2,5 mm voorbij de A-lijn door de hamulus-insnoeringen, OK over de hele retromolaire pad;
- beetplaat en basis tot de functionele plooidiepte, BK tot de A-lijn (1–2 mm vóór de foveae palatinae), OK ⅔ van de pad;
- frenumuitsparing labiaal smal, buccaal breder.

**🗂 Lagen met faders.** Scan, Was, Design, Tanden en Antagonist zijn elk apart aan en uit te zetten, met een fader voor de doorzichtigheid.

**🕯 Waslaag voor ondersnijdingen.** De ondersnijdingen worden langs de insteekas opgevuld (kegel met uitblokhoek, plus wat onder overhangend weefsel ligt). De was is te bewerken met penselen (toevoegen, wegnemen, gladmaken, Shift keert om) en komt nooit onder de scan. De plaat wordt op scan + was gebouwd; waar geen was ligt, is het pasvlak exact de scan.

**Nauwkeurigheid (doel 0,05 mm):**
- Bij elk werkstuk staat de afwijking van het pasvlak ten opzichte van de scan, of van de afdrukruimte bij een lepel; ook in Controle.
- Wortels, de onderkant van de gingivaband, wallen en handvatten die door het pasvlak staken, worden nu weggesneden met een weefselblok (scanoppervlak 0,005 mm in het weefsel).
- De afdrukruimte wordt gecorrigeerd met de echte afstand tot de scan (Minkowski): in holtes nooit te dicht, en smalle plooien worden overbrugd.

**Anatomische tanden.** De 32 elementen hebben leerboekvormen (Wheeler's Dental Anatomy), met knobbels, randlijsten, fissuren, fossae, cingulum en incisale rand, op de gepubliceerde gemiddelde maten. Het is een port van de open-source kroonbibliotheek van DentCraft (MIT/Apache-2.0, zie `NOTICE`). Knobbelhoogte en slijtage volgen het opstelconcept (monoplane = vlak). De gingiva heeft festoenen en papillen.

## Nieuw in 63

- **⚡ Alles automatisch** (werkbalk): in één keer referentiepunten → anatomie → omtrek → werkstuk volgens de opdrachtbon (lepel, beetplaat, of opstelling + prothesebasis), daarna direct de controle. Ongeveer 2–5 s; elke stap blijft daarna los aan te passen.
- **Boog op de gemeten kamlijn** (Boogvorm *Kamlijn*, nu standaard): tanden en beetwal volgen de echte kamtop in plaats van een standaardboog. Werkt ook bij scheve kaken (de analyse loopt in twee rondes langs de gemeten kam).
  - BK-front ~4 mm labiaal van de kam, hoektand ~2,5 mm; zijdelings de centrale fissuur boven de kam (lingualiseerd/Gerber: palatinale knobbel, +1 mm). OK-front ~1 mm labiaal, zijdelings boven de kam (Pound-lijn). Instelbaar met *Front labiaal van de kam*.
  - Zonder elementkeuze 7–7 (14 elementen); molaren die voorbij het einde van de kam (tuber/pad) zouden komen worden weggelaten, met melding.
- **Occlusievlak volgens de plooiregel**: BK 22 mm (front) / 18 mm (tuber) vanaf de plooi, OK 18 mm vanaf de plooi en achter op ⅔ van de retromolaire pad. Geldt voor de opstelling en voor de beetwal (*Volgens de regels*); de gemeten waarden staan erbij.
- **Statiekcontrole** in Controle: zijdelingse elementen ≤ 2 mm (BK) / ≤ 1,5 mm (OK, Pound-lijn) naast de kam, geen elementen voorbij het einde van de kam.

## Nieuw in 62

- **Anatomie & weefsel** (stap *Analyse*): zoekt de plooi (vestibulum) en de plooidiepte, frenula (labiaal, buccaal, tongriem), A-lijn/hamulus (BK) of retromolaire pad (OK) en een torus palatinus. Kleurt de **weefselkaart**: drukdragend (primair/secundair), ontlasten, afsluiting (post-dam/pad) en plooi/rand.
- **Automatische omtrek** (knop 🧭 bij Lepel/Beetplaat/Basis): lepel 2 mm korter dan de plooi en 2,5 mm voorbij de A-lijn; beetplaat/basis tot in de plooi, achter tot de A-lijn of over ⅔ van de retromolaire pad; V-uitsparing bij elk frenulum.
- **Scan aanpassen richting ideaal**: gladmaken (scanruis), ontlasten van papil (1,0 mm), raphe/torus/scherpe richels (0,5 mm), optioneel post-dam (BK, 0,8 mm). Terug te draaien.
- **Draaien en zoomen tijdens het tekenen** van de omtrek en het zetten van punten (slepen = draaien, tikken = punt). Bij het sluiten wordt automatisch het occlusale aanzicht gekozen.
- **STL bekijken**: 3D-voorbeeld per bestand in het orderoverzicht; in *Productie* elk uitvoerbestand los bekijken (👁) of los downloaden. Na elke download staat in beeld waar het bestand terechtkomt.
- **Anatomische demo-kaak** (boven of onder, met vestibulum, frenula, verhemelte/torus of retromolaire pads).
- Kamlijn-referentiepunten nauwkeuriger op de kamtop; handvat schuift automatisch op de plaat bij smalle platen; melding bij losse delen.

**Waar worden bestanden opgeslagen?** Alles blijft op het apparaat; er gaat niets naar een server. Downloads gaan naar de map *Downloads* (iPhone: app Bestanden → Downloads; Android: Mijn bestanden → Downloads; computer: map Downloads). Het complete project (met scan) bewaar je met 💾 Opslaan.

**Lab-referentie** (mediaan van 39 producten uit een 3Shape-export, kamtop-tot-kamtop): bovenkaak boog 42 × 27 mm, verhemeltediepte ~14 mm; onderkaak 50 × 34 mm.

**Literatuur (samenvatting van de gebruikte regels):** lepelrand 2–3 mm korter dan de plooi en achter door de hamulus-insnoeringen voorbij de A-lijn; OK-basis over ½–⅔ van de retromolaire pad; drukdragend BK: hard verhemelte naast de raphe en postero-laterale kamhellingen; OK: buccal shelf; ontlasten: papilla incisiva, raphe mediana, torus palatinus, scherpe benige richels; frenula met V-uitsparing. Bronnen o.a. Zarb/Boucher (*Prosthodontic Treatment for Edentulous Patients*), opleidingsdictaten prothetiek en *British Dental Journal* (tips custom trays).

## Nieuw in 61

- **Vrij bewerken** (stap *Bewerken*): penselen zoals de freeform-/wasmes-tools in 3Shape en de penselen in Photoshop: *Toevoegen*, *Wegnemen*, *Gladmaken*, *Vlakmaken* en *Verschuiven*. Penseelgrootte en sterkte met schuifjes (of `[` `]`), Shift keert toevoegen/wegnemen om, sneltoetsen A/R/S/V/D, ongedaan maken/opnieuw (Ctrl+Z/Y), optioneel symmetrisch links/rechts. Het pasvlak (kant van de scan) is beschermd. **Diktekaart** toont waar de plaat dunner is dan de ingestelde minimale dikte. Het werkstuk blijft een gesloten mesh.
- **Beetplaat met of zonder wal**: standaard zonder; vink *Met beetwal* aan voor een wal.
- **Asiga Ultra (32/50) en MAX** in de printsimulatie, met automatische oriëntatie per werkstuk (rechtop, staand, schuin 20–70° of plat) en instelbare laagtijd.

- **Orderoverzicht** (`orders.html`): leest een complete 3Shape-export, ook een ZIP van honderden MB (stapsgewijs, alles lokaal). Groepeert per patiënt en ordernummer en signaleert o.a.:
  - kaak in de naam (OK/BK) die niet klopt met het FDI-element in 3Shape;
  - wisselende spelling van de patiëntnaam binnen één ordernummer;
  - ontbrekende of open STL's, losse mini-fragmenten, werkstukken uit meerdere delen;
  - materiaal dat niet bij het werkstuk past (bijv. tijdelijke kronen op "Denture base"), kleur alleen in de naam;
  - verstreken leverdatum, alleen OK of alleen BK aanwezig, inconsistente naamopbouw (met voorstel).
  - Herkent beetwallen, platen, kronen en fragmenten ook aan de vorm (bestanden zonder 3ox).
  - **Printsimulatie** voor Form 4/3B+, Asiga MAX, SprintRay Pro 95: indeling per printplaat, tijd, hars en kosten.
  - Export naar CSV/JSON; per STL **"Nieuwe plaat hierop"** opent het product direct in het CAD.
- **Weefselzijde uit bestaand product** (Scan & mesh): haalt uit een gesloten lepel/beetplaat/beetwal de binnenkant als scan. Ondersnijdingen worden met de echte productvlakken opgevuld, de referentiepunten worden automatisch gezet. Daarna direct een nieuwe lepel of beetplaat (met wal/handvat) genereren.
- **Robuuster op echte scans:**
  - randopschoning (vlinderpunten, losse eilandjes) vóór het maken van de schaal;
  - hoekcompensatie: de wand wordt nergens dunner dan ingesteld (begrensd ×1,3, geen bulten);
  - beetwal en handvat sluiten robuust aan op de scan (missers geïnterpoleerd, gladgestreken);
  - Booleaanse bewerkingen laten geen splinters of losse lipjes meer achter;
  - automatische kamlijn crasht niet meer op grote scans.
