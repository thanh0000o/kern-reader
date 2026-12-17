// Haalt één adres op, met de veiligheid die nodig is omdat gebruikers zelf
// een link mogen plakken:
// - alleen http en https op de gewone poorten
// - nooit adressen van een intern netwerk, ook niet via een omleiding
// - een limiet op tijd en grootte
import http from "node:http";
import https from "node:https";
import dns from "node:dns";
import net from "node:net";
import zlib from "node:zlib";
import ipaddr from "ipaddr.js";
import { LeesFout } from "./fout.js";

export const USER_AGENT = "KernLezer/0.2 (+https://sollicitatiecoach.vercel.app; leest vacatures voor werkzoekenden)";
const MAX_OMLEIDINGEN = 5;
const MAX_BYTES = 10 * 1024 * 1024;
const MAX_TIJD = 12_000;

export function isOpenbaarAdres(ip) {
  try {
    return ipaddr.process(ip).range() === "unicast";
  } catch {
    return false;
  }
}

// Zet een ingetypte link om naar een geldig adres, of geeft een duidelijke fout.
export function controleerAdres(invoer) {
  let tekst = String(invoer ?? "").trim();
  if (!tekst) throw new LeesFout("geen_link", "Geef een link op.", 400);
  if (tekst.length > 2000) throw new LeesFout("ongeldige_link", "Deze link is te lang.", 400);
  if (!/^[a-z][a-z0-9+.-]*:/i.test(tekst)) tekst = "https://" + tekst;
  let url;
  try {
    url = new URL(tekst);
  } catch {
    throw new LeesFout("ongeldige_link", "Dit is geen geldige link.", 400);
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new LeesFout("ongeldige_link", "Alleen links met http of https werken.", 400);
  }
  if (url.username || url.password) {
    throw new LeesFout("ongeldige_link", "Een link met een wachtwoord erin lezen we niet.", 400);
  }
  url.hash = "";
  return url;
}

// Deze opzoeking wordt gebruikt door de verbinding zelf. Het adres dat we
// controleren is dus ook het adres waar we mee verbinden.
export function veiligeOpzoeking(host, opties, klaar) {
  dns.lookup(host, { ...opties, all: true }, (fout, adressen) => {
    if (fout) return klaar(fout);
    if (!adressen.length || !adressen.every((a) => isOpenbaarAdres(a.address))) {
      return klaar(new LeesFout("verboden_adres", "Dit adres is niet openbaar.", 400));
    }
    if (opties.all) return klaar(null, adressen);
    klaar(null, adressen[0].address, adressen[0].family);
  });
}

function eenVerzoek(url, { accept, signaal, opzoeking, alleenOpenbaar }) {
  if (alleenOpenbaar) {
    const host = url.hostname.replace(/^\[|\]$/g, "");
    if (net.isIP(host) && !isOpenbaarAdres(host)) {
      throw new LeesFout("verboden_adres", "Dit adres is niet openbaar.", 400);
    }
    if (url.port && url.port !== "80" && url.port !== "443") {
      throw new LeesFout("verboden_adres", "Dit adres gebruikt een ongewone poort.", 400);
    }
  }
  return new Promise((ok, mis) => {
    const module = url.protocol === "https:" ? https : http;
    const verzoek = module.request(url, {
      method: "GET",
      signal: signaal,
      agent: false,
      lookup: opzoeking,
      headers: {
        "user-agent": USER_AGENT,
        accept,
        "accept-language": "nl-BE,nl;q=0.9,fr;q=0.7,en;q=0.6",
        "accept-encoding": "gzip, deflate, br",
      },
    }, ok);
    verzoek.on("error", mis);
    verzoek.end();
  });
}

async function leesInhoud(antwoord, url, maxBytes) {
  const soort = (antwoord.headers["content-encoding"] || "").toLowerCase().trim();
  let stroom = antwoord;
  if (soort === "gzip" || soort === "x-gzip" || soort === "deflate") stroom = antwoord.pipe(zlib.createUnzip());
  else if (soort === "br") stroom = antwoord.pipe(zlib.createBrotliDecompress());
  if (stroom !== antwoord) antwoord.on("error", (e) => stroom.destroy(e));
  else if (/\.gz$/i.test(url.pathname)) stroom = antwoord.pipe(zlib.createUnzip());
  const stukken = [];
  let totaal = 0;
  for await (const stuk of stroom) {
    totaal += stuk.length;
    if (totaal > maxBytes) {
      antwoord.destroy();
      throw new LeesFout("te_groot", "Deze pagina is te groot om te lezen.");
    }
    stukken.push(stuk);
  }
  return Buffer.concat(stukken);
}

function naarTekst(buffer, contentType) {
  let tekenset = /charset=["']?([\w-]+)/i.exec(contentType)?.[1];
  if (!tekenset) {
    const begin = buffer.subarray(0, 2048).toString("latin1");
    tekenset = /<meta[^>]+charset=["']?([\w-]+)/i.exec(begin)?.[1] || "utf-8";
  }
  try {
    return new TextDecoder(tekenset).decode(buffer);
  } catch {
    return new TextDecoder("utf-8").decode(buffer);
  }
}

// opties.controle(url) wordt voor elk adres aangeroepen, ook na een omleiding.
// opties.alleenOpenbaar staat alleen in de tests uit.
export async function haalOp(invoer, opties = {}) {
  const { accept = "text/html,application/xhtml+xml;q=0.9,*/*;q=0.5", controle, alleenOpenbaar = true, maxTijd = MAX_TIJD, maxBytes = MAX_BYTES } = opties;
  let url = invoer instanceof URL ? invoer : controleerAdres(invoer);
  const signaal = AbortSignal.timeout(Math.max(1, maxTijd));
  const opzoeking = alleenOpenbaar ? veiligeOpzoeking : undefined;
  try {
    for (let stap = 0; stap <= MAX_OMLEIDINGEN; stap++) {
      if (controle) await controle(url);
      const antwoord = await eenVerzoek(url, { accept, signaal, opzoeking, alleenOpenbaar });
      const status = antwoord.statusCode;
      if ([301, 302, 303, 307, 308].includes(status) && antwoord.headers.location) {
        antwoord.destroy();
        url = controleerAdres(new URL(antwoord.headers.location, url).href);
        continue;
      }
      const contentType = antwoord.headers["content-type"] || "";
      const buffer = await leesInhoud(antwoord, url, maxBytes);
      return { url: url.href, status, contentType, buffer, tekst: /application\/pdf/i.test(contentType) ? "" : naarTekst(buffer, contentType) };
    }
  } catch (fout) {
    if (fout instanceof LeesFout) throw fout;
    if (signaal.aborted) throw new LeesFout("te_traag", "De site antwoordt te traag.", 504);
    throw new LeesFout("niet_bereikbaar", "We kunnen deze site niet bereiken.", 502);
  }
  throw new LeesFout("te_veel_omleidingen", "Deze link blijft doorverwijzen.", 502);
}
