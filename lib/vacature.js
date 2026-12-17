// Veel vacaturesites zetten de gegevens van een vacature onzichtbaar in de
// pagina, in een vaste vorm (schema.org JobPosting). Google gebruikt dat ook.
// Hier halen we die gegevens eruit en zetten we ze om naar gewone velden.
import { naarMarkdown } from "./pagina.js";

const CONTRACT = {
  FULL_TIME: "voltijds", PART_TIME: "deeltijds", CONTRACTOR: "freelance", TEMPORARY: "tijdelijk",
  INTERN: "stage", INTERNSHIP: "stage", VOLUNTEER: "vrijwilliger", PER_DIEM: "per dag", FREELANCE: "freelance",
  PERMANENT: "vast", FULLTIME: "voltijds", PARTTIME: "deeltijds", OTHER: null,
};
function contracten(x) {
  const uit = lijst(x).flatMap((t) => String(t).split(",")).map((t) => kort(t)).filter(Boolean).flatMap((t) => {
    const code = t.toUpperCase().replace(/[\s-]+/g, "_");
    if (code in CONTRACT) return [CONTRACT[code]];
    const delen = code.split("_").map((d) => CONTRACT[d]);
    return delen.length > 1 && delen.every(Boolean) ? delen : [t];
  });
  return [...new Set(uit.filter(Boolean))];
}
const LOON_PER = { HOUR: "uur", DAY: "dag", WEEK: "week", MONTH: "maand", YEAR: "jaar" };

const lijst = (x) => (Array.isArray(x) ? x : x == null ? [] : [x]);

function ontsnap(tekst) {
  return tekst.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#0?39;|&apos;/g, "'").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&");
}

function kort(x) {
  if (x == null || typeof x === "object") return null;
  const t = ontsnap(String(x)).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
  return t || null;
}

function leesJson(tekst) {
  const schoon = tekst.trim().replace(/^<!--|-->$/g, "").replace(/^\/\/<!\[CDATA\[|\/\/\]\]>$/g, "").replace(/;\s*$/, "");
  for (const poging of [schoon, schoon.replace(/[\u0000-\u001f]+/g, " ")]) {
    try { return JSON.parse(poging); } catch { /* volgende poging */ }
  }
  return null;
}

function* alleObjecten(x, diepte = 0) {
  if (!x || typeof x !== "object" || diepte > 6) return;
  if (Array.isArray(x)) { for (const y of x) yield* alleObjecten(y, diepte + 1); return; }
  yield x;
  for (const k of ["@graph", "mainEntity", "mainEntityOfPage", "itemListElement", "item"]) yield* alleObjecten(x[k], diepte + 1);
}

export function gestructureerdeGegevens(document) {
  const uit = [];
  for (const s of document.querySelectorAll('script[type*="ld+json"]')) {
    const json = leesJson(s.textContent || "");
    if (json) uit.push(...alleObjecten(json));
  }
  return uit;
}

const isSoort = (o, soort) => lijst(o["@type"]).some((t) => String(t).replace(/^.*[/#:]/, "") === soort);

function plaatsen(x) {
  const uit = [];
  for (const p of lijst(x)) {
    if (typeof p === "string") { uit.push(kort(p)); continue; }
    const adressen = lijst(p?.address ?? p);
    for (const a of adressen) {
      if (typeof a === "string") uit.push(kort(a));
      else uit.push([kort(a?.postalCode), kort(a?.addressLocality) || kort(a?.addressRegion)].filter(Boolean).join(" ") || kort(p?.name));
    }
  }
  return [...new Set(uit.filter((p) => p && !/^(n\/?a|-|null|undefined)$/i.test(p)))];
}

function landen(x) {
  const uit = lijst(x).flatMap((p) => lijst(p?.address ?? p)).map((a) => (typeof a === "object" ? a?.addressCountry : null)).map((l) => kort(typeof l === "object" ? l?.name : l));
  return [...new Set(uit.filter((l) => l && !/^n\/?a$/i.test(l)))];
}

function loon(x) {
  for (const b of lijst(x)) {
    if (typeof b !== "object") { const t = kort(b); if (t) return t; continue; }
    const v = typeof b.value === "object" && b.value ? b.value : b;
    const van = Number(v.minValue ?? b.minValue), tot = Number(v.maxValue ?? b.maxValue), vast = Number(typeof v.value === "object" ? NaN : v.value);
    const munt = kort(b.currency ?? v.currency) || "EUR";
    const per = LOON_PER[String(v.unitText ?? b.unitText ?? "").toUpperCase()];
    const bedrag = van > 0 && tot > 0 && van !== tot ? `${van} tot ${tot}` : van > 0 ? `${tot === van ? "" : "vanaf "}${van}` : tot > 0 ? `tot ${tot}` : vast > 0 ? `${vast}` : null;
    if (bedrag) return `${bedrag} ${munt}${per ? ` per ${per}` : ""}`;
  }
  return null;
}

function datum(x) {
  const t = kort(x);
  if (!t) return null;
  const iso = /^\d{4}-\d{2}-\d{2}/.exec(t);
  if (iso) return iso[0];
  const d = new Date(t);
  return Number.isNaN(d.getTime()) ? null : d.toISOString().slice(0, 10);
}

// Wanneer is de pagina zelf gemaakt en aangepast? Handig voor vacatures zonder datum.
export function paginaDatums(doc, gegevens) {
  const meta = (n) => datum(doc.querySelector(`meta[property="${n}"],meta[name="${n}"],meta[itemprop="${n}"]`)?.getAttribute("content"));
  const p = gegevens.find((o) => (isSoort(o, "WebPage") || isSoort(o, "ItemPage")) && (o.datePublished || o.dateModified));
  const gemaakt = meta("article:published_time") || datum(p?.datePublished), aangepast = meta("article:modified_time") || datum(p?.dateModified);
  return gemaakt || aangepast ? { gemaakt, aangepast } : null;
}

export function vindVacature(gegevens, nu = new Date()) {
  const jobs = gegevens.filter((o) => isSoort(o, "JobPosting"));
  // Sommige sites herhalen één vacature per plaats. Verschillende functies
  // samen zijn een lijst, en dan geven we niets terug.
  if (!jobs.length || new Set(jobs.map((j) => kort(j.title) || kort(j.name))).size > 1) return null;
  const v = jobs[0], waar = jobs.flatMap((j) => lijst(j.jobLocation));
  const werkgever = lijst(v.hiringOrganization)[0];
  let html = typeof v.description === "string" ? v.description : "";
  if (!/<[a-z]/i.test(html) && /&lt;[a-z]/i.test(html)) html = ontsnap(html);
  const deadline = datum(v.validThrough);
  return {
    functie: kort(v.title) || kort(v.name),
    bedrijf: typeof werkgever === "object" ? kort(werkgever?.name) : kort(werkgever),
    plaatsen: plaatsen(waar),
    landen: landen(waar),
    thuiswerk: String(v.jobLocationType || "").toUpperCase() === "TELECOMMUTE",
    contract: contracten(v.employmentType),
    loon: loon(v.baseSalary ?? v.estimatedSalary),
    geplaatst: datum(v.datePosted),
    deadline,
    verlopen: deadline ? deadline < nu.toISOString().slice(0, 10) : false,
    beschrijving: html ? naarMarkdown(/<[a-z]/i.test(html) ? html : html.split(/\n{2,}/).map((p) => `<p>${p}</p>`).join("")) : null,
  };
}
