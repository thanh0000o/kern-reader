# Plan: Kern Reader in Kern

Afgesproken op 17 december 2026. Nog niets hiervan is gebouwd. Dit is voor wanneer Kern Reader in Kern komt.

## Hoe het moet werken

1. **Ophalen voor iedereen samen.** Kern Reader leest elke dag één keer alle jobpagina's. De nieuwe lijst vervangt die van gisteren. Alle bedrijven lezen duurt nu zo'n 13 minuten, dus dat kan niet tijdens een gesprek.
2. **Kiezen per persoon.** De sollicitatiecoach kent het cv, de interesses en de regio van de gebruiker. Daarmee zoekt hij in de lijst. Wie in pharma wil werken, krijgt andere jobs dan wie in een hotel wil werken.
3. **Nakijken voor het tonen.** Kern Reader kijkt op de site zelf of de job nog open staat. Dit stuk bestaat al (`/api/zoek`).
4. **Bedrijven toevoegen op basis van wat mensen zoeken.** Zijn er te weinig jobs in een sector, dan zoekt Kern Reader Belgische bedrijven uit die sector en voegt hij ze toe. De volgende gebruiker heeft daar ook iets aan.

## Wat we bewaren

- De lijst met bedrijven, want Kern Reader moet weten waar hij kan kijken.
- De open vacatures van die dag.
- Het archief met gesloten vacatures (`data/archief.json`) is niet nodig en kan weg.

## Wat nu ontbreekt

Stand op 17 december 2026: 426 bedrijven en 469 vacatures.

| Sector | Bedrijven | Open vacatures |
| --- | --- | --- |
| Pharma en biotech | 12 | 8 |
| Hotels en horeca | 1 | 0 |

Daarom gaat Kern Reader samenwerken met API's voor vacatures, bijvoorbeeld die van VDAB. Dat is vooral nodig in sectoren met veel kleine zaken, zoals horeca. Vacatures uit een API komen in dezelfde vorm in de lijst als die van de jobpagina's, zodat Kern op één plek kan zoeken.

## Nog te beslissen

- Hoe vaak de lijst vernieuwd wordt. Nu gebeurt dat alleen met de hand.
- Welke API's erbij komen.
- Wat het per gebruiker kost en wat Kern moet kosten. Het ophalen kost ongeveer evenveel voor 10 als voor 1.000 gebruikers. De gesprekken met de coach kosten wel meer per gebruiker. Dat meten we met een paar echte gesprekken.
- Een juridische controle voor Kern verkocht wordt.
