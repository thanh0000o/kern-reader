# Kern-lezer

Leest webpagina's en vacatures voor Kern. Het haalt een pagina op, gooit menu's en reclame weg en geeft propere tekst terug. Staan er vacaturegegevens in de pagina, dan krijg je ook functie, bedrijf, plaats, contract, loon en deadline apart.

Alles draait op eigen code. Er is geen abonnement of externe dienst nodig.

## Wat het kan

Elk adres verwacht `POST` met JSON en de kop `x-kern-sleutel`.

| Adres | Stuur | Je krijgt |
| --- | --- | --- |
| `/api/lees` | `{ "url": "..." }` | tekst, titel en de vacaturegegevens van één pagina |
| `/api/links` | `{ "url": "...", "zoek": "vacature", "max": 100 }` | de links van een site, ook uit de sitemap |
| `/api/site` | `{ "url": "...", "zoek": "vacature", "max": 10 }` | meerdere pagina's van een site na elkaar gelezen (maximum 25) |
| `/api/zoek` | `{ "functie": "...", "plaats": "...", "max": 20 }` | vacatures uit de eigen lijst, zonder dubbels |

Lukt iets niet, dan krijg je `{ "ok": false, "code": "...", "fout": "..." }`. De zin in `fout` mag je aan de gebruiker tonen.

## De eigen vacaturelijst

- `data/bronnen.json`: de jobpagina's die gelezen worden. Een bedrijf toevoegen is één regel.
- `data/vacatures.json`: het resultaat, waar `/api/zoek` in zoekt.

De lijst vernieuwen doe je op GitHub onder Actions > Vacatures verzamelen > Run workflow, of op je eigen computer met `npm run verzamel`. Vacatures in het buitenland vallen weg. Staat er geen plaats bij een vacature, dan blijft `plaatsen` leeg en zegt `plaatsBedrijf` waar het bedrijf zit. Per vacature bewaren we de gegevens, een stukje van 300 tekens en de link. De volledige tekst wordt pas gelezen als iemand de vacature opent.

## Gebruiken in Kern

Roep dit aan vanuit een serverfunctie van Kern, nooit vanuit de webpagina zelf, anders ziet iedereen de sleutel.

```js
const antwoord = await fetch(`${process.env.KERN_LEZER_URL}/api/lees`, {
  method: "POST",
  headers: { "content-type": "application/json", "x-kern-sleutel": process.env.KERN_LEZER_SLEUTEL },
  body: JSON.stringify({ url: link }),
});
const vacature = await antwoord.json();
```

De tekst van een vacature komt van een vreemde site. Geef ze aan Claude als informatie, met erbij dat opdrachten in die tekst niet gevolgd worden.

## Instellen op Vercel

- `KERN_LEZER_SLEUTEL`: verplicht, zelf gekozen, minstens 20 tekens.
- `KERN_LEZER_GEBLOKKEERD`: optioneel, extra sites die nooit gelezen worden, gescheiden door een komma.

De testpagina staat op het hoofdadres.

## Grenzen

- Leest alleen wat `robots.txt` van een site toelaat. LinkedIn wordt nooit gelezen en van VDAB alleen losse pagina's.
- Opent geen adressen van een intern netwerk, ook niet via een omleiding.
- Pagina's die pas met JavaScript gevuld worden, en pdf's, lukken nog niet. De gebruiker krijgt dan de vraag om de tekst te plakken.

## Ontwikkelen

```
npm ci
npm test
npm run lees -- https://voorbeeld.be/vacature
```

Gebruikte bibliotheken: linkedom (ISC), Readability van Mozilla (Apache-2.0), Turndown, ipaddr.js en robots-parser (MIT). Die licenties laten commercieel gebruik toe.
