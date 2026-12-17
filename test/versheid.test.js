import test from "node:test";
import assert from "node:assert/strict";
import { beoordeel, vindDatums } from "../lib/versheid.js";
import { verwerkPagina } from "../lib/lezer.js";
import { naarRij } from "../lib/verzamel.js";
import { zoek } from "../lib/zoek.js";
import { isDoorgestuurd } from "../lib/controle.js";

const nu = new Date("2026-12-17T12:00:00Z");
const uit = (v) => { const r = beoordeel(v, nu); return r.reden || r.deadline || r.geplaatst || "open"; };
const tekst = (t) => uit({ tekst: t });
const lang = "Je werkt samen met klanten, ontwerpers en ontwikkelaars aan digitale projecten. ".repeat(6);

test("gooit oude en verlopen vacatures weg", () => {
  assert.equal(uit({ geplaatst: "2024-06-01" }), "te_oud");
  assert.equal(uit({ geplaatst: "2026-06-10" }), "te_oud");
  assert.equal(uit({ geplaatst: "2026-06-20" }), "2026-06-20");
  assert.equal(uit({ deadline: "2026-12-16" }), "verlopen");
  assert.equal(uit({ deadline: "2026-12-17" }), "2026-12-17");
  assert.equal(uit({}), "open");
});

test("leest de uiterste datum uit de tekst, in drie talen", () => {
  assert.equal(tekst("Solliciteer vóór 15 januari 2027 via onze website."), "2027-01-15");
  assert.equal(tekst("Kandidaturen worden verwacht uiterlijk op 30/09/2025."), "verlopen");
  assert.equal(tekst("Solliciteren kan tot en met 15 januari."), "2027-01-15");
  assert.equal(tekst("Solliciteren kan tot en met 30 september."), "verlopen");
  assert.equal(tekst("Please apply before March 3rd, 2025."), "verlopen");
  assert.equal(tekst("Date de clôture des candidatures : 1er février 2027"), "2027-02-01");
  assert.equal(tekst("**Deadline:** 5-1-2027"), "2027-01-05");
});

test("verwart een uiterste datum niet met andere datums", () => {
  assert.equal(tekst("Solliciteer nu! Gepubliceerd op 12 november 2026"), "2026-11-12");
  assert.equal(tekst("Solliciteer nu - geplaatst op 12/11/2024"), "te_oud");
  assert.equal(tekst("We zoeken kandidaten. Sinds 1 januari 2023 horen we bij een grotere groep."), "open");
  assert.equal(tekst("Solliciteer en begin te werken rond 1 oktober."), "open");
  assert.equal(tekst("Indiensttreding: 1 september 2025"), "te_oud");
  assert.equal(tekst("Startdatum: 1 februari 2027"), "open");
  assert.deepEqual(vindDatums("31 februari 2026 en 2 mei 2026", nu).map((d) => d.datum), ["2026-05-02"]);
});

test("herkent een gesloten vacature, en laat een open vacature met rust", () => {
  for (const t of ["Deze vacature is niet meer beschikbaar.", "De vacature is intussen ingevuld.", "Solliciteren is niet langer mogelijk.", "This job is no longer available.", "The position has been filled.", "Cette offre n'est plus disponible.", "Ce poste est pourvu."]) assert.equal(tekst(t), "gesloten", t);
  for (const t of ["De functie kan ingevuld worden vanuit Gent.", "De functie is ingevuld door een team van drie.", "De vacature wordt afgesloten op 5 januari 2027.", "Een job die nooit verveelt.", "We are no longer a small company.", "Les candidatures seront clôturées le 5 janvier 2027."]) assert.notEqual(tekst(t), "gesloten", t);
});

test("vertrouwt een pdf alleen met bewijs dat hij recent is", () => {
  const pdf = (datum, url = "https://x.be/vacature.pdf", t = "") => uit({ tekst: t, pdf: { datum }, url });
  assert.equal(pdf(null), "oude_pdf");
  assert.equal(pdf("2024-03-01"), "oude_pdf");
  assert.equal(pdf("2026-11-01"), "open");
  assert.equal(pdf(null, "https://x.be/uploads/2026/12/vacature.pdf"), "open");
  assert.equal(pdf("2026-11-01", "https://x.be/uploads/2024/12/vacature.pdf"), "oude_pdf");
  assert.equal(pdf(null, undefined, "Solliciteer voor 10 januari 2027."), "2027-01-10");
});

test("kijkt hoe oud de pagina is als er geen datum bij staat", () => {
  const rij = (gemaakt, aangepast) => naarRij(verwerkPagina(`<head><meta property="article:published_time" content="${gemaakt}T10:00:00+00:00"><script type="application/ld+json">{"@graph":[{"@type":"WebPage","dateModified":"${aangepast}T10:00:00Z"}]}</script><title>Bakker</title></head><main><h1>Bakker</h1><p>Locatie: Gent</p><h2>Jouw profiel</h2><p>${lang}</p><h2>Wij bieden</h2><p>Solliciteer nu.</p></main>`, "https://x.be/jobs/bakker", true), { naam: "X" }, nu.toISOString());
  assert.equal(rij("2023-02-01", "2023-02-01"), "te_oud");
  assert.equal(rij("2023-02-01", "2026-12-01"), "te_oud");
  assert.equal(rij("2026-03-01", "2026-12-01").functie, "Bakker");
  assert.equal(rij("2026-11-01", "2026-11-01").functie, "Bakker");
});

test("toont niets uit een lijst die niemand nog ververst", () => {
  const v = (url, gezien) => ({ url, functie: "Bakker", bedrijf: url, plaatsen: ["Gent"], contract: [], kort: "", gezien });
  assert.deepEqual(zoek({ vacatures: [v("a", "2026-12-16T00:00:00Z"), v("b", "2026-11-01T00:00:00Z")] }, { functie: "bakker" }, nu).vacatures.map((x) => x.url), ["a"]);
});

test("merkt dat een vacature naar het overzicht doorstuurt", () => {
  assert.equal(isDoorgestuurd("https://x.be/jobs/bakker", "https://x.be/jobs"), true);
  assert.equal(isDoorgestuurd("https://x.be/jobs/bakker", "https://www.x.be/nl/jobs/bakker/"), false);
  assert.equal(isDoorgestuurd("https://x.be/jobs/bakker-12345", "https://x.be/job/12345-boulanger"), false);
  assert.equal(isDoorgestuurd("https://x.be/fr/stagiaire-%C3%A0-la-brasserie/", "https://x.be/fr/vacature/stagiaire-à-la-brasserie"), false);
});
