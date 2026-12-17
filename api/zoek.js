// POST /api/zoek  { functie?, plaats?, sector?, max? }
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { maakHandler } from "../lib/api.js";
import { zoek } from "../lib/zoek.js";
import { zelfKijken, zoekElders } from "../lib/zelfkijken.js";

const data = (naam) => JSON.parse(readFileSync(join(process.cwd(), "data", naam), "utf8"));
const lijst = data("vacatures.json"), bedrijven = data("bedrijven.json");

export default maakHandler(async ({ functie, plaats, sector, max }) => ({
  ...zoek(lijst, { functie, plaats, max }),
  zelfKijken: zelfKijken(bedrijven, { functie, plaats, sector }),
  zoekElders: zoekElders({ functie, plaats }),
}));
