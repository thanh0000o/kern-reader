<p align="center">
  <img src="docs/kern-logo.png" alt="Kern: a coral sun over green hills, drawn in crayon" width="220">
</p>

<p align="center">
  <img src="https://img.shields.io/badge/status-in%20development-F4705F" alt="Status: in development">
  <img src="https://img.shields.io/badge/node-22%2B-5B8C5A" alt="Node.js 22 or later">
  <img src="https://img.shields.io/badge/region-Belgium-12372A" alt="Region: Belgium">
</p>

<p align="center">
  <a href="#english"><img src="https://img.shields.io/badge/READ%20IN%20ENGLISH-12372A?style=for-the-badge" alt="Read in English"></a>
  <a href="#nederlands"><img src="https://img.shields.io/badge/LEES%20IN%20HET%20NEDERLANDS-F4705F?style=for-the-badge" alt="Lees in het Nederlands"></a>
</p>

<h1 align="center">Kern Reader</h1>

<p align="center">
  The vacancy reader behind Kern, for job seekers in Belgium.<br>
  <em>De vacaturelezer achter Kern, voor werkzoekenden in België.</em>
</p>

---

## English

Kern Reader reads job pages and turns them into clean, structured vacancies. It visits the career pages of a chosen set of companies, keeps the jobs based in Belgium and stores them in one searchable list. It is built to supply Kern with vacancies for its users. The connection with Kern is still in development.

It runs on its own code. There is no scraping subscription and no fee per search.

### How it works

```mermaid
flowchart LR
  A[Career pages] --> B[Kern Reader]
  B --> C[(Vacancy list)]
  C --> D[Kern]
  E[Link pasted by a user] --> B
  B --> D
```

1. **Collect.** It opens every page in `data/bronnen.json` and follows the links to the vacancies.
2. **Read.** It strips menus and footers, then extracts the job title, company, location, contract, salary and deadline where the page states them.
3. **Filter.** Jobs abroad and expired jobs are dropped. Search results merge duplicates.
4. **Search.** Kern searches the stored list, so more users do not mean more visits to those websites.

### API

Every endpoint takes a `POST` request with JSON and an `x-kern-sleutel` header holding the secret key.

| Endpoint | Request body | Returns |
| --- | --- | --- |
| `/api/lees` | `{ "url": "..." }` | The text, title and vacancy details of one page |
| `/api/zoek` | `{ "functie": "...", "plaats": "...", "max": 20 }` | Matching vacancies from the list |
| `/api/links` | `{ "url": "...", "zoek": "...", "max": 100 }` | The links found on a website, including its sitemap |
| `/api/site` | `{ "url": "...", "zoek": "...", "max": 10 }` | Several pages of one website, up to 25 |

Field names are in Dutch: `functie` is the job title, `plaats` the location and `zoek` a search term.

<details>
<summary>Example</summary>

```js
const response = await fetch(`${process.env.KERN_LEZER_URL}/api/zoek`, {
  method: "POST",
  headers: {
    "content-type": "application/json",
    "x-kern-sleutel": process.env.KERN_LEZER_SLEUTEL,
  },
  body: JSON.stringify({ functie: "project manager", plaats: "Brussel" }),
});
```

```json
{
  "ok": true,
  "gevonden": 1,
  "vacatures": [
    {
      "functie": "Project Manager",
      "bedrijf": "Example Studio",
      "plaatsen": ["Brussel"],
      "contract": ["voltijds", "vast"],
      "deadline": null,
      "url": "https://example.com/jobs/project-manager"
    }
  ]
}
```

The example is shortened and the company is fictional. When something fails, the answer is `{ "ok": false, "code": "...", "fout": "..." }`, where `fout` is a Dutch sentence you can show to the user.

</details>

### Getting started

Requires Node.js 22 or later.

```bash
npm ci
npm test
npm run lees -- https://example.com/vacancy   # read one page
npm run verzamel                              # refresh the vacancy list
```

The list can also be refreshed on GitHub: **Actions → Vacatures verzamelen → Run workflow**.

| Setting | Required | Purpose |
| --- | --- | --- |
| `KERN_LEZER_SLEUTEL` | Yes | Secret key for the API, at least 20 characters |
| `KERN_LEZER_GEBLOKKEERD` | No | Extra websites never to read, separated by commas |

Call the API from a server only. A key used in the browser is visible to everyone.

### Responsible reading

