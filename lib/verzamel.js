// Verzamelt vacatures van alle bronnen in data/bronnen.json in één eigen lijst.
// Kern zoekt daarna in die lijst. Meer gebruikers kost dus geen extra bezoeken
// aan andere sites. We bewaren de gegevens, een kort stukje en de link; de
// volledige tekst lezen we pas als iemand de vacature opent.
import { haalPagina, leesPagina } from "./lezer.js";
import { vindFeed, leesFeed } from "./feeds.js";
import { vindJobpagina } from "./ontdek.js";
import { controleerAdres } from "./ophalen.js";
import { maakDocument } from "./pagina.js";
import { gestructureerdeGegevens } from "./vacature.js";
import { beoordeel, beoordeelPagina, MAX_DAGEN } from "./versheid.js";
import { simpel, isInBelgie, belgischePlaatsen, buitenlands, plaatsUitTekst } from "./plaats.js";

const MAX_PER_BRON = 60;
const BRONNEN_TEGELIJK = 8;
const BEWAAR_BIJ_STORING = 7 * 24 * 60 * 60 * 1000;
const VACATUREPAD = /(^|\/)(vacatures?|vacanc(y|ies)|jobs?|greenhouse-jobs|offres?|emplois?|careers?|positions?|openings?|opportunit(?:y|ies)|jobdetails?|job-details?|o)(\/|-(?=[a-z]))/i;
const GEEN_VACATURE = /(spontaneous|spontane|open-sollicitatie|open-application|privacy|cookie|alert|login|faq|frequently-asked|veelgestelde|tenders?\b|aanbesteding|(available|all|open|current)-(jobs|vacancies|positions)|professional-areas|testimonial|getuigenis|newsletter|nieuwsbrief|events?\/|-day$|internships?$|stages?$|benefits|diversity|how-we-hire|selectieprocedure|sollicitatietips|waarom-(kiezen|werken)|why-(work|join|choose)|pourquoi-|\/c\/new$|\/tag\/|\/category\/|\/page\/)/i;
const SIGNALEN = [/sollicit|apply|postuler|solliciteer/i, /jouw profiel|je profiel|your profile|about you|wie ben (jij|je)|wie zoeken we|wat breng (je|jij) mee|requirements|ton profil|votre profil|who are you/i, /wij bieden|wat bieden|we bieden|we offer|what we offer|ons aanbod|nous offrons|wat krijg je|why join|waarom (kiezen|werken|\w+$)/im, /takenpakket|jouw taken|wat ga je doen|verantwoordelijkheden|responsibilities|what (will )?you(.ll)? do|your role|about the role|jouw rol|jouw functie|over je missie|tes missions/i, /contract (van )?onbepaalde duur|vast contract|permanent contract|\bcdi\b/i];
const NIETSZEGGEND = /^(jobs?|job (ad|description|offer)|careers?|vacatures?|vacature(bericht|tekst)|vacancy|vacancies|offres?( d.emploi)?|werken bij.*)\W*$|^(waarom|why|pourquoi)\b.*\?$/i;
const wacht = (ms) => new Promise((ok) => setTimeout(ok, ms));
const kaal = (h) => h.toLowerCase().replace(/^www\./, "");

export function vacatureLinks(html, basis) {
  const start = new URL(basis), doc = maakDocument(html), uit = new Set();
  const bekijk = (adres, tekst = "") => {
    let u;
    try { u = new URL(adres, start); } catch { return; }
    u.hash = "";
    if (!/(job|vac|req|offer|position)[a-z_-]*=\w+|[?&]id=\d+/i.test(u.search)) u.search = "";
    if (!/^https?:$/.test(u.protocol) || kaal(u.hostname) !== kaal(start.hostname)) return;
    const pad = u.pathname.replace(/\/+$/, "");
    if (!pad || pad === start.pathname.replace(/\/+$/, "") || GEEN_VACATURE.test(u.pathname) || /\.(docx?|jpe?g|png)$/i.test(pad)) return;
    // Een pdf telt mee als de link of de naam zegt dat het een vacature is.
    if (/\.pdf$/i.test(pad)) { if (/vacature|vacancy|functie|job|offre/i.test(decodeURI(pad.split("/").pop()) + " " + tekst) && !/privacy|reglement|brochure/i.test(pad + tekst)) uit.add(u.href); return; }
    const m = VACATUREPAD.exec(pad);
    if (!m || (pad.slice(m.index + m[0].length).length < 4 && !u.search)) return;
    uit.add(u.href);
  };
  for (const o of gestructureerdeGegevens(doc)) if (typeof o.url === "string" && /ListItem|JobPosting/.test(String(o["@type"]))) bekijk(o.url);
  for (const a of doc.querySelectorAll("a[href]")) bekijk(a.getAttribute("href"), a.textContent);
  return [...uit].slice(0, MAX_PER_BRON);
}

