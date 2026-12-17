// Kijkt vlak voor we een vacature tonen of ze nog altijd open staat. De lijst
// is een momentopname: wat gisteren open was, kan vandaag gesloten zijn.
import { haalPagina, verwerkAntwoord } from "./lezer.js";
import { beoordeelPagina } from "./versheid.js";

const BEWAAR = 60 * 60 * 1000;
const TEGELIJK = 10;
const bewaard = new Map();

const leesbaar = (u) => { try { return decodeURIComponent(u).toLowerCase(); } catch { return u.toLowerCase(); } };

// Gesloten vacatures sturen vaak door naar de startpagina of het overzicht.
// Dan is het laatste stuk van het adres, of het nummer erin, verdwenen.
export function isDoorgestuurd(van, naar) {
  if (van === naar) return false;
  const stuk = leesbaar(new URL(van).pathname).split("/").filter(Boolean).pop() || "", doel = leesbaar(naar);
  const nummer = /\d{4,}/.exec(stuk)?.[0];
  return Boolean(stuk) && !doel.includes(stuk) && !(nummer && doel.includes(nummer));
}

async function kijk(url, opties) {
  try {
    const antwoord = await haalPagina(new URL(url), { maxTijd: 7000, ...opties });
    if (isDoorgestuurd(url, antwoord.url)) return { open: false, reden: "doorgestuurd" };
    const { reden } = beoordeelPagina(await verwerkAntwoord(antwoord, true));
    return { open: !reden, reden: reden || null };
  } catch (fout) {
    // Alleen een pagina die echt weg is telt als gesloten. Een trage site niet.
    return fout.code === "niet_gevonden" ? { open: false, reden: "weg" } : { open: null, reden: fout.code || "onbekend" };
  }
}

// open: true, false, of null als we het niet konden nagaan.
export async function staatOpen(url, opties = {}) {
  const eerder = bewaard.get(url);
  if (eerder && Date.now() - eerder.op < BEWAAR) return eerder.uit;
  const uit = await kijk(url, opties);
  if (bewaard.size > 2000) bewaard.clear();
  if (uit.open !== null) bewaard.set(url, { op: Date.now(), uit });
  return uit;
}

// Loopt de resultaten af tot er genoeg zijn die nog open staan. Wat niet op tijd
// nagekeken is, komt er wel in, maar met nagekeken: false.
export async function alleenOpen(vacatures, { max = 20, maxTijd = 15_000, ...opties } = {}) {
  const tot = Date.now() + maxTijd, open = [];
  let gesloten = 0, plek = 0;
  while (plek < vacatures.length && open.length < max) {
    const groep = vacatures.slice(plek, plek + TEGELIJK), over = tot - Date.now();
    plek += groep.length;
    const uit = over < 1000 ? groep.map(() => ({ open: null })) : await Promise.all(groep.map((v) => staatOpen(v.url, { ...opties, maxTijd: Math.min(7000, over) })));
    groep.forEach((v, i) => { if (uit[i].open === false) gesloten++; else open.push({ ...v, nagekeken: uit[i].open === true }); });
  }
  return { vacatures: open.slice(0, max), gesloten };
}
export const vergeetControle = () => bewaard.clear();
