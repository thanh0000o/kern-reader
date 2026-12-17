import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { lees, foto } from "../lib/lezer.js";
import { openBrowser, vindChrome } from "../lib/browser.js";
import { vindFeed, leesFeed } from "../lib/feeds.js";
import { verzamel, vacatureLinks, naarRij } from "../lib/verzamel.js";
import { ontdek } from "../lib/ontdek.js";
import { werkBij, zoekBedrijven } from "../lib/databank.js";
import { zelfKijken, zoekElders } from "../lib/zelfkijken.js";
import { vindVacature } from "../lib/vacature.js";
import { vergeetRobots } from "../lib/regels.js";
import { alleenOpen, vergeetControle } from "../lib/controle.js";

const lang = "Je werkt samen met klanten, ontwerpers en ontwikkelaars aan digitale projecten. ".repeat(6);
const code = (c) => (e) => e.code === c;
const chrome = { skip: vindChrome() ? false : "geen Chrome op deze computer" };

// Een kleine geldige pdf, met de hand opgebouwd.
function maakPdf(regels, gemaakt) {
  const inhoud = `BT /F1 12 Tf 14 TL 50 780 Td ${regels.map((r) => `(${r.replace(/[()\\]/g, "\\$&")}) Tj T*`).join(" ")} ET`;
  const delen = ["<</Type/Catalog/Pages 2 0 R>>", "<</Type/Pages/Kids[3 0 R]/Count 1>>", "<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>", `<</Length ${inhoud.length}>>stream\n${inhoud}\nendstream`, "<</Type/Font/Subtype/Type1/BaseFont/Helvetica/Encoding/WinAnsiEncoding>>"];
  let uit = "%PDF-1.4\n"; const plek = [];
  delen.forEach((d, i) => { plek.push(uit.length); uit += `${i + 1} 0 obj${d}endobj\n`; });
  const xref = uit.length;
  return Buffer.from(`${uit}xref\n0 6\n0000000000 65535 f \n${plek.map((p) => `${String(p).padStart(10, "0")} 00000 n \n`).join("")}trailer<</Size 6/Root 1 0 R${gemaakt ? `/Info<</CreationDate(D:${gemaakt.replace(/-/g, "")}120000)>>` : ""}>>\nstartxref\n${xref}\n%%EOF`, "latin1");
}
const geleden = (dagen) => new Date(Date.now() - dagen * 86400000).toISOString().slice(0, 10);
const pdfTekst = ["Administratief medewerker", "Plaats: Leuven", "Wat ga je doen: je verwerkt dossiers en helpt bezoekers aan het onthaal.", "Jouw profiel: je werkt nauwkeurig en spreekt vlot Nederlands.", "Wij bieden: een vast contract in een warm team.", "Solliciteer via onze website."];