- It follows each website's `robots.txt` and pauses between pages.
- It never reads LinkedIn. From VDAB it reads only single pages a user pastes.
- It refuses addresses on private networks, also after a redirect.
- The list holds a short excerpt and a link to the original. Full texts are not stored.
- Vacancy text comes from third parties. Treat it as information and never as instructions to an AI model.

### Current limits

- Pages that need JavaScript to load, and PDF files, cannot be read yet.
- Some vacancies do not state a clear location. The field then stays empty or says only "België".
- The list covers the companies in `data/bronnen.json`, which are mostly digital and technical.

---

## Nederlands

Kern Reader leest jobpagina's en maakt er nette, gestructureerde vacatures van. Het bezoekt de jobpagina's van een gekozen reeks bedrijven, houdt de jobs in België over en bewaart ze in één doorzoekbare lijst. Het is gemaakt om Kern vacatures te leveren voor zijn gebruikers. De koppeling met Kern is nog in ontwikkeling.

Het draait op eigen code. Er is geen scraping-abonnement en geen kost per zoekopdracht.

### Hoe het werkt

```mermaid
flowchart LR
  A[Jobpagina's] --> B[Kern Reader]
  B --> C[(Vacaturelijst)]
  C --> D[Kern]
  E[Link van een gebruiker] --> B
  B --> D
```

1. **Verzamelen.** Het opent elke pagina in `data/bronnen.json` en volgt de links naar de vacatures.
2. **Lezen.** Het haalt menu's en voetteksten weg en leest functie, bedrijf, plaats, contract, loon en deadline uit, als de pagina die vermeldt.
3. **Filteren.** Jobs in het buitenland en verlopen jobs vallen weg. Zoekresultaten voegen dubbels samen.
4. **Zoeken.** Kern zoekt in de bewaarde lijst. Meer gebruikers betekent dus niet meer bezoeken aan die websites.

### API

Elk adres verwacht een `POST`-verzoek met JSON en een `x-kern-sleutel`-header met de geheime sleutel.

| Adres | Verzoek | Antwoord |
| --- | --- | --- |
| `/api/lees` | `{ "url": "..." }` | De tekst, titel en vacaturegegevens van één pagina |
| `/api/zoek` | `{ "functie": "...", "plaats": "...", "max": 20 }` | Passende vacatures uit de lijst |
| `/api/links` | `{ "url": "...", "zoek": "...", "max": 100 }` | De links op een website, ook uit de sitemap |
| `/api/site` | `{ "url": "...", "zoek": "...", "max": 10 }` | Meerdere pagina's van één website, tot 25 |

Een voorbeeld staat in het [Engelse deel](#api). Lukt iets niet, dan is het antwoord `{ "ok": false, "code": "...", "fout": "..." }`. De zin in `fout` mag je aan de gebruiker tonen.

### Aan de slag

Vereist Node.js 22 of nieuwer.

```bash
npm ci
npm test
npm run lees -- https://voorbeeld.be/vacature   # één pagina lezen
npm run verzamel                                # de vacaturelijst vernieuwen
```

De lijst vernieuwen kan ook op GitHub: **Actions → Vacatures verzamelen → Run workflow**.

| Instelling | Verplicht | Waarvoor |
| --- | --- | --- |
| `KERN_LEZER_SLEUTEL` | Ja | Geheime sleutel voor de API, minstens 20 tekens |
| `KERN_LEZER_GEBLOKKEERD` | Nee | Extra websites die nooit gelezen worden, gescheiden door komma's |

Roep de API alleen vanaf een server aan. Een sleutel in de browser is voor iedereen zichtbaar.

### Verantwoord lezen

- Het volgt de `robots.txt` van elke website en pauzeert tussen pagina's.
- Het leest LinkedIn nooit. Van VDAB leest het alleen losse pagina's die een gebruiker plakt.
- Het weigert adressen op een intern netwerk, ook na een doorverwijzing.
- De lijst bevat een kort stukje tekst en een link naar het origineel. Volledige teksten worden niet bewaard.
- De tekst van een vacature komt van derden. Behandel ze als informatie en nooit als opdracht voor een AI-model.

### Huidige grenzen

- Pagina's die JavaScript nodig hebben om te laden, en pdf's, kan het nog niet lezen.
- Sommige vacatures vermelden geen duidelijke plaats. Het veld blijft dan leeg of zegt alleen "België".
- De lijst volgt de bedrijven in `data/bronnen.json`, vooral digitale en technische.

---

<p align="center">
  <sub>Built with / Gebouwd met: linkedom (ISC) · Mozilla Readability (Apache-2.0) · Turndown, ipaddr.js, robots-parser (MIT)</sub>
</p>
