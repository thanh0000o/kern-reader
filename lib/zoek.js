// Zoekt in de eigen lijst met vacatures (data/vacatures.json).
// Geen externe dienst, dus een zoekopdracht kost niets.
import { LeesFout } from "./fout.js";
import { beoordeel } from "./versheid.js";
import { simpel as zonderAccent, varianten as plaatsVarianten } from "./plaats.js";

const STOPWOORDEN = new Set(["de", "het", "een", "en", "of", "in", "bij", "voor", "met", "van", "als", "te", "the", "and", "for", "job", "jobs", "vacature", "vacatures"]);
// Functies worden in België in het Nederlands en het Engels geschreven.
const ZELFDE = [
  ["projectcoordinator", "projectcoordinatie", "coordinator"], ["projectmanager", "projectleider", "projectmanagement"], ["ontwikkelaar", "developer"], ["ontwerper", "designer"],
  ["stage", "stagiair", "stagiaire", "intern", "internship"], ["medewerker", "assistant", "assistent"], ["analist", "analyst"],
];

export const simpel = (t) => String(t ?? "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "")
  .replace(/\b(project|business|account|product|office|event)[\s-]+(?=(coordinator|coordinatie|manager|management|leider|analist)\b)/g, "$1");
const woordenVan = (t) => [...new Set(simpel(t).split(/[^a-z0-9+#]+/).filter((w) => w.length > 1 && !STOPWOORDEN.has(w)))];
const varianten = (w) => [...new Set([w, ...ZELFDE.filter((g) => g.includes(w)).flat()])];
// Korte woorden moeten helemaal kloppen ("intern" is niet "international"),
// lange mogen in een samenstelling zitten ("projectmanager").
const bevat = (tekst, w) => varianten(w).some((v) => (v.length > 6 ? tekst.includes(v) : new RegExp(`(^|[^a-z0-9])${v.replace(/[+#]/g, "\\$&")}(?![a-z0-9])`).test(tekst)));
const inPlaats = (tekst, w) => plaatsVarianten(w).some((v) => new RegExp(`(^|[^a-z])${v}(?![a-z])`).test(tekst));

// Dezelfde vacature staat vaak op meerdere sites, zeker bij interimkantoren.
export function zonderDubbels(vacatures) {
  const gezien = new Map();
  for (const v of vacatures) {
    const plaats = [...plaatsVarianten(simpel(v.plaatsen?.[0]).replace(/\d+/g, "").trim())].sort()[0];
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
  const gevonden = [];
  for (const v of lijst.vacatures) {
    if (beoordeel({ geplaatst: v.geplaatst, deadline: v.deadline }, nu).reden) continue;
    // Een lijst die al een maand niet vernieuwd is, kunnen we niet meer vertrouwen.
    if (v.gezien && nu - Date.parse(v.gezien) > 31 * 86400000) continue;
    const titel = simpel(v.functie), rest = simpel([v.bedrijf, v.kort, ...(v.contract || [])].join(" "));
    // Zekere plaats telt het meest, dan de plaats van het bedrijf, dan thuiswerk.
    const hier = simpel(v.plaatsen.join(" ; ")), ergens = simpel(v.plaatsBedrijf);
    const plaatsPunten = !waar.length ? 0 : waar.some((w) => inPlaats(hier, w)) ? 2 : v.plaatsBedrijf && waar.some((w) => inPlaats(ergens, w)) ? 1 : v.thuiswerk ? 0.5 : -1;
    if (plaatsPunten < 0) continue;
    const inTitel = wat.filter((w) => bevat(titel, w)).length, totaal = wat.filter((w) => bevat(titel + " " + rest, w)).length;
    // Bij één of twee woorden moet alles kloppen, bij meer woorden het grootste deel.
    if (wat.length && (!inTitel || totaal < (wat.length < 3 ? wat.length : Math.ceil(wat.length * 0.6)))) continue;
    const dagen = v.geplaatst ? (nu - new Date(v.geplaatst)) / 86400000 : 60;
    gevonden.push({ v, punten: inTitel * 3 + totaal + plaatsPunten + Math.max(0, 1 - dagen / 60) });
  }
  const vacatures = zonderDubbels(gevonden.sort((a, b) => b.punten - a.punten).map((g) => g.v));
  return { bijgewerkt: lijst.bijgewerkt, gevonden: vacatures.length, vacatures: vacatures.slice(0, Math.min(Math.max(1, Number(max) || 20), 100)) };
}