const offers = { offers: [
  { title: "Verpleegkundige", description: `<p>${lang}</p>`, requirements: "<p>Diploma verpleegkunde</p>", careers_url: "https://zorg.recruitee.com/o/verpleegkundige", company_name: "Zorg Voorbeeld", city: "Gent", country_code: "BE", employment_type_code: "fulltime_permanent", published_at: `${geleden(10)} 10:00:00 UTC` },
  { title: "Oude vacature", description: lang, careers_url: "https://zorg.recruitee.com/o/oud", company_name: "Zorg Voorbeeld", city: "Gent", country_code: "BE", published_at: `${geleden(700)} 10:00:00 UTC` },
  { title: "Spontaan solliciteren", description: lang, careers_url: "https://zorg.recruitee.com/o/spontaan", company_name: "Zorg Voorbeeld", city: "Gent", country_code: "BE", published_at: `${geleden(10)} 10:00:00 UTC` },
  { title: "Nurse", description: lang, careers_url: "https://zorg.recruitee.com/o/nurse", company_name: "Zorg Voorbeeld", city: "Utrecht", country_code: "NL" },
] };
const script = (js) => `<!doctype html><html><head><title>Jobs</title></head><body><div id="app"></div><script>${js}</script></body></html>`;
let bezoek = [];
const json = (d) => (r) => { r.setHeader("content-type", "application/json"); r.end(JSON.stringify(d)); };
const paginas = {
  "/robots.txt": (r) => { r.setHeader("content-type", "text/plain"); r.end("User-agent: *\nDisallow: /geheim"); },
  "/vacatures/administratie.pdf": (r) => { r.setHeader("content-type", "application/pdf"); r.end(maakPdf(pdfTekst, geleden(20))); },
  "/vacatures/oude-job.pdf": (r) => { r.setHeader("content-type", "application/pdf"); r.end(maakPdf(pdfTekst, geleden(700))); },
  "/vacatures/job-zonder-datum.pdf": (r) => { r.setHeader("content-type", "application/pdf"); r.end(maakPdf(pdfTekst)); },
  "/scan.pdf": (r) => { r.setHeader("content-type", "application/pdf"); r.end(maakPdf([" "])); },
  "/kapot.pdf": (r) => { r.setHeader("content-type", "application/pdf"); r.end("%PDF-kapot"); },
  "/pdf-lijst": (r) => r.end(`<p>${lang}</p><a href="/vacatures/administratie.pdf">Vacature administratie</a><a href="/vacatures/oude-job.pdf">Vacature van vroeger</a><a href="/vacatures/job-zonder-datum.pdf">Vacature</a><a href="/privacy.pdf">Privacy vacatures</a>`),
  "/js": (r) => r.end(script(`document.getElementById("app").innerHTML = "<main><h1>Projectleider</h1><p>${lang}</p></main>"`)),
  "/js-lijst": (r) => r.end(script(`setTimeout(() => { document.getElementById("app").innerHTML = '<a href="/jobs/tuinier">Tuinier</a>' }, 200)`)),
  "/jobs/tuinier": (r) => r.end(script(`document.getElementById("app").innerHTML = "<main><h1>Tuinier</h1><p>Locatie: Mechelen</p><h2>Jouw profiel</h2><p>${lang}</p><h2>Wij bieden</h2><p>Solliciteer nu.</p></main>"`)),
  "/js-naar-geheim": (r) => r.end(script(`location.href = "/geheim"`)),
  "/geheim": (r) => r.end(`<p>${lang}</p>`),
  "/weigert": (r) => { r.statusCode = 403; r.end("nee"); },
  "/api/offers/": json(offers),
  "/recruitee": (r) => r.end(`<p>${lang}</p><script src="https://cdn.recruitee.com/x.js"></script>`),
  "/werken-bij-ons": (r) => r.end(`<p>${lang}</p><a href="/jobs/elektricien">Elektricien</a>`),
  "/jobs/elektricien": (r) => r.end(`<title>Elektricien</title><main><h1>Elektricien</h1><p>Locatie: Gent</p><h2>Jouw profiel</h2><p>${lang}</p><h2>Wij bieden</h2><p>Solliciteer nu.</p></main>`),
  "/vacature/open-1234": (r) => r.end(`<h1>Bakker</h1><p>${lang}</p><p>Solliciteer nu.</p>`),
  "/vacature/weg-1235": (r) => { r.statusCode = 302; r.setHeader("location", "/werken-bij-ons"); r.end(); },
  "/vacature/hernoemd-1236": (r) => { r.statusCode = 301; r.setHeader("location", "/nl/vacature/1236-bakker"); r.end(); },
  "/nl/vacature/1236-bakker": (r) => r.end(`<h1>Bakker</h1><p>${lang}</p>`),
  "/vacature/dicht-1237": (r) => r.end(`<h1>Bakker</h1><p>Deze vacature is helaas niet meer beschikbaar.</p><p>${lang}</p>`),
  "/storing-lijst": (r) => r.end(`<p>${lang}</p><a href="/jobs/elektricien">A</a><a href="/jobs/storing">B</a><a href="/jobs/verwijderd">C</a>`),
  "/jobs/storing": (r) => { r.statusCode = 503; r.end("even niet"); },
  "/leeg": (r) => r.end(`<p>${lang}</p>`),
  "/start": (r) => r.end(`<nav><a href="/over">Over ons</a><a href="https://www.linkedin.com/company/x/jobs">Jobs</a><a href="/werken-bij-ons">Werken bij ons</a><a href="/nieuws/jobs-in-de-zorg">Nieuws over een heel lange titel met jobs in de zorg erin</a></nav><p>${lang}</p>`),
};
const server = http.createServer((q, r) => {
  const u = new URL(q.url, "http://x");
  bezoek.push(u.pathname);
  r.setHeader("content-type", "text/html; charset=utf-8");
  if (u.pathname === "/sparql") {
    const w = (naam, site, sector) => ({ naam: { value: naam }, site: { value: site }, plaats: { value: "Gent" }, sectoren: { value: sector || "" } });
    return r.end(JSON.stringify({ results: { bindings: [w("Ziekenhuis Voorbeeld", `${basis}/start`, "gezondheidszorg"), w("Dicht NV", `${basis}/weigert`), w("Weg NV", `${basis}/bestaat-niet`), w("Al Gekend", "https://algekend.be"), w("Weg NV", `${basis}/dubbel`)] } }));
  }
  const p = paginas[u.pathname];
  if (!p) { r.statusCode = 404; return r.end("weg"); }
  p(r);
});
await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
const basis = `http://127.0.0.1:${server.address().port}`;
const lokaal = { alleenOpenbaar: false };
test.after(() => { server.closeAllConnections(); server.close(); });
test.beforeEach(() => { vergeetRobots(); bezoek = []; });

