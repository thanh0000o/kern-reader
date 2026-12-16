// Verzamelt vacatures van alle bronnen in data/bronnen.json in één eigen lijst.
// Kern zoekt daarna in die lijst. Meer gebruikers kost dus geen extra bezoeken
// aan andere sites. We bewaren de gegevens, een kort stukje en de link; de
// volledige tekst lezen we pas als iemand de vacature opent.
import { haalPagina, verwerkPagina } from "./lezer.js";
import { controleerAdres } from "./ophalen.js";
import { maakDocument } from "./pagina.js";
import { gestructureerdeGegevens } from "./vacature.js";

const MAX_PER_BRON = 40;
const BRONNEN_TEGELIJK = 5;
const BEWAAR_BIJ_STORING = 7 * 24 * 60 * 60 * 1000;
const VACATUREPAD = /(^|\/)(vacatures?|vacanc(y|ies)|jobs?|greenhouse-jobs|offres?|emplois?|careers?|o)(\/|-(?=[a-z]))/i;
const GEEN_VACATURE = /(spontaneous|spontane|open-sollicitatie|open-application|privacy|cookie|alert|login|faq|\/c\/new$|\/tag\/|\/category\/|\/page\/)/i;
const SIGNALEN = [/sollicit|apply|postuler|solliciteer/i, /jouw profiel|je profiel|your profile|about you|wie ben jij|wie zoeken we|requirements|ton profil|votre profil/i, /wij bieden|wat bieden|we bieden|we offer|what we offer|ons aanbod|nous offrons/i, /takenpakket|jouw taken|wat ga je doen|verantwoordelijkheden|responsibilities|what you.ll do|your role|jouw rol|tes missions/i];
const wacht = (ms) => new Promise((ok) => setTimeout(ok, ms));
const kaal = (h) => h.toLowerCase().replace(/^www\./, "");

export function vacatureLinks(html, basis) {
  const start = new URL(basis), doc = maakDocument(html), uit = new Set();
  const bekijk = (adres) => {
    let u;
    try { u = new URL(adres, start); } catch { return; }
    u.hash = ""; u.search = "";
    if (!/^https?:$/.test(u.protocol) || kaal(u.hostname) !== kaal(start.hostname)) return;
    const pad = u.pathname.replace(/\/+$/, "");
    if (!pad || pad === start.pathname.replace(/\/+$/, "") || GEEN_VACATURE.test(u.pathname) || /\.(pdf|docx?|jpe?g|png)$/i.test(pad)) return;
    const m = VACATUREPAD.exec(pad);
    if (!m || pad.slice(m.index + m[0].length).length < 4) return;
    uit.add(u.href);
  };
  for (const o of gestructureerdeGegevens(doc)) if (typeof o.url === "string" && /ListItem|JobPosting/.test(String(o["@type"]))) bekijk(o.url);
  for (const a of doc.querySelectorAll("a[href]")) bekijk(a.getAttribute("href"));
  return [...uit].slice(0, MAX_PER_BRON);
}

function naarRij(pagina, bron, nu) {
  let v = pagina.vacature;
  if (!v) {
    // Kleine bedrijven zetten geen vaste gegevens op hun pagina. Dan moet de
    // tekst zelf duidelijk op een vacature lijken.
    if (SIGNALEN.filter((s) => s.test(pagina.tekst)).length < 2 || !pagina.titel) return null;
    v = { functie: pagina.titel.split(/\s+[|–—·]\s+/)[0].trim(), bedrijf: null, plaatsen: [], thuiswerk: false, contract: [], loon: null, geplaatst: null, deadline: null, verlopen: false, beschrijving: pagina.tekst };
  }
  if (v.verlopen || !v.functie) return null;
  const { beschrijving, verlopen, ...velden } = v;
  const tekst = (beschrijving || pagina.tekst).replace(/[#*_>\\]/g, "").replace(/\[([^\]]*)\]\([^)]*\)/g, "$1").replace(/\s+/g, " ").trim();
  return {
    url: pagina.url, ...velden,
    bedrijf: v.bedrijf || bron.naam,
    plaatsen: v.plaatsen.length ? v.plaatsen : bron.plaats ? [bron.plaats] : [],
    taal: pagina.taal?.slice(0, 2).toLowerCase() || null,
    kort: tekst.length > 300 ? tekst.slice(0, 300).replace(/\s+\S*$/, "") + "..." : tekst,
    bron: bron.naam, gezien: nu,
  };
}

async function leesBron(bron, opties, nu) {
  const pagina = await haalPagina(controleerAdres(bron.url), { ...opties, bulk: true });
  const links = vacatureLinks(pagina.tekst, pagina.url);
  const rijen = [];
  let fouten = 0;
  for (const url of links) {
    await wacht(opties.pauze ?? 600); // rustig aan, één pagina tegelijk per site
    try {
      const a = await haalPagina(new URL(url), { ...opties, bulk: true });
      const rij = naarRij(verwerkPagina(a.tekst, a.url), bron, nu);
      if (rij) rijen.push(rij);
    } catch { fouten++; }
  }
  return { rijen, links: links.length, fouten };
}

export async function verzamel(bronnen, vorige = { vacatures: [] }, opties = {}) {
  const nu = new Date().toISOString(), verslag = [], alles = [], rij = [...bronnen];
  const werker = async () => {
    while (rij.length) {
      const bron = rij.shift();
      try {
        const { rijen, links, fouten } = await leesBron(bron, opties, nu);
        alles.push(...rijen);
        verslag.push({ naam: bron.naam, status: "ok", links, vacatures: rijen.length, fouten });
      } catch (fout) {
        // Site even onbereikbaar: wat we al hadden blijft nog een week staan.
        const oud = vorige.vacatures.filter((v) => v.bron === bron.naam && Date.now() - Date.parse(v.gezien) < BEWAAR_BIJ_STORING);
        alles.push(...oud);
        verslag.push({ naam: bron.naam, status: fout.code || "onbekend", links: 0, vacatures: oud.length, fouten: 1 });
      }
    }
  };
  await Promise.all(Array.from({ length: BRONNEN_TEGELIJK }, werker));
  const uniek = [...new Map(alles.map((v) => [v.url, v])).values()].sort((a, b) => a.bron.localeCompare(b.bron) || a.functie.localeCompare(b.functie));
  return { bijgewerkt: nu, vacatures: uniek, bronnen: verslag.sort((a, b) => a.naam.localeCompare(b.naam)) };
}
