// Zoekt zelf nieuwe Belgische werkgevers en hun jobpagina.
//
// Wikidata is een vrije, openbare databank. Daar staan duizenden Belgische
// bedrijven, ziekenhuizen, scholen en musea in, met hun website, plaats en
// sector. We bezoeken de startpagina en zoeken de link naar hun vacatures.
// Lukt dat niet omdat de site robots weigert, dan houden we het bedrijf toch
// bij: Kern kan de gebruiker dan aanraden om zelf te gaan kijken.
// Wie al bekeken is, slaan we drie maanden over, dus elke ronde gaat verder.
import { haalOp } from "./ophalen.js";
import { haalPagina } from "./lezer.js";
import { maakDocument } from "./pagina.js";
import { vindFeed } from "./feeds.js";

const WIKIDATA = "https://query.wikidata.org/sparql";
const WACHTTIJD = 90 * 24 * 60 * 60 * 1000;
const TEGELIJK = 6;
// bedrijf, onderneming, vennootschap, beursgenoteerd, privébedrijf, ziekenhuis, universiteit,
// hogeschool, museum, vzw, onderzoeksinstelling, overheidsdienst, softwarebedrijf, bank, winkelketen,
// supermarktketen, uitgeverij, brouwerij, gamestudio, kliniek, openbare universiteit
const SOORTEN = "Q4830453 Q6881511 Q783794 Q891723 Q1589009 Q16917 Q3918 Q38723 Q33506 Q163740 Q31855 Q327333 Q1058914 Q22687 Q507619 Q18043413 Q2085381 Q131734 Q210167 Q1774898 Q875538".split(" ").map((q) => `wd:${q}`).join(" ");
const VRAAG = `SELECT ?c ?naam ?site (SAMPLE(?p) AS ?plaats) (GROUP_CONCAT(DISTINCT ?s; separator="|") AS ?sectoren) (GROUP_CONCAT(DISTINCT ?st; separator="|") AS ?soorten) (MAX(?n) AS ?bekend) WHERE {
  VALUES ?soort { ${SOORTEN} }
  ?c wdt:P31 ?soort; wdt:P17 wd:Q31; wdt:P856 ?site; wikibase:sitelinks ?n.
  FILTER NOT EXISTS { ?c wdt:P576 [] }
  ?c rdfs:label ?naam. FILTER(LANG(?naam) = "nl")
  OPTIONAL { ?soort rdfs:label ?st. FILTER(LANG(?st) = "nl") }
  OPTIONAL { ?c wdt:P159 [ rdfs:label ?p ]. FILTER(LANG(?p) = "nl") }
  OPTIONAL { ?c wdt:P452 [ rdfs:label ?s ]. FILTER(LANG(?s) = "nl") }
} GROUP BY ?c ?naam ?site ORDER BY DESC(?bekend) LIMIT 4000`;

const JOBWOORD = /^(onze |alle |bekijk (onze |alle )?|our |nos )?(open )?(jobs?|vacatures?|vacancies|careers?|carri[eè]res?|werken (bij|voor|in)|jobs? (en|&|bij|at|chez)|offres d.emploi|emplois?|travailler (chez|à)|recrutement|join (us|our team|the team)|work (with|for|at) |kom werken|word collega|solliciteren)/i;
const JOBADRES = /(^|[/.])(jobs?|vacatures?|vacancies|careers?|carrieres?|werkenbij|werken-bij|emplois?|recrutement)([/.-]|$)/i;
const NIET = /linkedin|facebook|indeed|vdab|actiris|leforem|stepstone|instagram|youtube/i;
const wacht = (ms) => new Promise((ok) => setTimeout(ok, ms));

export async function haalWerkgevers(opties = {}) {
  const url = `${opties.wikidata || WIKIDATA}?format=json&query=${encodeURIComponent(VRAAG)}`;
  for (let i = 1; ; i++) {
    const a = await haalOp(new URL(url), { maxTijd: 70_000, maxBytes: 20 * 1024 * 1024, ...opties, accept: "application/sparql-results+json" }).catch((f) => ({ status: f.code }));
    if (a.status === 200) {
      const gezien = new Set();
      return JSON.parse(a.tekst).results.bindings.map((b) => ({ naam: b.naam.value, site: b.site.value, plaats: b.plaats?.value || null, sectoren: [...new Set(`${b.sectoren?.value || ""}|${b.soorten?.value || ""}`.split("|").filter((s) => s && !/^(bedrijf|onderneming|organisatie|vennootschap|beursgenoteerd|privaat|besloten|naamloze)/i.test(s)))].slice(0, 5) }))
        .filter((w) => /^https?:/.test(w.site) && !gezien.has(w.naam.toLowerCase()) && gezien.add(w.naam.toLowerCase()));
    }
    if (i >= 3) throw new Error(`Wikidata antwoordt niet (${a.status})`);
    await wacht((opties.pauze ?? 5000) * i * 2);
  }
}