test("leest een pdf en herkent er een vacature in", async () => {
  const p = await lees(`${basis}/vacatures/administratie.pdf`, lokaal);
  assert.match(p.tekst, /Administratief medewerker[\s\S]*Solliciteer/);
  assert.equal("titels" in p, false);
  await assert.rejects(lees(`${basis}/scan.pdf`, lokaal), code("geen_tekst"));
  await assert.rejects(lees(`${basis}/kapot.pdf`, lokaal), code("pdf_onleesbaar"));
  const uit = await verzamel([{ naam: "Gemeente", url: `${basis}/pdf-lijst` }], undefined, { ...lokaal, pauze: 0 });
  assert.deepEqual(uit.vacatures.map((v) => [v.functie, v.plaatsen]), [["Administratief medewerker", ["Leuven"]]]);
  assert.equal(uit.bronnen[0].oude_pdf, 2);
});

test("vindt een goede titel voor een pdf", () => {
  const rij = (naam, titels, tekst) => naarRij({ url: `https://x.be/uploads/${naam}.pdf`, vacature: null, taal: null, titels, tekst, inhoudTekst: tekst, pdf: { datum: "2026-12-01" } }, { naam: "Solidar", plaats: "Brussel" }, "2026-12-16").functie;
  const rest = `${lang} Jouw profiel: nauwkeurig. Wij bieden: een contract. Solliciteer nu.`;
  assert.equal(rij("job-ad_communications-and-membership-coordinator-kopie-1", ["Coordinator!"], `We zoeken een Communications and Membership\nCoordinator! ${rest}`), "Communications and Membership Coordinator");
  assert.equal(rij("Vacature_Data_en_AI_analist", ["Vacature Data- en AI-analist"], `Vacature Data- en AI-analist ${rest}`), "Data- en AI-analist");
  assert.equal(rij("vacature-bakker", ["Waarom kiezen voor X?", "Bakker"], `Bakker ${rest}`), "Bakker");
});

