// Welke sites we wel en niet lezen.
// 1. Sites op de lijst hieronder nooit (of alleen per losse pagina).
// 2. Voor de rest volgen we robots.txt: daarin zegt een site zelf wat mag.
import robotsParser from "robots-parser";
import { haalOp } from "./ophalen.js";
import { LeesFout } from "./fout.js";

const NAAM = "KernLezer";
const BEWAARTIJD = 60 * 60 * 1000;

// LinkedIn verbiedt automatisch lezen. Vraag de gebruiker om de tekst te plakken.
const NOOIT = ["linkedin.com", "lnkd.in"];
// VDAB heeft een officiële Vacature API met een contract. Eén pagina die een
// gebruiker plakt kan, hun hele aanbod ophalen niet.
const NIET_IN_BULK = ["vdab.be"];

const bewaard = new Map();

function hoortBij(host, lijst) {
  const schoon = host.toLowerCase().replace(/\.$/, "");
  return lijst.some((d) => schoon === d || schoon.endsWith("." + d));
}

export function controleerLijst(url, { bulk = false } = {}) {
  const extra = (process.env.KERN_LEZER_GEBLOKKEERD || "").split(",").map((d) => d.trim().toLowerCase()).filter(Boolean);
  if (hoortBij(url.hostname, [...NOOIT, ...extra])) {
    throw new LeesFout("site_geblokkeerd", "Deze site lezen we niet automatisch. Plak de tekst van de vacature zelf.", 403);
  }
  if (bulk && hoortBij(url.hostname, NIET_IN_BULK)) {
    throw new LeesFout("niet_in_bulk", "Van deze site lezen we alleen losse pagina's die een gebruiker zelf plakt.", 403);
  }
}

export async function robotsVoor(url, opties = {}) {
  const sleutel = url.origin;
  const eerder = bewaard.get(sleutel);
  if (eerder && Date.now() - eerder.op < BEWAARTIJD) return eerder.robots;
  const adres = new URL("/robots.txt", url);
  const antwoord = await haalOp(adres, { ...opties, controle: undefined, accept: "text/plain,*/*;q=0.5", maxTijd: 6000 });
  let regels = "";
  if (antwoord.status >= 500) regels = "User-agent: *\nDisallow: /"; // volgens de afspraak (RFC 9309): dan niets lezen
  else if (antwoord.status < 300 && !/html/i.test(antwoord.contentType)) regels = antwoord.tekst;
  const robots = robotsParser(adres.href, regels);
  if (bewaard.size > 500) bewaard.clear();
  bewaard.set(sleutel, { op: Date.now(), robots });
  return robots;
}

export async function controleerToegang(url, opties = {}) {
  controleerLijst(url, opties);
  const robots = await robotsVoor(url, opties);
  if (robots.isAllowed(url.href, NAAM) === false) {
    throw new LeesFout("niet_toegelaten", "Deze site laat automatisch lezen niet toe. Plak de tekst van de vacature zelf.", 403);
  }
  return robots;
}

export function vergeetRobots() {
  bewaard.clear();
}