// Zoekt op een startpagina de link naar de vacatures.
export function vindJobpagina(html, basis, behalve = new Set()) {
  let beste = null, hoogste = 0;
  for (const a of maakDocument(html).querySelectorAll("a[href]")) {
    let u;
    try { u = new URL(a.getAttribute("href"), basis); } catch { continue; }
    if (!/^https?:$/.test(u.protocol) || NIET.test(u.hostname) || /\.(pdf|docx?)$/i.test(u.pathname)) continue;
    const tekst = (a.textContent || a.getAttribute("title") || "").replace(/\s+/g, " ").trim();
    const punten = (tekst.length < 45 && JOBWOORD.test(tekst) ? 3 : 0) + (JOBADRES.test(u.hostname + u.pathname) ? 2 : 0) - Math.min(1, u.pathname.split("/").filter(Boolean).length / 10);
    u.hash = "";
    if ([...behalve].some((b) => b.replace(/\/$/, "") === u.href.replace(/\/$/, ""))) continue;
    if (punten > hoogste && punten >= 1.5) { hoogste = punten; beste = u.href; }
  }
  return beste;
}

export async function ontdek(stand = { bekeken: {}, bronnen: [] }, bekend = [], { maxBekijken = 800, ...opties } = {}) {
  const nu = Date.now(), vandaag = new Date(nu).toISOString().slice(0, 10);
  const kaal = (u) => new URL(u).hostname.toLowerCase().replace(/^www\./, "");
  const werkgevers = await haalWerkgevers(opties);
  const namen = new Set(bekend.map((b) => b.naam.toLowerCase())), sites = new Set(bekend.map((b) => kaal(b.url)));
  const bekeken = { ...stand.bekeken }, bronnen = new Map(stand.bronnen.map((b) => [b.naam, b]));
  const rij = werkgevers.filter((w) => !namen.has(w.naam.toLowerCase()) && !sites.has(kaal(w.site)) && !(nu - Date.parse(bekeken[w.naam] || 0) < WACHTTIJD)).slice(0, maxBekijken);
  const verslag = { werkgevers: werkgevers.length, bekeken: rij.length, jobpagina: 0, dicht: 0, zonder: 0 };
  const werker = async () => {
    while (rij.length) {
      const w = rij.shift();
      bekeken[w.naam] = vandaag;
      const bron = (url, extra) => bronnen.set(w.naam, { naam: w.naam, url, plaats: w.plaats || undefined, sectoren: w.sectoren.length ? w.sectoren : undefined, gevonden: bronnen.get(w.naam)?.gevonden || vandaag, ontdekt: true, ...extra });
      try {
        const start = await haalPagina(new URL(w.site), { ...opties, bulk: true, maxTijd: 10_000 });
        const feed = vindFeed(start.tekst.match(/https?:[^"'\s]*(recruitee|greenhouse|lever|ashbyhq|workable|breezy)[^"'\s]*/gi)?.join("\n") || "", "https://geen.be/");
        const url = vindJobpagina(start.tekst, start.url);
        if (url || feed) { bron(url || start.url, feed && feed.naam !== "https://geen.be" ? { feed } : {}); verslag.jobpagina++; } else { bronnen.delete(w.naam); verslag.zonder++; }
      } catch (fout) {
        // Alleen wie ons weigert houden we bij. Een dode site raden we niet aan.
        if (["niet_toegelaten", "site_weigert"].includes(fout.code)) { bron(w.site, { dicht: true }); verslag.dicht++; } else { bronnen.delete(w.naam); verslag.zonder++; }
      }
    }
  };
  await Promise.all(Array.from({ length: TEGELIJK }, werker));
  return { stand: { bijgewerkt: vandaag, bekeken, bronnen: [...bronnen.values()].sort((a, b) => a.naam.localeCompare(b.naam)) }, verslag };
}
