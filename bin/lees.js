// Een pagina lezen vanop je eigen computer:  npm run lees -- https://...
import { lees } from "../lib/lezer.js";

try {
  const { tekst, vacature, ...rest } = await lees(process.argv[2]);
  const { beschrijving, ...velden } = vacature || {};
  console.log(JSON.stringify({ ...rest, vacature: vacature ? velden : null }, null, 2));
  console.log("\n" + tekst);
} catch (fout) {
  console.error(fout.message);
  process.exitCode = 1;
}
