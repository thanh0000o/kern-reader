// Een screenshot maken:  npm run foto -- https://... [bestand.png] [--volledig]
import { writeFileSync } from "node:fs";
import { foto } from "../lib/lezer.js";

const [link, bestand = "foto.png"] = process.argv.slice(2).filter((a) => a !== "--volledig");
try {
  const uit = await foto(link, { volledig: process.argv.includes("--volledig") });
  writeFileSync(bestand, uit.foto);
  console.log(`${uit.titel || uit.url} bewaard als ${bestand}`);
} catch (fout) {
  console.error(fout.message);
  process.exitCode = 1;
}
