// Zoekt in de eigen lijst met vacatures (data/vacatures.json).
// Geen externe dienst, dus een zoekopdracht kost niets.
import { LeesFout } from "./fout.js";

const STOPWOORDEN = new Set(["de", "het", "een", "en", "of", "in", "bij", "voor", "met", "van", "als", "te", "the", "and", "for", "job", "jobs", "vacature", "vacatures"]);
// Plaatsnamen en functies worden in België in verschillende talen geschreven.
const ZELFDE = [
  ["brussel", "brussels", "bruxelles"], ["leuven", "louvain"], ["mechelen", "malines", "mechlin"], ["antwerpen", "antwerp", "anvers"], ["gent", "ghent", "gand"],
  ["projectcoordinator", "projectcoordinatie", "coordinator"], ["projectmanager", "projectleider", "projectmanagement"], ["ontwikkelaar", "developer"], ["ontwerper", "designer"],
  ["stage", "stagiair", "intern", "internship"], ["medewerker", "assistant", "assistent"], ["analist", "analyst"],
];

export const simpel = (t) => String(t ?? "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "")
  .replace(/\b(project|business|account|product|office|event)[\s-]+(?=(coordinator|coordinatie|manager|management|leider|analist)\b)/g, "$1");
const woordenVan = (t) => [...new Set(simpel(t).split(/[^a-z0-9+#]+/).filter((w) => w.length > 1 && !STOPWOORDEN.has(w)))];
const varianten = (w) => [...new Set([w, ...ZELFDE.filter((g) => g.includes(w)).flat()])];
const bevat = (tekst, w) => varianten(w).some((v) => tekst.includes(v));

// Dezelfde vacature staat vaak op meerdere sites, zeker bij interimkantoren.
export function zonderDubbels(vacatures) {
  const gezien = new Map();
  for (const v of vacatures) {
    const plaats = varianten(simpel(v.plaatsen?.[0]).replace(/\d+/g, "").trim()).sort()[0];
    const sleutel = [simpel(v.functie).replace(/\b(m|v|x|f|h|d|w)\b/g, ""), simpel(v.bedrijf), plaats].map((x) => x.replace(/[^a-z0-9]+/g, "")).join("|");
    const eerder = gezien.get(sleutel);
    if (eerder) eerder.ookOp.push(v.url);
    else gezien.set(sleutel, { ...v, ookOp: [] });
  }
  return [...gezien.values()];
}

export function zoek(lijst, { functie = "", plaats = "", max = 20 } = {}, nu = new Date()) {
  const wat = woordenVan(String(functie).slice(0, 200)), waar = woordenVan(String(plaats).slice(0, 100));
  if (!wat.length && !waar.length) throw new LeesFout("geen_zoekwoord", "Geef een functie, zoekwoord of plaats op.", 400);
  const vandaag = nu.toISOString().slice(0, 10), gevonden = [];
  for (const v of lijst.vacatures) {
    if (v.deadline && v.deadline < vandaag) continue;
    const titel = simpel(v.functie), rest = simpel([v.bedrijf, v.kort, ...(v.contract || [])].join(" "));
    const inPlaats = waar.length ? waar.some((w) => bevat(simpel(v.plaatsen.join(" ")), w)) : true;
    if (!inPlaats && !v.thuiswerk) continue;
    let punten = 0;
    for (const w of wat) punten += bevat(titel, w) ? 3 : bevat(rest, w) ? 1 : 0;
    if (wat.length && !punten) continue;
    const dagen = v.geplaatst ? (nu - new Date(v.geplaatst)) / 86400000 : 60;
    gevonden.push({ v, punten: punten + (inPlaats ? 0.5 : 0) + Math.max(0, 1 - dagen / 60) });
  }
  const vacatures = zonderDubbels(gevonden.sort((a, b) => b.punten - a.punten).map((g) => g.v));
  return { bijgewerkt: lijst.bijgewerkt, gevonden: vacatures.length, vacatures: vacatures.slice(0, Math.min(Math.max(1, Number(max) || 20), 100)) };
}
