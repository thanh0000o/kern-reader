// POST /api/zoek  { functie?, plaats?, max? }
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { maakHandler } from "../lib/api.js";
import { zoek } from "../lib/zoek.js";

const lijst = JSON.parse(readFileSync(join(process.cwd(), "data", "vacatures.json"), "utf8"));

export default maakHandler(async ({ functie, plaats, max }) => zoek(lijst, { functie, plaats, max }));
