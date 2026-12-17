// Veel bedrijven gebruiken een wervingssysteem dat hun vacatures zelf als open
// lijst aanbiedt. Die lijst lezen is sneller, vollediger en netter dan elke
// pagina bezoeken. Elk systeem wordt hier omgezet naar dezelfde vorm
// (schema.org JobPosting), en vacature.js maakt er onze vaste velden van.
import { haalOp } from "./ophalen.js";
import { controleerToegang } from "./regels.js";
import { vindVacature } from "./vacature.js";

const naam = "([a-z0-9][a-z0-9_.-]{1,60})";
const GEEN_NAAM = /^(www|app|api|assets|static|cdn|embed|js|css|images?|help|support|developers?|docs|j|jobs?|careers|login|attachments)$/i;

const SYSTEMEN = {
  recruitee: {
    zoek: [new RegExp(`https?://${naam}\\.recruitee\\.com`, "gi")],
    adres: (b) => `${b.startsWith("http") ? b : `https://${b}.recruitee.com`}/api/offers/`,
    lees: (d) => lijst(d.offers).map((o) => post({
      titel: o.title, tekst: [o.description, o.requirements].filter(Boolean).join("\n"), url: o.careers_url, bedrijf: o.company_name,
      plaatsen: o.locations?.length ? o.locations.map((l) => ({ stad: l.city || l.name, land: l.country_code || l.country })) : [{ stad: o.city || o.location, land: o.country_code || o.country }],
      contract: String(o.employment_type_code || "").replace(/^fulltime.*/, "FULL_TIME").replace(/^parttime.*/, "PART_TIME"), thuis: o.remote, op: o.published_at, tot: o.close_at,
    })),
  },
  workable: {
    zoek: [new RegExp(`https?://apply\\.workable\\.com/${naam}`, "gi"), new RegExp(`https?://${naam}\\.workable\\.com`, "gi")],
    adres: (b) => `https://apply.workable.com/api/v1/widget/accounts/${b}?details=true`,
    lees: (d) => lijst(d.jobs).map((o) => post({ titel: o.title, tekst: o.description, url: o.url || o.shortlink, bedrijf: d.name, plaatsen: [{ stad: o.city, land: o.country }], contract: o.employment_type, thuis: o.telecommuting, op: o.published_on || o.created_at })),
  },
  greenhouse: {
    zoek: [new RegExp(`greenhouse\\.io/embed/job_board(?:/js)?\\?for=${naam}`, "gi"), new RegExp(`(?:job-boards|boards)(?:\\.eu)?\\.greenhouse\\.io/${naam}`, "gi")],
    adres: (b) => `https://boards-api.greenhouse.io/v1/boards/${b}/jobs?content=true`,
    lees: (d) => lijst(d.jobs).map((o) => post({ titel: o.title, tekst: o.content, url: o.absolute_url, bedrijf: o.company_name, plaatsen: [{ stad: o.location?.name }], op: o.first_published || o.updated_at })),
  },
  lever: {
    zoek: [new RegExp(`jobs(?:\\.eu)?\\.lever\\.co/${naam}`, "gi")],
    adres: (b) => `https://api.lever.co/v0/postings/${b}?mode=json`,
    lees: (d) => lijst(d).map((o) => post({ titel: o.text, tekst: [o.description, ...lijst(o.lists).map((l) => `<h3>${l.text}</h3><ul>${l.content}</ul>`), o.additional].filter(Boolean).join(""), url: o.hostedUrl, plaatsen: lijst(o.categories?.allLocations || o.categories?.location).map((stad) => ({ stad })), land: o.country, contract: o.categories?.commitment, thuis: o.workplaceType === "remote", op: o.createdAt })),
  },
  ashby: {
    zoek: [new RegExp(`jobs\\.ashbyhq\\.com/${naam}`, "gi")],
    adres: (b) => `https://api.ashbyhq.com/posting-api/job-board/${b}`,
    lees: (d) => lijst(d.jobs).filter((o) => o.isListed !== false).map((o) => post({ titel: o.title, tekst: o.descriptionHtml, url: o.jobUrl, plaatsen: [{ stad: o.location, land: o.address?.postalAddress?.addressCountry }, ...lijst(o.secondaryLocations).map((l) => ({ stad: l.location }))], contract: { FullTime: "FULL_TIME", PartTime: "PART_TIME", Intern: "INTERN", Contract: "CONTRACTOR", Temporary: "TEMPORARY" }[o.employmentType], thuis: o.isRemote, op: o.publishedAt })),
  },
  breezy: {
    zoek: [new RegExp(`https?://${naam}\\.breezy\\.hr`, "gi")],
    adres: (b) => `https://${b}.breezy.hr/json`,
    lees: (d) => lijst(d).map((o) => post({ titel: o.name, tekst: o.description, url: o.url, bedrijf: o.company?.name, plaatsen: [{ stad: o.location?.city || o.location?.name, land: o.location?.country?.id }], contract: o.type?.name, thuis: o.location?.is_remote, op: o.published_date })),
  },
};

const lijst = (x) => (Array.isArray(x) ? x : x == null || x === "" ? [] : [x]);

function post({ titel, tekst, url, bedrijf, plaatsen, land, contract, thuis, op, tot }) {
  const datum = op && !Number.isNaN(new Date(op).getTime()) ? new Date(op).toISOString() : undefined;
  return {
    url,
    job: {
      "@type": "JobPosting", title: titel, description: tekst || "", datePosted: datum, validThrough: tot || undefined,
      hiringOrganization: bedrijf ? { name: bedrijf } : undefined, employmentType: contract || undefined, jobLocationType: thuis ? "TELECOMMUTE" : undefined,
      jobLocation: lijst(plaatsen).filter((p) => p.stad || p.land).map((p) => ({ address: { addressLocality: p.stad || undefined, addressCountry: p.land || land || undefined } })),
    },
  };
}

// Welk systeem gebruikt deze jobpagina? Kijkt naar het adres, de links en de
// ingebouwde kaders.
export function vindFeed(html, url, kaders = []) {
  const alles = [url, ...kaders, html].join("\n").replace(/&amp;/g, "&").replace(/\\\//g, "/");
  for (const [soort, s] of Object.entries(SYSTEMEN)) {
    for (const r of s.zoek) for (const m of alles.matchAll(r)) if (!GEEN_NAAM.test(m[1])) return { soort, naam: m[1].replace(/\.$/, "") };
  }
  // Recruitee op een eigen domein, zoals careers.bedrijf.be
  if (/recruitee/i.test(html)) return { soort: "recruitee", naam: new URL(url).origin };
  return null;
}

// Geeft de vacatures van een feed, of gooit een fout als de feed niet antwoordt.
export async function leesFeed({ soort, naam }, opties = {}) {
  const s = SYSTEMEN[soort];
  const antwoord = await haalOp(s.adres(naam), { maxBytes: 20 * 1024 * 1024, maxTijd: 20_000, ...opties, accept: "application/json", controle: (u) => controleerToegang(u, { ...opties, bulk: true }) });
  if (antwoord.status !== 200) throw new Error(`feed ${antwoord.status}`);
  return s.lees(JSON.parse(antwoord.tekst)).map(({ url, job }) => ({ url, vacature: vindVacature([job]) })).filter((r) => r.url && r.vacature?.functie);
}