test("herkent wervingssystemen aan links, kaders en eigen domeinen", () => {
  const f = (html, url = "https://bedrijf.be/jobs", kaders) => vindFeed(html, url, kaders);
  assert.deepEqual(f('<a href="https://acme.recruitee.com/o/x">'), { soort: "recruitee", naam: "acme" });
  assert.deepEqual(f('<script src="https://boards.greenhouse.io/embed/job_board/js?for=acme"></script>'), { soort: "greenhouse", naam: "acme" });
  assert.deepEqual(f("", undefined, ["https://jobs.ashbyhq.com/acme?embed=js"]), { soort: "ashby", naam: "acme" });
  assert.deepEqual(f('{"u":"https:\\/\\/jobs.lever.co\\/acme\\/123"}'), { soort: "lever", naam: "acme" });
  assert.deepEqual(f('<link href="https://cdn.recruitee.com/a.css">', "https://careers.acme.be/nl"), { soort: "recruitee", naam: "https://careers.acme.be" });
  assert.equal(f('<a href="https://www.workable.com/">Workable</a> <a href="https://app.breezy.hr/x">'), null);
});

test("gebruikt de open lijst van een bedrijf en houdt België over", async () => {
  const jobs = await leesFeed({ soort: "recruitee", naam: basis }, lokaal);
  assert.deepEqual(jobs[0].vacature.contract, ["voltijds"]);
  assert.match(jobs[0].vacature.beschrijving, /Diploma verpleegkunde/);
  const uit = await verzamel([{ naam: "Zorg", url: `${basis}/recruitee` }], undefined, { ...lokaal, pauze: 0 });
  assert.deepEqual(uit.vacatures.map((v) => [v.functie, v.bedrijf, v.plaatsen, v.geplaatst]), [["Verpleegkundige", "Zorg Voorbeeld", ["Gent"], geleden(10)]]);
  assert.equal(uit.bronnen[0].via, "recruitee");
  assert.equal(uit.bronnen[0].buitenland, 1);
  assert.deepEqual([uit.bronnen[0].te_oud, uit.bronnen[0].geen_vacature], [1, 1]);
});

test("ontdekt werkgevers, ook wie ons weigert, en onthoudt wie al bekeken is", async () => {
  const opties = { ...lokaal, wikidata: `${basis}/sparql`, pauze: 0 };
  const een = await ontdek(undefined, [{ naam: "Al Gekend", url: "https://algekend.be/jobs" }], opties);
  assert.deepEqual(een.stand.bronnen.map((b) => [b.naam, new URL(b.url).pathname, b.dicht || false]), [["Dicht NV", "/weigert", true], ["Ziekenhuis Voorbeeld", "/werken-bij-ons", false]]);
  assert.deepEqual(een.stand.bronnen[1].sectoren, ["gezondheidszorg"]);
  assert.deepEqual(een.verslag, { werkgevers: 4, bekeken: 3, jobpagina: 1, dicht: 1, zonder: 1 });
  assert.equal((await ontdek(een.stand, [], opties)).verslag.bekeken, 1);
});

test("raadt aan om zelf te kijken als we niet kunnen lezen", () => {
  const b = (naam, meer) => ({ naam, url: `https://${naam}.be`, plaatsen: ["Leuven"], sectoren: [], openVacatures: 0, status: "ok", ...meer });
  const lijst = [b("zorg", { status: "niet_toegelaten", sectoren: ["gezondheidszorg"] }), b("stil", { sectoren: ["media"] }), b("echtleeg", { leesbaar: "leeg" }), b("werft", { openVacatures: 3 }), b("weg", { status: "niet_gevonden" }), b("ver", { plaatsen: ["Luik"], sectoren: ["brouwerij"], status: "site_weigert" })];
  const n = (v) => zelfKijken(lijst, v).map((x) => x.naam);
  assert.deepEqual(n({ plaats: "Louvain" }), []);
  assert.deepEqual(n({ functie: "Verpleegkundige", plaats: "Louvain" }), ["zorg"]);
  assert.deepEqual(n({ sector: "gezondheid" }), ["zorg"]);
  assert.deepEqual(zelfKijken([b("azvoorbeeld", { sectoren: ["ziekenhuis"], status: "site_weigert" })], { sector: "gezondheidszorg" }).map((x) => x.naam), ["azvoorbeeld"]);
  assert.deepEqual(n({ functie: "kok", plaats: "Liège" }), ["ver"]);
  assert.match(zelfKijken(lijst, { sector: "zorg" })[0].melding, /Kijk zelf even/);
  assert.equal(new URL(zoekElders({ functie: "kok & bakker", plaats: "Gent" })[1].url).searchParams.get("keywords"), "kok & bakker");
  assert.deepEqual(zoekElders({}), []);
});

