// Zoekt nieuwe Belgische bedrijven met een open jobpagina:  npm run ontdek
import { readFileSync, writeFileSync } from "node:fs";
import { ontdek } from "../lib/ontdek.js";

const map = new URL("../data/", import.meta.url);
const bronnen = JSON.parse(readFileSync(new URL("bronnen.json", map), "utf8"));
let stand;
try { stand = JSON.parse(readFileSync(new URL("ontdekt.json", map), "utf8")); } catch { stand = { bekeken: {}, bronnen: [] }; }
const uit = await ontdek(stand, bronnen);
writeFileSync(new URL("ontdekt.json", map), JSON.stringify(uit.stand, null, 1) + "\n");
console.log(uit.verslag);
console.log(`${uit.stand.bronnen.length} bedrijven ontdekt in totaal.`);
