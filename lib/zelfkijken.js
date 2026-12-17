// Wat Kern aanraadt als we zelf niet kunnen kijken.
// 1. Bedrijven die bij de zoekopdracht passen maar waarvan we de vacatures niet
//    konden lezen: de gebruiker krijgt de link en kijkt zelf.
// 2. Links naar de grote jobsites met de zoekopdracht al ingevuld. Die sites
//    lezen we niet, we openen ze alleen voor de gebruiker.
import { simpel, varianten } from "./plaats.js";

// Van een functie naar de sector waar je ze vindt.
const SECTOR = [
  [/gezondheid|\bzorg|verpleeg|zorgkundig|arts|dokter|kinesist|vroedvrouw|paramed|laborant|apothe|nurse/, "ziekenhuis kliniek gezondheidszorg"],
  [/leerkracht|leraar|docent|onderwijs|lector|onderzoeker|doctora|teacher/, "universiteit hogeschool onderwijs onderzoeksinstituut"],
  [/museum|cultuur|curator|kunst|erfgoed/, "museum cultuur kunst"],
  [/winkel|verkoper|kassa|retail|store/, "winkelketen supermarktketen detailhandel"],
  [/\bkok\b|keuken|horeca|brouwer|voeding|chef-kok/, "brouwerij voeding horeca"],
  [/bank|krediet|boekhoud|accountant|verzeker|finance/, "bank verzekering financiele"],
  [/developer|ontwikkelaar|software|programmeur|data|\bit\b|engineer/, "software informatica digitaal technologie"],
  [/marketing|communicatie|reclame|designer|ontwerper|content|project/, "reclame digitaal marketing communicatie media uitgeverij"],
];
const GEWEIGERD = ["niet_toegelaten", "site_weigert", "site_geblokkeerd", "niet_in_bulk"];

export function zelfKijken(bedrijven, { functie = "", plaats = "", sector = "", max = 5 } = {}) {
  const waar = simpel(plaats).slice(0, 100).split(/[^a-z-]+/).filter((w) => w.length > 2);
  const woorden = [...new Set(simpel(`${sector} ${SECTOR.filter(([r]) => r.test(simpel(sector || functie))).map(([, s]) => s).join(" ")}`).slice(0, 300).split(/[^a-z0-9]+/).filter((w) => w.length > 3))];
  const uit = [];
  for (const b of bedrijven) {
    if (b.openVacatures || b.leesbaar === "leeg") continue;
    const dicht = GEWEIGERD.includes(b.status);
    if (!dicht && b.status !== "ok") continue; // site onbereikbaar of weg: niet aanraden
    const hier = simpel((b.plaatsen || []).join(" ; "));
    if (waar.length && !waar.some((w) => varianten(w).some((v) => hier.includes(v)))) continue;
    const over = simpel([b.naam, ...(b.sectoren || [])].join(" ; "));
    const past = woorden.filter((w) => over.includes(w) || over.split(/[^a-z0-9]+/).some((o) => o.length > 4 && w.startsWith(o.slice(0, 6)))).length;
    if (!past) continue; // alleen aanraden wat bij de vraag past
    uit.push({ punten: past * 2 + (dicht ? 1 : 0), bedrijf: { naam: b.naam, url: b.url, plaatsen: b.plaatsen, sectoren: b.sectoren || [], reden: dicht ? "niet_leesbaar" : "niets_gevonden",
      melding: dicht ? `${b.naam} laat ons de vacatures niet lezen. Kijk zelf even of er iets voor jou bij staat.` : `Bij ${b.naam} vonden we geen vacatures, maar misschien misten we er een. Kijk zelf even op hun jobpagina.` } });
  }
  return uit.sort((a, b) => b.punten - a.punten).slice(0, Math.min(Math.max(0, Number(max) || 5), 20)).map((u) => u.bedrijf);
}

export function zoekElders({ functie = "", plaats = "" } = {}) {
  const f = encodeURIComponent(String(functie).trim().slice(0, 100)), p = encodeURIComponent(String(plaats).trim().slice(0, 60) || "België");
  if (!f) return [];
  return [
    { naam: "VDAB", url: `https://www.vdab.be/vindeenjob/vacatures?trefwoord=${f}${plaats ? `&locatie=${p}` : ""}` },
    { naam: "LinkedIn", url: `https://www.linkedin.com/jobs/search/?keywords=${f}&location=${p}` },
    { naam: "Indeed", url: `https://be.indeed.com/jobs?q=${f}&l=${p}` },
  ];
}
