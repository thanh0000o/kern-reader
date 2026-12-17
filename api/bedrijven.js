// POST /api/bedrijven  { zoek?, plaats?, metVacatures?, max? }
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { maakHandler } from "../lib/api.js";
import { zoekBedrijven } from "../lib/databank.js";

const bedrijven = JSON.parse(readFileSync(join(process.cwd(), "data", "bedrijven.json"), "utf8"));

export default maakHandler(async (vraag) => zoekBedrijven(bedrijven, vraag));