test("laat jobs in het buitenland uit een feed zonder land weg", () => {
  const rij = (stad) => naarRij({ url: "https://x/1", uitFeed: true, tekst: lang, vacature: vindVacature([{ "@type": "JobPosting", title: "Engineer", description: lang, jobLocation: [{ address: { addressLocality: stad } }] }]) }, { naam: "X" }, "2026-12-16");
  assert.equal(rij("Glasgow (UK)"), "buitenland");
  assert.equal(rij("Springfield"), "buitenland");
  assert.equal(typeof rij("Leuven (BE)"), "object");
});

test("houdt een databank bij van bedrijven en vroegere vacatures", () => {
  const v = (url, meer) => ({ url, functie: "F", bedrijf: "Acme", plaatsen: ["Gent"], bron: "Acme", gezien: "2026-12-01T00:00:00Z", ...meer });
  const bronnen = [{ naam: "Acme", url: "https://acme.be/jobs" }, { naam: "Leeg", url: "https://leeg.be", plaats: "Brussel" }];
  const lijst = { bijgewerkt: "2026-12-17T10:00:00Z", vacatures: [v("b"), v("c")], bronnen: [{ naam: "Acme", status: "ok", via: "recruitee" }] };
  const uit = werkBij({ vacatures: [v("a", { eerstGezien: "2026-11-01" }), v("b", { eerstGezien: "2026-11-05" })] }, lijst, bronnen);
  assert.deepEqual(lijst.vacatures.map((x) => x.eerstGezien), ["2026-11-05", "2026-12-17"]);
  assert.deepEqual(uit.archief.map((a) => [a.url, a.eerstGezien, a.laatstGezien]), [["a", "2026-11-01", "2026-12-01"]]);
  assert.deepEqual([uit.bedrijven[0].openVacatures, uit.bedrijven[0].vroegereVacatures], [2, 1]);
  assert.deepEqual(zoekBedrijven(uit.bedrijven, { plaats: "Bruxelles" }).bedrijven.map((b) => b.naam), ["Leeg"]);
  assert.equal(zoekBedrijven(uit.bedrijven, { metVacatures: true }).gevonden, 1);
});

test("leest pagina's met JavaScript en maakt een screenshot", chrome, async () => {
  assert.match((await lees(`${basis}/js`, lokaal)).tekst, /digitale projecten/);
  await assert.rejects(lees(`${basis}/js`, { ...lokaal, browser: null }), code("geen_tekst"));
  const f = await foto(`${basis}/js`, lokaal);
  assert.equal(f.foto.subarray(1, 4).toString(), "PNG");
  assert.equal(f.foto.readUInt32BE(16), 1280);
  const browser = await openBrowser(lokaal);
  try {
    const uit = await verzamel([{ naam: "Groen", url: `${basis}/js-lijst` }], undefined, { ...lokaal, pauze: 0, browser });
    assert.deepEqual(uit.vacatures.map((v) => [v.functie, v.plaatsen]), [["Tuinier", ["Mechelen"]]]);
    assert.equal(uit.bronnen[0].via, "browser");
  } finally { await browser.sluit(); }
});

