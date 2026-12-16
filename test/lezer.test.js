import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import zlib from "node:zlib";
import { lees, links, site } from "../lib/lezer.js";
import { zoek, zonderDubbels } from "../lib/zoek.js";
import { verzamel } from "../lib/verzamel.js";
import { controleerAdres, haalOp, isOpenbaarAdres } from "../lib/ophalen.js";
import { controleerLijst, vergeetRobots } from "../lib/regels.js";
import { maakHandler } from "../lib/api.js";

const lang = "Je werkt samen met klanten, ontwerpers en ontwikkelaars aan digitale projecten. ".repeat(6);
const job = (extra = {}) => ({ "@context": "https://schema.org", "@type": "JobPosting", title: "Junior projectcoördinator", hiringOrganization: { "@type": "Organization", name: "Studio Voorbeeld" }, jobLocation: { address: { postalCode: "3000", addressLocality: "Leuven" } }, employmentType: ["FULL_TIME"], datePosted: "2026-12-01", validThrough: "2099-01-31T23:59", baseSalary: { currency: "EUR", value: { minValue: 2600, maxValue: 3000, unitText: "MONTH" } }, description: `<p>${lang}</p><ul><li>Planning opvolgen</li><li>Klanten spreken</li></ul>`, ...extra });
const blad = (json, inhoud = `<h1>Vacature</h1><p>${lang}</p>`) => `<!doctype html><html lang="nl"><head><title>Vacature</title>${json ? `<script type="application/ld+json">${JSON.stringify(json)}</script>` : ""}</head><body><nav><a href="/">Menu-item</a></nav><main>${inhoud}</main><footer>Cookiebeleid</footer></body></html>`;

let bezoek = [];
const paginas = {
  "/robots.txt": (r, basis) => { r.setHeader("content-type", "text/plain"); r.end(`User-agent: *\nDisallow: /geheim\nSitemap: ${basis}/kaart.xml\n`); },
  "/kaart.xml": (r, basis) => { r.setHeader("content-type", "application/xml"); r.end(`<urlset><url><loc>${basis}/vacature/projectcoordinator-leuven-1001</loc></url><url><loc>${basis}/vacature/bakker-gent-1002</loc></url><url><loc>${basis}/geheim/1</loc></url></urlset>`); },
  "/vacature/projectcoordinator-leuven-1001": (r) => r.end(blad(job())),
  "/vacature/bakker-gent-1002": (r) => r.end(blad(job({ title: "Bakker", jobLocation: { address: "Gent" } }))),
  "/vacature/projectcoordinator-oud-1003": (r) => r.end(blad(job({ validThrough: "2020-01-01" }))),
  "/lijst": (r) => r.end(blad(null, `<p>${lang}</p><a href="/vacature/projectcoordinator-leuven-1001">Projectcoördinator</a><a href="/vacature/bakker-gent-1002">Bakker</a><a href="/vacature/projectcoordinator-oud-1003">Projectcoördinator oud</a><a href="/jobs/accountmanager">Accountmanager</a><a href="/jobs/ons-team">Team</a><a href="/folder.pdf">Folder</a><a href="https://elders.be/x">Elders</a>`)),
  "/jobs/accountmanager": (r) => r.end(blad(null, `<h1>Accountmanager</h1><p>${lang}</p><h2>Jouw profiel</h2><p>${lang}</p><h2>Wij bieden</h2><p>${lang} Solliciteer nu.</p>`).replace("<title>Vacature", "<title>Accountmanager | Studio")),
  "/jobs/ons-team": (r) => r.end(blad(null)),
  "/gzip": (r) => { r.setHeader("content-encoding", "gzip"); r.end(zlib.gzipSync(blad(job()))); },
  "/latin": (r) => { r.setHeader("content-type", "text/html; charset=iso-8859-1"); r.end(Buffer.from(blad(null, `<p>Coördinator één ${lang}</p>`), "latin1")); },
  "/doorverwijzing": (r) => { r.statusCode = 302; r.setHeader("location", "/vacature/projectcoordinator-leuven-1001"); r.end(); },
  "/naar-geheim": (r) => { r.statusCode = 302; r.setHeader("location", "/geheim/1"); r.end(); },
  "/naar-intern": (r) => { r.statusCode = 302; r.setHeader("location", "http://169.254.169.254/latest/meta-data"); r.end(); },
  "/lus": (r) => { r.statusCode = 302; r.setHeader("location", "/lus"); r.end(); },
  "/geheim/1": (r) => r.end(blad(null)),
  "/leeg": (r) => r.end('<html><body><div id="app"></div><script src="app.js"></script></body></html>'),
  "/weigert": (r) => { r.statusCode = 403; r.end("nee"); },
  "/groot": (r) => { r.setHeader("content-encoding", "gzip"); r.end(zlib.gzipSync(Buffer.alloc(8 * 1024 * 1024, "a"))); },
  "/traag": () => {},
};
const server = http.createServer((q, r) => {
  const pad = q.url.split("?")[0];
  bezoek.push(pad);
  r.setHeader("content-type", "text/html; charset=utf-8");
  const p = paginas[pad];
  if (!p) { r.statusCode = 404; return r.end("weg"); }
  p(r, `http://${q.headers.host}`);
});
await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
const basis = `http://127.0.0.1:${server.address().port}`;
const lokaal = { alleenOpenbaar: false };
test.after(() => { server.closeAllConnections(); server.close(); });
test.beforeEach(() => { vergeetRobots(); bezoek = []; });
const code = (c) => (e) => e.code === c;

