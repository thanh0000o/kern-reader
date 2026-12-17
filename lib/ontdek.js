// Zoekt zelf nieuwe Belgische bedrijven met een open jobpagina.
//
// Common Crawl is een vrije, openbare index van het web. Daarin staan ook de
// jobpagina's die bedrijven bij Recruitee hebben. We halen die namen op, vragen
// per bedrijf de open lijst met vacatures, en houden over wie in België werft.
// Rustig aan: één verzoek tegelijk, met pauzes. Wie al bekeken is, slaan we een
// maand over, dus elke ronde gaat verder waar de vorige stopte.
import { haalOp } from "./ophalen.js";
import { leesFeed } from "./feeds.js";
import { belgischePlaatsen, simpel } from "./plaats.js";

const INDEX = "https://index.commoncrawl.org";
const MAAND = 30 * 24 * 60 * 60 * 1000;
const BELGISCH = /belg|brussel|bruxelles|vlaam|vlaanderen|antwerp|\bgent\b|ghent|leuven|mechelen|hasselt|brugge|kortrijk|limburg|\bbe\b|bvba|\bliege\b|namur|wallon/;
const wacht = (ms) => new Promise((ok) => setTimeout(ok, ms));

async function vraag(url, opties, pogingen = 3) {
  for (let i = 1; ; i++) {
    try {
      const a = await haalOp(url, { maxTijd: 60_000, maxBytes: 30 * 1024 * 1024, ...opties, accept: "application/json,text/plain" });
      if (a.status === 200) return a.tekst;
      if (i >= pogingen) throw new Error(`index ${a.status}`);
    } catch (fout) { if (i >= pogingen) throw fout; }
    await wacht((opties.pauze ?? 3000) * 2 ** i);
  }
}

// Namen van bedrijven bij Recruitee, met een schatting hoe Belgisch ze lijken.
export async function vindNamen({ maxPaginas = 12, index = INDEX, ...opties } = {}) {
  const pauze = opties.pauze ?? 3000;
  const nieuwste = JSON.parse(await vraag(`${index}/collinfo.json`, opties))[0].id;
  const basis = `${index}/${nieuwste}-index?url=*.recruitee.com&output=json`;
  const paginas = JSON.parse(await vraag(`${basis}&showNumPages=true`, opties)).pages || 0;
  const namen = new Map();
  for (let p = 0; p < Math.min(paginas, maxPaginas); p++) {
    await wacht(pauze);
    let tekst;
    try { tekst = await vraag(`${basis}&fl=url,languages&page=${p}`, opties); } catch { continue; }
    for (const regel of tekst.split("\n")) {
      let r;
      try { r = JSON.parse(regel); } catch { continue; }
      const m = /^https?:\/\/([a-z0-9-]+)\.recruitee\.com(\/.*)?$/i.exec(r.url || "");
      if (!m || /^(www|app|api|help|support|docs|careers|jobs)$/i.test(m[1])) continue;
      const naam = m[1].toLowerCase(), eerder = namen.get(naam) || 0;
      const punten = (BELGISCH.test(simpel(decodeURIComponent1(r.url)).replace(/[-_/]/g, " ")) ? 3 : 0) + (/nld/.test(r.languages || "") ? 1 : 0);
      namen.set(naam, Math.max(eerder, punten));
    }
  }
  return { index: nieuwste, paginas, namen };
}
const decodeURIComponent1 = (t) => { try { return decodeURIComponent(t); } catch { return t; } };

export async function ontdek(stand = { bekeken: {}, bronnen: [] }, bekend = [], { maxBekijken = 150, ...opties } = {}) {
  const nu = Date.now(), vandaag = new Date(nu).toISOString().slice(0, 10);
  const { index, paginas, namen } = await vindNamen(opties);
  const al = new Set(bekend.map((b) => /\/\/([a-z0-9-]+)\.recruitee\.com/i.exec(b.url)?.[1]?.toLowerCase()).filter(Boolean));
  const rij = [...namen].filter(([n, punten]) => punten > 0 && !al.has(n) && !(nu - Date.parse(stand.bekeken[n] || 0) < MAAND)).sort((a, b) => b[1] - a[1]).map(([n]) => n);
  const bekeken = { ...stand.bekeken }, bronnen = new Map(stand.bronnen.map((b) => [b.url, b])), nieuw = [];
  for (const naam of rij.slice(0, maxBekijken)) {
    await wacht(opties.pauze ?? 700);
    bekeken[naam] = vandaag;
    const url = `https://${naam}.recruitee.com/`;
    try {
      const jobs = await leesFeed({ soort: "recruitee", naam: opties.feedBasis ? opties.feedBasis(naam) : naam }, opties);
      const hier = jobs.filter((j) => j.vacature.landen.some((l) => /^be(l|lgi.*)?$/i.test(l)) || belgischePlaatsen(j.vacature.plaatsen.join(" ; ")).length);
      if (!hier.length) { bronnen.delete(url); continue; }
      if (!bronnen.has(url)) nieuw.push(naam);
      bronnen.set(url, { naam: hier[0].vacature.bedrijf || naam, url, gevonden: bronnen.get(url)?.gevonden || vandaag, streng: true });
    } catch { /* geen open lijst: overslaan */ }
  }
  return { stand: { bijgewerkt: vandaag, index, bekeken, bronnen: [...bronnen.values()].sort((a, b) => a.naam.localeCompare(b.naam)) }, verslag: { index, paginas, namen: namen.size, kandidaten: rij.length, bekeken: Math.min(rij.length, maxBekijken), nieuw } };
}
