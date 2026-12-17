// POST /api/zoek  { functie?, plaats?, sector?, max?, controleer? }
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { maakHandler } from "../lib/api.js";
import { zoek } from "../lib/zoek.js";
import { alleenOpen } from "../lib/controle.js";
import { zelfKijken, zoekElders } from "../lib/zelfkijken.js";

const data = (naam) => JSON.parse(readFileSync(join(process.cwd(), "data", naam), "utf8"));
const lijst = data("vacatures.json"), bedrijven = data("bedrijven.json");

export default maakHandler(async ({ functie, plaats, sector, max, controleer }) => {
  const aantal = Math.min(Math.max(1, Number(max) || 20), 100);
  // Wat extra ophalen, zodat er genoeg overblijft als er intussen gesloten zijn.
  const uit = zoek(lijst, { functie, plaats, max: Math.min(aantal + 10, 100) });
  // Vlak voor het tonen kijken we op de site zelf of ze nog open staan.
  const nu = controleer === false ? { vacatures: uit.vacatures.slice(0, aantal), gesloten: 0 } : await alleenOpen(uit.vacatures, { max: aantal });
  return { ...uit, ...nu, gevonden: uit.gevonden - nu.gesloten, zelfKijken: zelfKijken(bedrijven, { functie, plaats, sector }), zoekElders: zoekElders({ functie, plaats }) };
});