test("leest alle velden van een vacature", async () => {
  const p = await lees(`${basis}/vacature/projectcoordinator-leuven-1001`, lokaal);
  const { beschrijving, ...v } = p.vacature;
  assert.deepEqual(v, { functie: "Junior projectcoördinator", bedrijf: "Studio Voorbeeld", plaatsen: ["3000 Leuven"], thuiswerk: false, contract: ["voltijds"], loon: "2600 tot 3000 EUR per maand", geplaatst: "2026-12-01", deadline: "2099-01-31", verlopen: false });
  assert.match(beschrijving, /- Planning opvolgen\n- Klanten spreken/);
  assert.match(p.tekst, /digitale projecten/);
  assert.doesNotMatch(p.tekst, /Cookiebeleid|Menu-item/);
});

test("leest ook gecomprimeerde, oudere en doorverwezen pagina's", async () => {
  assert.equal((await lees(`${basis}/gzip`, lokaal)).vacature.bedrijf, "Studio Voorbeeld");
  assert.match((await lees(`${basis}/latin`, lokaal)).tekst, /Coördinator één/);
  assert.match((await lees(`${basis}/doorverwijzing`, lokaal)).url, /projectcoordinator-leuven-1001$/);
});

test("geeft duidelijke fouten", async () => {
  for (const [pad, c] of [["/bestaat-niet", "niet_gevonden"], ["/weigert", "site_weigert"], ["/leeg", "geen_tekst"], ["/groot", "te_groot"], ["/lus", "te_veel_omleidingen"], ["/geheim/1", "niet_toegelaten"], ["/naar-geheim", "niet_toegelaten"]]) {
    await assert.rejects(lees(basis + pad, lokaal), code(c), pad);
  }
  assert.ok(!bezoek.includes("/geheim/1"), "verboden pagina mag niet opgevraagd worden");
  await assert.rejects(haalOp(`${basis}/traag`, { ...lokaal, maxTijd: 200 }), code("te_traag"));
});

test("bezoekt nooit een intern adres", async () => {
  for (const ip of ["127.0.0.1", "10.1.2.3", "172.16.0.1", "192.168.1.1", "169.254.169.254", "100.64.0.1", "0.0.0.0", "::1", "fe80::1", "fd00::1", "::ffff:127.0.0.1", "64:ff9b::7f00:1"]) assert.equal(isOpenbaarAdres(ip), false, ip);
  assert.equal(isOpenbaarAdres("1.1.1.1"), true);
  for (const u of [basis, "http://localhost/", "http://[::1]/", "http://2130706433/", "http://0x7f.1/", "http://[::ffff:127.0.0.1]/"]) await assert.rejects(haalOp(u), code("verboden_adres"), u);
  await assert.rejects(haalOp("https://1.1.1.1:8443/"), code("verboden_adres"));
  for (const u of ["file:///etc/passwd", "ftp://x.be", "javascript:alert(1)", "https://a:b@x.be", "", "http://"]) assert.throws(() => controleerAdres(u), (e) => e.status === 400, u);
  assert.equal(controleerAdres("studio.be/jobs").href, "https://studio.be/jobs");
  assert.equal(bezoek.length, 0);
});

test("slaat LinkedIn over en leest VDAB niet in bulk", () => {
  assert.throws(() => controleerLijst(new URL("https://be.linkedin.com/jobs/view/1")), code("site_geblokkeerd"));
  assert.throws(() => controleerLijst(new URL("https://www.vdab.be/x"), { bulk: true }), code("niet_in_bulk"));
  controleerLijst(new URL("https://www.vdab.be/x"));
  controleerLijst(new URL("https://nietlinkedin.com/"));
});

