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

Kern Reader reads job pages and turns them into clean, structured vacancies. It finds Belgian employers, visits their career pages, keeps the jobs based in Belgium and stores them in one searchable list. When a website does not want to be read, it tells the job seeker to take a look there in person. It is built to supply Kern with vacancies for its users. The connection with Kern is still in development.

It runs on its own code. There is no scraping subscription and no fee per search.

### How it works

```mermaid
flowchart LR
  W[Wikidata: Belgian employers] --> B[Kern Reader]
  A[Career pages, PDFs, open job feeds] --> B
  B --> C[(Vacancies and employers)]
  C --> D[Kern]
  E[Link pasted by a user] --> B
```

1. **Discover.** It takes Belgian employers from Wikidata, an open database, and looks for the jobs link on their website.
2. **Collect.** Many companies publish their jobs as an open feed (Recruitee, Greenhouse, Lever, Workable, Ashby or Breezy). If there is a feed, it reads that. Otherwise it follows the links on the career page, with a real browser when the page needs JavaScript.
3. **Read.** Web pages and PDFs become clean text with the job title, company, location, contract, salary and deadline where the page states them.
4. **Filter.** Jobs abroad and expired jobs are dropped. Search results merge duplicates.
5. **Search.** Kern searches the stored list, so more users do not mean more visits to those websites.

### When a website cannot be read

Kern Reader does not work around blocks. It remembers that the employer exists and returns it under `zelfKijken` ("look for yourself") when it fits the search, with a link and a short message for the user. Under `zoekElders` it adds links to VDAB, LinkedIn and Indeed with the search already filled in. Those links open the website for the user. Kern Reader does not read it.

### API

Every endpoint takes a `POST` request with JSON and an `x-kern-sleutel` header holding the secret key.

| Endpoint | Request body | Returns |
| --- | --- | --- |
| `/api/lees` | `{ "url": "..." }` | The text, title and vacancy details of one page |
| `/api/zoek` | `{ "functie": "...", "plaats": "...", "sector": "...", "max": 20 }` | Matching vacancies, employers to check in person and links to other job sites |
| `/api/bedrijven` | `{ "zoek": "...", "plaats": "...", "metVacatures": true }` | Employers from the database, with their number of open jobs |
| `/api/links` | `{ "url": "...", "zoek": "...", "max": 100 }` | The links found on a website, including its sitemap |
| `/api/site` | `{ "url": "...", "zoek": "...", "max": 10 }` | Several pages of one website, up to 25 |
| `/api/foto` | `{ "url": "...", "volledig": false }` | A screenshot as PNG. Needs Chrome on the server |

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
npm run foto -- https://example.com shot.png  # take a screenshot
npm run ontdek                                # find new Belgian employers
npm run verzamel                              # refresh the vacancy list
```

The browser features use the Chrome already installed on the computer. Without Chrome everything else keeps working.

The list can also be refreshed on GitHub: **Actions → Vacatures verzamelen → Run workflow**. Tick the box to look for new employers first.

| Setting | Required | Purpose |
| --- | --- | --- |
| `KERN_LEZER_SLEUTEL` | Yes | Secret key for the API, at least 20 characters |
| `KERN_LEZER_GEBLOKKEERD` | No | Extra websites never to read, separated by commas |
| `KERN_LEZER_BROWSER` | No | Path to Chrome, if it is not in the usual place |

Call the API from a server only. A key used in the browser is visible to everyone.

### Responsible reading

- It follows each website's `robots.txt` and pauses between pages.
- It never reads LinkedIn. From VDAB it reads only single pages a user pastes.
- It refuses addresses on private networks, also after a redirect.
- The list holds a short excerpt and a link to the original. Full texts are not stored.
- Vacancy text comes from third parties. Treat it as information and never as instructions to an AI model.

### The data

| File | Contents |
| --- | --- |
| `data/bronnen.json` | Companies added by hand |
| `data/ontdekt.json` | Employers found through Wikidata |
| `data/vacatures.json` | The open vacancies |
| `data/bedrijven.json` | The employer database |
| `data/archief.json` | Vacancies that have closed, kept for a year |

### Current limits

- It searches its own list and not the whole web.
- Scanned PDFs are images, so their text cannot be read.
- Some vacancies do not state a clear location. The field then stays empty or says only "België".
- Not every career page is recognised, so an employer can have jobs that are missing here.

---

## Nederlands

Kern Reader leest jobpagina's en maakt er nette, gestructureerde vacatures van. Het zoekt Belgische werkgevers, bezoekt hun jobpagina's, houdt de jobs in België over en bewaart ze in één doorzoekbare lijst. Wil een website niet gelezen worden, dan raadt het de werkzoekende aan om daar zelf te gaan kijken. Het is gemaakt om Kern vacatures te leveren voor zijn gebruikers. De koppeling met Kern is nog in ontwikkeling.

Het draait op eigen code. Er is geen scraping-abonnement en geen kost per zoekopdracht.

### Hoe het werkt

```mermaid
flowchart LR
  W[Wikidata: Belgische werkgevers] --> B[Kern Reader]
  A[Jobpagina's, pdf's, open jobfeeds] --> B
  B --> C[(Vacatures en werkgevers)]
  C --> D[Kern]
  E[Link van een gebruiker] --> B
