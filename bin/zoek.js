// Zoekt in de lijst en kijkt op de sites zelf of de resultaten nog open staan:
//   npm run zoek -- "projectmanager" Leuven
import { readFileSync } from "node:fs";
import { zoek } from "../lib/zoek.js";
import { alleenOpen } from "../lib/controle.js";

const [functie = "", plaats = ""] = process.argv.slice(2);
try {
  const uit = zoek(JSON.parse(readFileSync(new URL("../data/vacatures.json", import.meta.url), "utf8")), { functie, plaats, max: 30 });
  const { vacatures, gesloten } = await alleenOpen(uit.vacatures, { max: 20, maxTijd: 40_000 });
  for (const v of vacatures) console.log(`${v.nagekeken ? "open" : "niet nagekeken"} | ${v.geplaatst || "geen datum"} | ${v.functie} | ${v.bedrijf} | ${v.plaatsen.join(", ") || v.plaatsBedrijf || "?"}\n  ${v.url}`);
  console.log(`${vacatures.length} getoond, ${gesloten} intussen gesloten.`);
} catch (fout) { console.error(fout.message); process.exitCode = 1; }
