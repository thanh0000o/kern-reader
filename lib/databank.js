// De eigen databank: welke bedrijven werven er, en welke vacatures waren er
// vroeger. Ze groeit bij elke ronde en bevat geen gegevens van gebruikers.
import { simpel, varianten } from "./plaats.js";

const BEWAAR = 365 * 24 * 60 * 60 * 1000;
const MAX_ARCHIEF = 20_000;

export function werkBij(vorig, lijst, bronnen) {
  const nu = lijst.bijgewerkt, dag = nu.slice(0, 10);
  const eerder = new Map((vorig.vacatures || []).map((v) => [v.url, v]));
  for (const v of lijst.vacatures) v.eerstGezien = eerder.get(v.url)?.eerstGezien || dag;

  // Vacatures die verdwenen zijn, gaan naar het archief.
  const open = new Set(lijst.vacatures.map((v) => v.url));
  const archief = new Map((vorig.archief || []).map((a) => [a.url, a]));
  for (const v of eerder.values()) if (!open.has(v.url)) archief.set(v.url, { url: v.url, functie: v.functie, bedrijf: v.bedrijf, plaatsen: v.plaatsen, eerstGezien: v.eerstGezien || dag, laatstGezien: String(v.gezien || nu).slice(0, 10) });
  for (const url of open) archief.delete(url);
  const bewaard = [...archief.values()].filter((a) => Date.parse(nu) - Date.parse(a.laatstGezien) < BEWAAR).sort((a, b) => b.laatstGezien.localeCompare(a.laatstGezien)).slice(0, MAX_ARCHIEF);

  const oud = new Map((vorig.bedrijven || []).map((b) => [b.url, b]));
  const bedrijven = bronnen.map((b) => {
    const eigen = lijst.vacatures.filter((v) => v.bron === b.naam), verslag = lijst.bronnen.find((x) => x.naam === b.naam);
    const plaatsen = [...new Set([b.plaats, ...eigen.flatMap((v) => v.plaatsen)].filter((p) => p && simpel(p) !== "belgie"))].slice(0, 8);
    return { naam: b.naam, url: b.url, plaatsen, openVacatures: eigen.length, vroegereVacatures: bewaard.filter((a) => a.bedrijf === (eigen[0]?.bedrijf || b.naam)).length, sectoren: b.sectoren || [], via: verslag?.via || null, leesbaar: verslag?.status === "ok" && !eigen.length && (verslag.links > 0 || !["pagina", "browser"].includes(verslag.via)) ? "leeg" : undefined, status: verslag?.status || null, sinds: oud.get(b.url)?.sinds || b.gevonden || dag, laatsteVacature: eigen.length ? dag : oud.get(b.url)?.laatsteVacature || null };
  });
  return { archief: bewaard, bedrijven: bedrijven.sort((a, b) => a.naam.localeCompare(b.naam)) };
}

export function zoekBedrijven(bedrijven, { zoek = "", plaats = "", metVacatures = false, max = 50 } = {}) {
  const wat = simpel(zoek).slice(0, 100).trim(), waar = simpel(plaats).slice(0, 100).trim();
  const gevonden = bedrijven.filter((b) => (!wat || simpel(b.naam).includes(wat)) && (!waar || varianten(waar).some((w) => simpel(b.plaatsen.join(" ; ")).includes(w))) && (!metVacatures || b.openVacatures > 0)).sort((a, b) => b.openVacatures - a.openVacatures);
  return { gevonden: gevonden.length, bedrijven: gevonden.slice(0, Math.min(Math.max(1, Number(max) || 50), 200)) };
}
