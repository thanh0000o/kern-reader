// Een echte browser voor pagina's die pas met JavaScript gevuld worden, en
// voor screenshots. Hij draait waar Chrome staat: op GitHub en op je eigen pc.
//
// Alles wat de pagina opvraagt gaat door een klein doorgeefluik hieronder. Dat
// controleert elk adres, zodat een pagina nooit in een intern netwerk raakt.
// De browser zegt eerlijk wie hij is en omzeilt geen blokkades.
import http from "node:http";
import net from "node:net";
import { existsSync } from "node:fs";
import { USER_AGENT, controleerAdres, isOpenbaarAdres, veiligeOpzoeking } from "./ophalen.js";
import { controleerToegang } from "./regels.js";
import { LeesFout } from "./fout.js";

const MAX_TIJD = 25_000;
const CHROME = ["/usr/bin/google-chrome", "/usr/bin/chromium", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe", "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe"];

export const vindChrome = () => [process.env.KERN_LEZER_BROWSER, ...CHROME].find((p) => p && existsSync(p)) || null;

async function maakDoorgeefluik(alleenOpenbaar) {
  const lookup = alleenOpenbaar ? veiligeOpzoeking : undefined;
  const mag = (host, poort) => !alleenOpenbaar || ((poort === 80 || poort === 443) && (!net.isIP(host) || isOpenbaarAdres(host)));
  const open = new Set();
  const server = http.createServer((q, r) => {
    let u;
    try { u = new URL(q.url); } catch { r.writeHead(400).end(); return; }
    const host = u.hostname.replace(/^\[|\]$/g, "");
    if (u.protocol !== "http:" || !mag(host, Number(u.port || 80))) { r.writeHead(403).end(); return; }
    const headers = { ...q.headers };
    delete headers["proxy-connection"];
    const door = http.request(u, { method: q.method, headers, lookup, agent: false }, (a) => { r.writeHead(a.statusCode, a.headers); a.pipe(r); });
    door.on("error", () => (r.headersSent ? r.destroy() : r.writeHead(502).end()));
    r.on("close", () => door.destroy());
    q.pipe(door);
  });
  server.on("connection", (s) => { open.add(s); s.on("close", () => open.delete(s)); });
  server.on("connect", (q, klant, kop) => {
    const m = /^\[?([^\]]+?)\]?:(\d+)$/.exec(q.url || "");
    klant.on("error", () => {});
    if (!m || !mag(m[1], Number(m[2]))) { klant.end("HTTP/1.1 403 Forbidden\r\n\r\n"); return; }
    const verbinding = net.connect({ host: m[1], port: Number(m[2]), lookup }, () => {
      klant.write("HTTP/1.1 200 OK\r\n\r\n");
      if (kop.length) verbinding.write(kop);
      verbinding.pipe(klant).pipe(verbinding);
    });
    verbinding.on("error", () => klant.destroy());
    klant.on("close", () => verbinding.destroy());
  });
  await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
  return { adres: `http://127.0.0.1:${server.address().port}`, sluit: () => { for (const s of open) s.destroy(); server.close(); } };
}

// Geeft null als er op deze computer geen Chrome is.
export async function openBrowser({ alleenOpenbaar = true } = {}) {
  const pad = vindChrome();
  if (!pad) return null;
  const { chromium } = await import("playwright-core");
  const luik = await maakDoorgeefluik(alleenOpenbaar);
  let browser;
  try {
    browser = await chromium.launch({
      executablePath: pad,
      chromiumSandbox: process.env.KERN_LEZER_ZONDER_SANDBOX !== "1",
      proxy: { server: luik.adres, bypass: "<-loopback>" },
      args: ["--disable-quic", "--force-webrtc-ip-handling-policy=disable_non_proxied_udp"],
    });
  } catch (fout) {
    luik.sluit();
    throw fout;
  }

  async function metPagina(invoer, opties, werk) {
    const url = controleerAdres(invoer instanceof URL ? invoer.href : invoer);
    const regels = { alleenOpenbaar, bulk: opties.bulk };
    await controleerToegang(url, regels);
    const context = await browser.newContext({ userAgent: USER_AGENT, locale: "nl-BE", timezoneId: "Europe/Brussels", viewport: { width: opties.breedte || 1280, height: 900 }, acceptDownloads: false, serviceWorkers: "block" });
    try {
      const pagina = await context.newPage();
      const weg = opties.metBeeld ? ["media"] : ["image", "media", "font"];
      await pagina.route("**/*", async (route) => {
        const v = route.request();
        if (weg.includes(v.resourceType())) return route.abort();
        if (v.isNavigationRequest() && v.frame() === pagina.mainFrame()) {
          try { await controleerToegang(new URL(v.url()), regels); } catch { return route.abort("blockedbyclient"); }
        }
        return route.continue();
      });
      let antwoord;
      try {
        antwoord = await pagina.goto(url.href, { waitUntil: "domcontentloaded", timeout: opties.maxTijd || MAX_TIJD });
      } catch (fout) {
        throw /timeout/i.test(fout.message) ? new LeesFout("te_traag", "De site antwoordt te traag.", 504) : new LeesFout("niet_bereikbaar", "We kunnen deze site niet bereiken.", 502);
      }
      // Een omleiding kan ons ergens anders brengen. Ook daar gelden de regels.
      await controleerToegang(new URL(pagina.url()), regels);
      const status = antwoord?.status() || 200;
      if (status === 404 || status === 410) throw new LeesFout("niet_gevonden", "Deze pagina bestaat niet meer. Misschien is de vacature al weg.", 404);
      if (status >= 400) throw new LeesFout("site_weigert", "Deze site laat ons niet binnen. Plak de tekst van de vacature zelf.", 502);
      await pagina.waitForLoadState("networkidle", { timeout: 6000 }).catch(() => {});
      return await werk(pagina, status);
    } finally {
      await context.close();
    }
  }

  return {
    // De pagina zoals een bezoeker ze ziet, met de adressen van ingebouwde kaders.
    haal: (url, opties = {}) => metPagina(url, opties, async (pagina, status) => ({
      url: pagina.url(), status, contentType: "text/html", viaBrowser: true,
      tekst: await pagina.content(),
      kaders: pagina.frames().slice(1).map((f) => f.url()).filter((u) => /^https?:/.test(u)),
    })),
    foto: (url, { volledig = false, ...opties } = {}) => metPagina(url, { ...opties, metBeeld: true }, async (pagina) => {
      const hoogte = volledig ? Math.min(await pagina.evaluate(() => document.documentElement.scrollHeight), 8000) : 900;
      if (hoogte > 900) { await pagina.setViewportSize({ width: opties.breedte || 1280, height: hoogte }); await pagina.waitForTimeout(500); }
      return { url: pagina.url(), titel: await pagina.title(), foto: await pagina.screenshot({ type: "png" }) };
    }),
    sluit: async () => { await browser.close(); luik.sluit(); },
  };
}

// Voor één losse taak: openen, doen, sluiten.
export async function metBrowser(werk, opties) {
  const browser = await openBrowser(opties);
  if (!browser) throw new LeesFout("geen_browser", "Op deze server staat geen browser.", 501);
  try { return await werk(browser); } finally { await browser.sluit(); }
}