test("vindt links en leest meerdere pagina's", async () => {
  const l = await links(`${basis}/lijst`, { ...lokaal, zoek: "vacature" });
  assert.deepEqual(l.links.map((x) => new URL(x.url).pathname).sort(), ["/vacature/bakker-gent-1002", "/vacature/projectcoordinator-leuven-1001", "/vacature/projectcoordinator-oud-1003"]);
  const alles = await links(`${basis}/lijst`, lokaal);
  assert.ok(!alles.links.some((x) => /geheim|pdf|elders/.test(x.url)));
  const s = await site(`${basis}/lijst`, { ...lokaal, zoek: "vacature", max: 2, pauze: 0 });
  assert.equal(s.paginas.length, 2);
  assert.equal(s.gevonden, 3);
});

test("verzamelt vacatures van een bron en zoekt erin", async () => {
  const bronnen = [{ naam: "Studio", url: `${basis}/lijst`, plaats: "Leuven" }, { naam: "Dicht", url: `${basis}/weigert` }, { naam: "LinkedIn", url: "https://www.linkedin.com/jobs" }];
  const vorige = { vacatures: [{ url: "https://dicht.be/1", functie: "Oud", plaatsen: [], bron: "Dicht", gezien: new Date().toISOString() }, { url: "https://dicht.be/2", functie: "Te oud", plaatsen: [], bron: "Dicht", gezien: "2020-01-01" }] };
  const lijst = await verzamel(bronnen, vorige, { ...lokaal, pauze: 0 });
  assert.deepEqual(lijst.vacatures.map((v) => v.functie).sort(), ["Bakker", "Junior projectcoördinator", "Oud", "Accountmanager"].sort());
  const eigen = lijst.vacatures.find((v) => v.functie === "Accountmanager");
  assert.deepEqual([eigen.bedrijf, eigen.plaatsen], ["Studio", ["Leuven"]]);
  assert.ok(lijst.vacatures.every((v) => !("beschrijving" in v) && (v.kort || "").length <= 303));
  assert.deepEqual(lijst.bronnen.map((b) => b.status), ["site_weigert", "site_geblokkeerd", "ok"]);
  const functies = (vraag) => zoek(lijst, vraag).vacatures.map((v) => v.functie);
  assert.deepEqual(functies({ functie: "project coordinator", plaats: "Louvain" }), ["Junior projectcoördinator"]);
  assert.deepEqual(functies({ functie: "bakker", plaats: "Leuven" }), []);
  assert.equal(functies({ plaats: "Leuven" }).length, 2);
  assert.throws(() => zoek(lijst, { functie: " de " }), code("geen_zoekwoord"));
});

test("voegt dubbele vacatures samen", () => {
  const v = (url, functie, plaats) => ({ url, functie, bedrijf: "Interim X", plaatsen: [plaats] });
  const uit = zonderDubbels([v("a", "Project coördinator (m/v/x)", "3000 Leuven"), v("b", "Projectcoordinator", "Louvain"), v("c", "Projectcoördinator", "Gent")]);
  assert.deepEqual(uit.map((x) => [x.url, x.ookOp]), [["a", ["b"]], ["c", []]]);
});

test("de API vraagt een sleutel", async () => {
  const roep = async (headers, body, method = "POST") => {
    const uit = { status: 0, json: null };
    const res = { setHeader() {}, status(s) { uit.status = s; return this; }, json(j) { uit.json = j; } };
    await maakHandler(async (b) => ({ kreeg: b.url }))({ method, headers, body }, res);
    return uit;
  };
  delete process.env.KERN_LEZER_SLEUTEL;
  assert.equal((await roep({ "x-kern-sleutel": "" }, { url: "x" })).status, 500);
  process.env.KERN_LEZER_SLEUTEL = "test-".repeat(8);
  assert.equal((await roep({}, { url: "x" })).status, 401);
  assert.equal((await roep({ "x-kern-sleutel": "fout" }, { url: "x" })).status, 401);
  assert.equal((await roep({ "x-kern-sleutel": "test-".repeat(8) }, {}, "GET")).status, 405);
  assert.deepEqual((await roep({ "x-kern-sleutel": "test-".repeat(8) }, '{"url":"x"}')).json, { ok: true, kreeg: "x" });
  assert.equal((await roep({ "x-kern-sleutel": "test-".repeat(8) }, "{kapot")).status, 400);
});