// Kies de titel die het best bij het adres past, zonder de naam van het bedrijf.
export function vindFunctie(pagina, bron) {
  const slot = new URL(pagina.url).pathname.split("/").filter(Boolean).pop()?.replace(/\.pdf$/i, "") || "";
  const slotWoorden = simpel(slot.replace(/([a-z])([A-Z])/g, "$1 $2")).split(/[^a-z0-9]+/).filter((w) => w.length > 2);
  const naam = simpel(bron.naam);
  let beste = null, hoogste = 0;
  for (const titel of pagina.titels || [pagina.titel]) {
    const schoon = titel.split(/\s*[|·]\s*|\s+[–—-]\s+/).filter((d) => d && !simpel(d).startsWith(naam) && !NIETSZEGGEND.test(d)).join(" - ").trim();
    const punten = schoon.length > 100 ? 0 : slotWoorden.filter((w) => simpel(schoon).includes(w)).length / Math.max(1, schoon.split(/\s+/).length / 8);
    if (schoon && punten > hoogste) { beste = schoon; hoogste = punten; }
  }
  // Bij een pdf breekt een titel soms over twee regels. Staat de naam van het
  // bestand letterlijk in de tekst, dan is dat de volledige titel.
  if (pagina.pdf && (beste || "").split(/\s+/).length < 2) {
    const woorden = slot.split(/[^\p{L}\p{N}]+/u).filter(Boolean), tekst = pagina.tekst.replace(/[^\p{L}\p{N}]+/gu, " ");
    for (let n = Math.min(8, woorden.length); n > 1; n--) for (let i = 0; i + n <= woorden.length; i++) {
      const m = new RegExp(`(?<![\\p{L}\\p{N}])${woorden.slice(i, i + n).join(" ")}(?![\\p{L}\\p{N}])`, "iu").exec(tekst);
      if (m) return m[0][0].toUpperCase() + m[0].slice(1);
    }
  }
  if (beste) return beste;
  // Het adres zegt soms iets anders dan de titel, dan nemen we de eerste echte titel.
  return (pagina.titels || []).map((t) => t.split(/\s*[|·]\s*/).find((d) => d && !simpel(d).startsWith(naam) && !NIETSZEGGEND.test(d))).find(Boolean) || null;
}

