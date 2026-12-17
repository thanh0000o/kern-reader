// De drie functies van Kern-lezer: één pagina lezen, links vinden, en
// meerdere pagina's van een site na elkaar lezen.
import { controleerAdres, haalOp } from "./ophalen.js";
import { controleerToegang, robotsVoor } from "./regels.js";
import { maakDocument, leesTekst } from "./pagina.js";
import { gestructureerdeGegevens, vindVacature, paginaDatums } from "./vacature.js";
import { isPdf, leesPdf } from "./pdf.js";
import { metBrowser, vindChrome } from "./browser.js";
import { LeesFout } from "./fout.js";

const MIN_TEKST = 200;
const MAX_LINKS = 500;
const MAX_PAGINAS = 25;
const TEGELIJK = 3;
const wacht = (ms) => new Promise((ok) => setTimeout(ok, ms));

export async function haalPagina(url, opties) {
  const antwoord = await haalOp(url, { ...opties, controle: (u) => controleerToegang(u, opties) });
  if (antwoord.status === 404 || antwoord.status === 410) {
    throw new LeesFout("niet_gevonden", "Deze pagina bestaat niet meer. Misschien is de vacature al weg.", 404);
  }
  if ([401, 403, 429].includes(antwoord.status)) {
    throw new LeesFout("site_weigert", "Deze site laat ons niet binnen. Plak de tekst van de vacature zelf.", 502);
  }
  if (antwoord.status >= 400) throw new LeesFout("site_fout", "De site geeft een fout terug.", 502);
  return antwoord;
}

// intern: geef ook de hulpvelden mee die alleen het verzamelen gebruikt.
export function verwerkPagina(html, url, intern = false) {
  const doc = maakDocument(html), gegevens = gestructureerdeGegevens(doc);
  const vacature = vindVacature(gegevens);
  const { titel, taal, omschrijving, tekst, ...hulp } = leesTekst(html, url);
  const beste = tekst.length >= MIN_TEKST ? tekst : vacature?.beschrijving || tekst;
  if (beste.length < MIN_TEKST) {
    throw new LeesFout("geen_tekst", "We vinden geen leesbare tekst op deze pagina. Plak de tekst van de vacature zelf.");
  }
  return { url, titel, taal, omschrijving, vacature, tekst: beste, ...(intern ? { ...hulp, datums: paginaDatums(doc, gegevens) } : {}) };
}

// Zet elk antwoord om naar dezelfde vorm, of het nu een webpagina of een pdf is.
export async function verwerkAntwoord(antwoord, intern = false) {
  if (isPdf(antwoord)) {
    const { titels, inhoudTekst, pdf, ...pagina } = await leesPdf(antwoord.buffer, antwoord.url);
    return intern ? { ...pagina, titels, inhoudTekst, pdf } : pagina;
  }
  if (antwoord.contentType && !/html|text\/plain/i.test(antwoord.contentType)) {
    throw new LeesFout("geen_webpagina", "Dit bestand kunnen we niet lezen. Plak de tekst van de vacature zelf.", 415);
  }
  return verwerkPagina(antwoord.tekst, antwoord.url, intern);
}

// Leest een pagina gewoon, en met de browser als er zonder JavaScript niets staat.
export async function leesPagina(url, opties = {}, intern = false) {
  const antwoord = await haalPagina(url, opties);
  try {
    return await verwerkAntwoord(antwoord, intern);
  } catch (fout) {
    if (fout.code !== "geen_tekst" || isPdf(antwoord)) throw fout;
    if (opties.browser) return verwerkPagina((await opties.browser.haal(antwoord.url, opties)).tekst, antwoord.url, intern);
    if (opties.browser === undefined && vindChrome()) return metBrowser(async (b) => verwerkPagina((await b.haal(antwoord.url, opties)).tekst, antwoord.url, intern), opties);
    throw fout;
  }
}

export async function lees(link, opties = {}) {
  return leesPagina(controleerAdres(link), opties);
}

// Een screenshot van een pagina, als png.
export async function foto(link, { volledig = false, ...opties } = {}) {
  const url = controleerAdres(link);
  return metBrowser((b) => b.foto(url, { volledig }), opties);
}

const isBestand = (pad) => /\.(docx?|xlsx?|pptx?|zip|jpe?g|png|gif|svg|webp|mp[34]|css|js|ico|woff2?)$/i.test(pad);

function zelfdeSite(a, b) {
  const kaal = (h) => h.toLowerCase().replace(/^www\./, "");
  return kaal(a.hostname) === kaal(b.hostname);
}

