// Vult de vacaturelijst en de databank opnieuw:  npm run verzamel
import { readFileSync, writeFileSync } from "node:fs";
import { verzamel } from "../lib/verzamel.js";
import { openBrowser } from "../lib/browser.js";
import { werkBij } from "../lib/databank.js";

const map = new URL("../data/", import.meta.url);
const lees = (naam, anders) => { try { return JSON.parse(readFileSync(new URL(naam, map), "utf8")); } catch (f) { if (anders !== undefined && f.code === "ENOENT") return anders; throw f; } };
const schrijf = (naam, wat) => writeFileSync(new URL(naam, map), JSON.stringify(wat, null, 1) + "\n");

const eigen = lees("bronnen.json"), namen = new Set(eigen.map((b) => b.naam));
const bronnen = [...eigen, ...lees("ontdekt.json", { bronnen: [] }).bronnen.filter((b) => !namen.has(b.naam) && namen.add(b.naam))];
const vorige = lees("vacatures.json");
let browser = null;
try { browser = await openBrowser(); } catch (fout) { console.error("Browser start niet:", fout.message.split("\n")[0]); }
console.log(browser ? "Browser staat klaar." : "Zonder browser: pagina's met JavaScript lukken niet.");
let uit, verdwenen = [];
try { uit = await verzamel(bronnen, vorige, { browser, verdwenen: (l) => { verdwenen = l; } }); } finally { await browser?.sluit(); }
console.table(uit.bronnen);
console.log(`Uit de lijst gehaald: ${verdwenen.length}`);
for (const v of verdwenen) console.log(`- ${v.reden} | ${v.bron} | ${v.functie} | ${v.url}`);
if (!uit.bronnen.some((b) => b.status === "ok")) {
  console.error("Geen enkele site was bereikbaar. De oude lijst blijft staan.");
  process.exitCode = 1;
} else {
  const { archief, bedrijven } = werkBij({ vacatures: vorige.vacatures, archief: lees("archief.json", []), bedrijven: lees("bedrijven.json", []) }, uit, bronnen);
  schrijf("vacatures.json", uit);
  schrijf("archief.json", archief);
  schrijf("bedrijven.json", bedrijven);
  console.log(`${uit.vacatures.length} vacatures van ${bedrijven.filter((b) => b.openVacatures).length} bedrijven bewaard.`);
}