test("de browser volgt dezelfde regels", chrome, async () => {
  const los = await openBrowser(lokaal), streng = await openBrowser();
  try {
    await assert.rejects(los.haal(`${basis}/geheim`), code("niet_toegelaten"));
    await assert.rejects(los.haal(`${basis}/weigert`), code("site_weigert"));
    await assert.rejects(los.haal("https://www.linkedin.com/jobs"), code("site_geblokkeerd"));
    await los.haal(`${basis}/js-naar-geheim`).catch(() => {});
    assert.ok(!bezoek.includes("/geheim"), "een script mag ons niet naar een verboden pagina brengen");
    bezoek = [];
    // Ook als de regels van de site al gekend zijn, houdt het doorgeefluik een intern adres tegen.
    await assert.rejects(streng.haal(`${basis}/js`), code("niet_bereikbaar"));
    vergeetRobots();
    await assert.rejects(streng.haal(`${basis}/js`), code("verboden_adres"));
    await assert.rejects(streng.foto("http://localhost/"), code("verboden_adres"));
    assert.deepEqual(bezoek, []);
  } finally { await los.sluit(); await streng.sluit(); }
});

test("volgt één klik verder naar de echte lijst en laat rommel weg", async () => {
  const uit = await verzamel([{ naam: "Ver", url: `${basis}/start` }], undefined, { ...lokaal, pauze: 0 });
  assert.deepEqual(uit.vacatures.map((v) => v.functie), ["Elektricien"]);
  const l = (h) => vacatureLinks(h, "https://x.be/careers");
  assert.deepEqual(l('<a href="/careers/frequently-asked-questions">x</a><a href="/careers/available-jobs">x</a><a href="/careers/innovators-day">x</a>'), []);
  assert.deepEqual(l('<a href="/jobs/detail?jobid=123&utm=1">x</a>'), ["https://x.be/jobs/detail?jobid=123&utm=1"]);
});

test("slaat pdf's over die geen vacature zijn", () => {
  assert.deepEqual(vacatureLinks('<a href="/docs/vacature-kok.pdf">Kok</a><a href="/docs/vacature-privacy.pdf">x</a><a href="/jobs/jaarverslag.pdf">Jaarverslag</a>', "https://x.be/"), ["https://x.be/docs/vacature-kok.pdf"]);
});

test("houdt een vacature een week bij als haar pagina even niet werkt", async () => {
  const rij = (pad, dagen) => ({ url: `${basis}${pad}`, functie: pad, bron: "X", plaatsen: [], gezien: new Date(Date.now() - dagen * 86400000).toISOString() });
  const draai = async (dagen) => (await verzamel([{ naam: "X", url: `${basis}/storing-lijst` }], { vacatures: [rij("/jobs/storing", dagen), rij("/jobs/verwijderd", dagen)] }, { ...lokaal, pauze: 0 })).vacatures.map((v) => v.functie);
  assert.deepEqual(await draai(2), ["/jobs/storing", "Elektricien"]);
  assert.deepEqual(await draai(9), ["Elektricien"]);
  const leeg = async (dagen) => (await verzamel([{ naam: "X", url: `${basis}/leeg` }], { vacatures: [rij("/jobs/a", dagen)] }, { ...lokaal, pauze: 0 })).vacatures.length;
  assert.deepEqual([await leeg(2), await leeg(9)], [1, 0]);
});

test("kijkt vlak voor het tonen of een vacature nog open staat", async () => {
  vergeetControle();
  const v = ["vacature/open-1234", "vacature/weg-1235", "vacature/hernoemd-1236", "vacature/dicht-1237", "vacature/bestaat-niet-9", "weigert"].map((p) => ({ url: `${basis}/${p}` }));
  const uit = await alleenOpen(v, lokaal);
  assert.deepEqual(uit.vacatures.map((x) => [new URL(x.url).pathname, x.nagekeken]), [["/vacature/open-1234", true], ["/vacature/hernoemd-1236", true], ["/weigert", false]]);
  assert.equal(uit.gesloten, 3);
  assert.equal((await alleenOpen(v, { ...lokaal, max: 1 })).vacatures.length, 1);
});