// Geeft een rij voor de lijst, of een reden waarom de pagina niet meetelt.
export function naarRij(pagina, bron, nu) {
  let v = pagina.vacature, zeker = true;
  if (!v) {
    // Kleine bedrijven zetten geen vaste gegevens op hun pagina. Dan moet de
    // tekst zelf duidelijk op een vacature lijken.
    if (SIGNALEN.filter((s) => s.test(pagina.inhoudTekst || pagina.tekst)).length < (bron.ontdekt ? 3 : 2)) return "geen_vacature";
    const functie = vindFunctie(pagina, bron);
    if (!functie) return "geen_vacature";
    const plaatsen = plaatsUitTekst(functie, pagina.inhoudTekst || pagina.tekst, new URL(pagina.url).pathname.split("/").filter(Boolean).pop());
    if (!plaatsen) return "buitenland";
    v = { functie, bedrijf: null, plaatsen, landen: [], thuiswerk: false, contract: [], loon: null, geplaatst: null, deadline: null, verlopen: false, beschrijving: pagina.tekst };
    zeker = plaatsen.length > 0;
  } else if (!isInBelgie(v) || (pagina.uitFeed && !v.landen.length && v.plaatsen.length && !v.thuiswerk && !belgischePlaatsen(v.plaatsen.join(" ; ")).length)) return "buitenland";
  if (!v.plaatsen.length && buitenlands(bron.plaats || "")) return "buitenland";
  if (!v.functie) return "geen_vacature";
  // Open sollicitaties en vrijwilligerswerk zijn geen job die openstaat.
  v.functie = v.functie.replace(/^(vacature|vacancy|offre d.emploi)\s*[:–-]?\s+(?=\S{3})/i, "").replace(/^\p{Ll}/u, (l) => l.toUpperCase());
  const titel = simpel(v.functie);
  if (/spontan|spontaan|open[ -](sollicitatie|application)|unsolicited/.test(titel)) return "geen_vacature";
  if (/\b(vrijwilligers?|vrijwilligerswerk|benevoles?|benevolat|volunteers?)\b/.test(titel) && !/coordin|manag|verantwoord|medewerker|begeleid|responsable|beheer|consulent|officer/.test(titel)) return "geen_vacature";
  const oordeel = beoordeelPagina(pagina, v, new Date(nu));
  if (oordeel.reden) return oordeel.reden;
  v = { ...v, ...oordeel };
  // Alleen "België" is nog geen plaats waar je op kan zoeken.
  if (!v.plaatsen.some((p) => simpel(p) !== "belgie")) zeker = false;
  const { beschrijving, verlopen, landen, ...velden } = v;
  const tekst = (beschrijving || pagina.tekst).replace(/[#*_>\\]/g, "").replace(/\[([^\]]*)\]\([^)]*\)/g, "$1").replace(/\s+/g, " ").trim();
  return {
    url: pagina.url, ...velden,
    bedrijf: v.bedrijf || bron.naam,
    // Staat er geen plaats bij de vacature, dan vermelden we waar het bedrijf zit.
    plaatsBedrijf: zeker ? null : bron.plaats || null,
    taal: pagina.taal?.slice(0, 2).toLowerCase() || null,
    kort: tekst.length > 300 ? tekst.slice(0, 300).replace(/\s+\S*$/, "") + "..." : tekst,
    bron: bron.naam, gezien: nu,
  };
}

async function leesBron(bron, opties, nu) {
  const rijen = [], overgeslagen = {}, weg = [];
  let fouten = 0;
  const bewaar = (pagina) => {
    const rij = naarRij(pagina, bron, nu);
    if (typeof rij === "string") { overgeslagen[rij] = (overgeslagen[rij] || 0) + 1; weg.push({ url: pagina.url, reden: rij }); }
    else rijen.push(rij);
  };
  // Eerst de open lijst van het wervingssysteem. Die is volledig.
  const probeerFeed = async (pagina) => {
    const feed = pagina.feed || vindFeed(pagina.tekst, pagina.url, pagina.kaders);
    if (!feed) return null;
    try {
      const jobs = await leesFeed(feed, opties);
      for (const j of jobs) bewaar({ url: j.url, vacature: j.vacature, tekst: j.vacature.beschrijving || "", taal: null, uitFeed: true });
      return { rijen, weg, links: jobs.length, fouten, overgeslagen, via: feed.soort };
    } catch { return null; }
  };

  // Kennen we het systeem al, dan hoeven we de jobpagina zelf niet te openen.
  const gekend = bron.feed || vindFeed("", bron.url);
  if (gekend) { const snel = await probeerFeed({ feed: gekend }); if (snel) return snel; }
  let pagina = await haalPagina(controleerAdres(bron.url), { ...opties, bulk: true }), via = "pagina";
  const uitFeed = await probeerFeed(pagina);
  if (uitFeed) return uitFeed;
  const gezien = new Set(), gelezen = new Set();
  const leesLinks = async () => {
    const links = vacatureLinks(pagina.tekst, pagina.url).filter((u) => !gelezen.has(u) && !gezien.has(u));
    for (const url of bron.ontdekt ? links.slice(0, 30) : links) {
      gelezen.add(url);
      await wacht(opties.pauze ?? 600); // rustig aan, één pagina tegelijk per site
      try {
        bewaar(await leesPagina(new URL(url), { ...opties, browser: opties.browser || null, bulk: true }, true));
      } catch (fout) {
        fouten++;
        // Een storing is geen bewijs dat de vacature weg is. Een 404 wel.
        if (fout.code !== "niet_gevonden") weg.push({ url, reden: "even_onbereikbaar" });
      }
    }
    return links.length;
  };
  for (let klik = 0; klik < 2; klik++) {
    gezien.add(pagina.url);
    const aantal = await leesLinks();
    if (rijen.length) break;
    // Geen enkele link? Dan vult de site zijn lijst misschien pas met JavaScript.
    if (!aantal && opties.browser) {
      try {
        pagina = await opties.browser.haal(pagina.url, { bulk: true });
        via = "browser";
        const nogEens = await probeerFeed(pagina);
        if (nogEens) return nogEens;
        await leesLinks();
        if (rijen.length) break;
      } catch { fouten++; }
    }
    // Of de jobs staan één klik verder ("Bekijk onze vacatures").
    const verder = klik ? null : vindJobpagina(pagina.tekst, pagina.url, gezien);
    if (!verder) break;
    try {
      await wacht(opties.pauze ?? 600);
      pagina = await haalPagina(new URL(verder), { ...opties, bulk: true });
      via = "pagina";
      const nogEens = await probeerFeed(pagina);
      if (nogEens) return nogEens;
    } catch { fouten++; break; }
  }
  return { rijen, weg, links: gelezen.size, fouten, overgeslagen, via };
}

export async function verzamel(bronnen, vorige = { vacatures: [] }, opties = {}) {
  const nu = new Date().toISOString(), verslag = [], redenen = new Map(), alles = [], rij = [...bronnen];
  const nogGoed = (v) => !beoordeel({ geplaatst: v.geplaatst, deadline: v.deadline }, new Date(nu)).reden && Date.now() - Date.parse(v.gezien) < BEWAAR_BIJ_STORING;
  const werker = async () => {
    while (rij.length) {
      const bron = rij.shift();
      if (bron.dicht) { verslag.push({ naam: bron.naam, status: "niet_toegelaten", links: 0, vacatures: 0, fouten: 0 }); continue; }
      try {
        const { rijen, weg, links, fouten, overgeslagen, via } = await leesBron(bron, opties, nu);
        alles.push(...rijen);
        for (const w of weg) redenen.set(w.url, w.reden);
        // Had dit bedrijf jobs en zien we er nu geen enkele, op minder links dan er
        // jobs waren? Dan hapert de site waarschijnlijk. Voor het tonen kijken we
        // elke vacature toch nog na.
        const had = (vorige.vacatures || []).filter((v) => v.bron === bron.naam);
        if (!rijen.length && links < had.length) for (const v of had) if (!redenen.has(v.url)) redenen.set(v.url, "even_onbereikbaar");
        verslag.push({ naam: bron.naam, status: "ok", via, links, vacatures: rijen.length, fouten, ...overgeslagen });
      } catch (fout) {
        // Site even onbereikbaar: wat we al hadden blijft nog een week staan.
        const oud = vorige.vacatures.filter((v) => v.bron === bron.naam && nogGoed(v));
        alles.push(...oud);
        verslag.push({ naam: bron.naam, status: fout.code || "onbekend", links: 0, vacatures: oud.length, fouten: 1 });
      }
    }
  };
  await Promise.all(Array.from({ length: BRONNEN_TEGELIJK }, werker));
  // Lukte één pagina even niet, dan blijft de vacature ook nog een week staan.
  const nuGelezen = new Set(alles.map((v) => v.url));
  for (const v of vorige.vacatures || []) if (redenen.get(v.url) === "even_onbereikbaar" && !nuGelezen.has(v.url) && nogGoed(v)) alles.push(v);
  // Zonder datum telt hoelang wij ze al zien staan.
  const eerst = new Map((vorige.vacatures || []).map((v) => [v.url, v.eerstGezien]));
  const teLang = (v) => !v.geplaatst && !v.deadline && eerst.get(v.url) && Date.parse(nu) - Date.parse(eerst.get(v.url)) > MAX_DAGEN * 86400000;
  const uniek = [...new Map(alles.filter((v) => !teLang(v)).map((v) => [v.url, v])).values()].sort((a, b) => a.bron.localeCompare(b.bron) || a.functie.localeCompare(b.functie));
  // Wat stond er vorige keer nog in, en waarom nu niet meer?
  const nog = new Set(uniek.map((v) => v.url));
  opties.verdwenen?.((vorige.vacatures || []).filter((v) => !nog.has(v.url)).map((v) => ({ bron: v.bron, functie: v.functie, reden: redenen.get(v.url) || "niet_meer_op_de_site", url: v.url })));
  return { bijgewerkt: nu, vacatures: uniek, bronnen: verslag.sort((a, b) => a.naam.localeCompare(b.naam)) };
}