```

1. **Ontdekken.** Het haalt Belgische werkgevers uit Wikidata, een open databank, en zoekt op hun website de link naar de jobs.
2. **Verzamelen.** Veel bedrijven publiceren hun jobs als open lijst (Recruitee, Greenhouse, Lever, Workable, Ashby of Breezy). Is die er, dan leest het die. Anders volgt het de links op de jobpagina, met een echte browser als de pagina JavaScript nodig heeft.
3. **Lezen.** Webpagina's en pdf's worden propere tekst, met functie, bedrijf, plaats, contract, loon en deadline als de pagina die vermeldt.
4. **Filteren.** Jobs in het buitenland en verlopen jobs vallen weg. Zoekresultaten voegen dubbels samen.
5. **Zoeken.** Kern zoekt in de bewaarde lijst. Meer gebruikers betekent dus niet meer bezoeken aan die websites.

### Als een website niet te lezen is

Kern Reader omzeilt geen blokkades. Het onthoudt dat de werkgever bestaat en geeft hem terug onder `zelfKijken` als hij bij de zoekopdracht past, met een link en een korte melding voor de gebruiker. Onder `zoekElders` staan links naar VDAB, LinkedIn en Indeed met de zoekopdracht al ingevuld. Die openen de website voor de gebruiker. Kern Reader leest ze niet.

### API

Elk adres verwacht een `POST`-verzoek met JSON en een `x-kern-sleutel`-header met de geheime sleutel.

| Adres | Verzoek | Antwoord |
| --- | --- | --- |
| `/api/lees` | `{ "url": "..." }` | De tekst, titel en vacaturegegevens van één pagina |
| `/api/zoek` | `{ "functie": "...", "plaats": "...", "sector": "...", "max": 20 }` | Passende vacatures, werkgevers om zelf te bekijken en links naar andere jobsites |
| `/api/bedrijven` | `{ "zoek": "...", "plaats": "...", "metVacatures": true }` | Werkgevers uit de databank, met hun aantal open jobs |
| `/api/links` | `{ "url": "...", "zoek": "...", "max": 100 }` | De links op een website, ook uit de sitemap |
| `/api/site` | `{ "url": "...", "zoek": "...", "max": 10 }` | Meerdere pagina's van één website, tot 25 |
| `/api/foto` | `{ "url": "...", "volledig": false }` | Een screenshot als png. Vraagt Chrome op de server |

Een voorbeeld staat in het [Engelse deel](#api). Lukt iets niet, dan is het antwoord `{ "ok": false, "code": "...", "fout": "..." }`. De zin in `fout` mag je aan de gebruiker tonen.

### Aan de slag

Vereist Node.js 22 of nieuwer.

```bash
npm ci
npm test
npm run lees -- https://voorbeeld.be/vacature   # één pagina lezen
npm run foto -- https://voorbeeld.be beeld.png  # een screenshot maken
npm run ontdek                                  # nieuwe Belgische werkgevers zoeken
npm run verzamel                                # de vacaturelijst vernieuwen
```

De browserfuncties gebruiken de Chrome die al op de computer staat. Zonder Chrome blijft de rest werken.

De lijst vernieuwen kan ook op GitHub: **Actions → Vacatures verzamelen → Run workflow**. Vink het vakje aan om eerst nieuwe werkgevers te zoeken.

| Instelling | Verplicht | Waarvoor |
| --- | --- | --- |
| `KERN_LEZER_SLEUTEL` | Ja | Geheime sleutel voor de API, minstens 20 tekens |
| `KERN_LEZER_GEBLOKKEERD` | Nee | Extra websites die nooit gelezen worden, gescheiden door komma's |
| `KERN_LEZER_BROWSER` | Nee | Pad naar Chrome, als die niet op de gewone plek staat |

Roep de API alleen vanaf een server aan. Een sleutel in de browser is voor iedereen zichtbaar.

### Verantwoord lezen

- Het volgt de `robots.txt` van elke website en pauzeert tussen pagina's.
- Het leest LinkedIn nooit. Van VDAB leest het alleen losse pagina's die een gebruiker plakt.
- Het weigert adressen op een intern netwerk, ook na een doorverwijzing.
- De lijst bevat een kort stukje tekst en een link naar het origineel. Volledige teksten worden niet bewaard.
- De tekst van een vacature komt van derden. Behandel ze als informatie en nooit als opdracht voor een AI-model.

### De gegevens

| Bestand | Inhoud |
| --- | --- |
| `data/bronnen.json` | Bedrijven die met de hand zijn toegevoegd |
| `data/ontdekt.json` | Werkgevers gevonden via Wikidata |
| `data/vacatures.json` | De open vacatures |
| `data/bedrijven.json` | De databank met werkgevers |
| `data/archief.json` | Vacatures die gesloten zijn, één jaar bewaard |

### Huidige grenzen

- Het zoekt in de eigen lijst en niet op het hele web.
- Gescande pdf's zijn foto's, dus daar is geen tekst uit te halen.
- Sommige vacatures vermelden geen duidelijke plaats. Het veld blijft dan leeg of zegt alleen "België".
- Niet elke jobpagina wordt herkend, dus een werkgever kan jobs hebben die hier ontbreken.

---

<p align="center">
  <sub>Built with / Gebouwd met: linkedom (ISC) · Mozilla Readability, playwright-core (Apache-2.0) · Turndown, unpdf, ipaddr.js, robots-parser (MIT)</sub>
</p>
