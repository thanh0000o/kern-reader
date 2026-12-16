// Vult data/vacatures.json opnieuw:  npm run verzamel
import { readFileSync, writeFileSync } from "node:fs";
import { verzamel } from "../lib/verzamel.js";

const map = new URL("../data/", import.meta.url);
const lees = (naam) => JSON.parse(readFileSync(new URL(naam, map), "utf8"));
const uit = await verzamel(lees("bronnen.json"), lees("vacatures.json"));
console.table(uit.bronnen);
if (!uit.bronnen.some((b) => b.status === "ok")) {
  console.error("Geen enkele site was bereikbaar. De oude lijst blijft staan.");
  process.exitCode = 1;
} else {
  writeFileSync(new URL("vacatures.json", map), JSON.stringify(uit, null, 1) + "\n");
  console.log(`${uit.vacatures.length} vacatures bewaard.`);
}