function maakVerzameling(start, zoek) {
  const woorden = String(zoek || "").toLowerCase().split(/[\s,]+/).filter(Boolean);
  const links = new Map();
  return {
    links,
    voegToe(adres, titel = null) {
      let u;
      try { u = new URL(adres, start); } catch { return; }
      if (!/^https?:$/.test(u.protocol) || !zelfdeSite(u, start) || isBestand(u.pathname)) return;
      u.hash = "";
      const sleutel = u.href.replace(/\/$/, "").toLowerCase();
      const t = titel?.replace(/\s+/g, " ").trim().slice(0, 200) || null;
      if (woorden.length && !woorden.every((w) => (u.href + " " + (t || "")).toLowerCase().includes(w))) return;
      const eerder = links.get(sleutel);
      if (!eerder) links.set(sleutel, { url: u.href, titel: t });
      else if (!eerder.titel && t) eerder.titel = t;
    },
  };
}

async function leesSitemaps(adressen, verzameling, opties, tot) {
  const rij = [...new Set(adressen)].slice(0, 5);
  const gezien = new Set();
  while (rij.length && gezien.size < 8 && verzameling.links.size < MAX_LINKS * 4 && Date.now() < tot) {
    const adres = rij.shift();
    if (gezien.has(adres)) continue;
    gezien.add(adres);
    try {
      const a = await haalOp(adres, { ...opties, controle: (u) => controleerToegang(u, opties), accept: "application/xml,text/xml,*/*;q=0.5", maxTijd: Math.min(8000, tot - Date.now()) });
      if (a.status !== 200) continue;
      const locs = [...a.tekst.matchAll(/<loc>\s*(?:<!\[CDATA\[)?\s*([^<\]]+?)\s*(?:\]\]>)?\s*<\/loc>/gi)].map((m) => m[1].replace(/&amp;/g, "&"));
      if (/<sitemapindex/i.test(a.tekst)) {
        // Sitemaps over vacatures eerst
        rij.push(...locs.sort((x, y) => /job|vacat|career/i.test(y) - /job|vacat|career/i.test(x)));
      } else for (const l of locs) verzameling.voegToe(l);
    } catch { /* sitemap overslaan */ }
  }
}

export async function links(link, { zoek = "", max = 100, ...opties } = {}) {
  const start = controleerAdres(link);
  const tot = Date.now() + 25_000;
  opties.bulk = true;
  const pagina = await haalPagina(start, opties);
  const basis = new URL(pagina.url);
  const verzameling = maakVerzameling(basis, zoek);
  const doc = maakDocument(pagina.tekst);
  for (const o of gestructureerdeGegevens(doc)) if (typeof o.url === "string" && /ListItem|JobPosting/.test(String(o["@type"]))) verzameling.voegToe(o.url, typeof o.name === "string" ? o.name : null);
  for (const a of doc.querySelectorAll("a[href]")) verzameling.voegToe(a.getAttribute("href"), a.textContent);
  const robots = await robotsVoor(basis, opties);
  await leesSitemaps([...robots.getSitemaps(), new URL("/sitemap.xml", basis).href], verzameling, opties, tot);
  const alle = [...verzameling.links.values()].filter((l) => robots.isAllowed(l.url, "KernLezer") !== false);
  const aantal = Math.min(Math.max(1, Number(max) || 100), MAX_LINKS);
  return { url: pagina.url, gevonden: alle.length, links: alle.slice(0, aantal) };
}

export async function site(link, { zoek = "", max = 10, pauze = 400, maxTijd = 50_000, ...opties } = {}) {
  const tot = Date.now() + maxTijd;
  const aantal = Math.min(Math.max(1, Number(max) || 10), MAX_PAGINAS);
  const lijst = await links(link, { ...opties, zoek, max: aantal });
  const gelezen = [], nietGelezen = [];
  const rij = [...lijst.links];
  const werker = async () => {
    while (rij.length) {
      const { url } = rij.shift();
      if (Date.now() > tot - 2000) { nietGelezen.push({ url, reden: "geen_tijd" }); continue; }
      try {
        const antwoord = await haalPagina(new URL(url), { ...opties, bulk: true, maxTijd: Math.min(12_000, tot - Date.now()) });
        gelezen.push(await verwerkAntwoord(antwoord));
      } catch (fout) {
        nietGelezen.push({ url, reden: fout.code || "onbekend" });
      }
      await wacht(pauze); // de site niet overbelasten
    }
  };
  await Promise.all(Array.from({ length: TEGELIJK }, werker));
  return { url: lijst.url, gevonden: lijst.gevonden, paginas: gelezen, nietGelezen };
}
