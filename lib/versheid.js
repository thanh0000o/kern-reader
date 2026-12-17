// Staat een vacature nu echt open? Liever een vacature missen dan iemand laten
// solliciteren op een job van twee jaar geleden. De regels:
// - de uiterste datum is voorbij, of de tekst zegt dat ze gesloten is: weg
// - langer dan zes maanden geleden geplaatst: weg, ook als ze er nog op staat
// - de pagina zelf is al lang niet meer aangeraakt: weg
// - de startdatum is al lang voorbij: weg
// - een pdf zonder bewijs dat hij recent is: weg
// - geen enkele datum te vinden: alleen zolang ze op de jobpagina van het
//   bedrijf staat, en nooit langer dan zes maanden (zie verzamel.js)
import { simpel } from "./plaats.js";

const DAG = 24 * 60 * 60 * 1000;
export const MAX_DAGEN = 183;

const MAAND = {};
["januari january janvier jan", "februari february fevrier feb fevr", "maart march mars mrt mar", "april avril apr avr", "mei may mai", "juni june juin jun", "juli july juillet jul juil", "augustus august aout aug", "september septembre sept sep", "oktober october octobre okt oct", "november novembre nov", "december decembre dec"]
  .forEach((w, i) => w.split(" ").forEach((m) => { MAAND[m] = i + 1; }));
const NAMEN = Object.keys(MAAND).sort((a, b) => b.length - a.length).join("|");
const DATUM = new RegExp(`\\b(?:(20\\d\\d)-(\\d{2})-(\\d{2})|(\\d{1,2}) ?[/.-] ?(\\d{1,2}) ?[/.-] ?(20\\d\\d)|(\\d{1,2})(?:er|st|nd|rd|th|ste|de)?(?: of)? (${NAMEN})\\b\\.?,?(?: (20\\d\\d))?|(${NAMEN})\\.? (\\d{1,2})(?:st|nd|rd|th)?,? (20\\d\\d))(?!\\d)`, "g");

const dag = (t) => new Date(t).toISOString().slice(0, 10);
const iso = (j, m, d) => {
  const t = new Date(Date.UTC(j, m - 1, d));
  return t.getUTCMonth() === m - 1 && t.getUTCDate() === Number(d) ? dag(t) : null;
};
// "Solliciteer voor 15 januari" zonder jaar: het jaar waarin die dag het dichtst bij vandaag ligt.
const dichtst = (m, d, nu) => [-1, 0, 1].map((x) => iso(nu.getUTCFullYear() + x, m, d)).filter(Boolean).sort((a, b) => Math.abs(Date.parse(a) - nu) - Math.abs(Date.parse(b) - nu))[0] || null;
const plat = (t) => simpel(t).replace(/[’`]/g, "'").replace(/[*_\\#|]/g, " ").replace(/\s+/g, " ");

// Alle datums in een tekst, met de woorden uit dezelfde zin die ervoor staan.
export function vindDatums(tekst, nu = new Date()) {
  const t = plat(tekst), uit = [];
  for (const m of t.matchAll(DATUM)) {
    const zonderJaar = Boolean(m[7] && !m[9]);
    const datum = m[1] ? iso(m[1], m[2], m[3]) : m[4] ? iso(m[6], m[5], m[4]) : zonderJaar ? dichtst(MAAND[m[8]], m[7], nu) : m[7] ? iso(m[9], MAAND[m[8]], m[7]) : iso(m[12], MAAND[m[10]], m[11]);
    if (datum) uit.push({ datum, zonderJaar, ervoor: t.slice(Math.max(0, m.index - 90), m.index).split(/[.!?] /).pop() });
  }
  return uit;
}

const UITERST = /sollicit|kandida|deadline|inschrijv|uiterste|uiterlijk|reageer|reageren|candidat|postul|clotur|au plus tard|\bapply|applications?\b|closing date|\bcv\b/;
const TOT = /\b(voor|tegen|tot|tot en met|t\/m|uiterlijk|uiterlijk op|deadline ?:?|before|by|until|avant le|jusqu'au|au plus tard le|closing date ?:?)( (op|de|the|is|maandag|dinsdag|woensdag|donderdag|vrijdag|zaterdag|zondag|monday|tuesday|wednesday|thursday|friday|saturday|sunday|lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche))* ?$/;
const GEPLAATST = /\b(geplaatst|gepubliceerd|gepost|publicatiedatum|online sinds|posted|published|publiee?|date de publication|mise en ligne)\b[^0-9]{0,25}$/;
const START = /\b(indiensttreding|startdatum|start date|date de debut|entree en (fonction|service)|in dienst|start|starten|starting)\b[^0-9]{0,20}$/;

// Alleen zinnen die zeggen dat het voorbij is. "De functie kan ingevuld worden
// in Gent" en "de vacature wordt afgesloten op 5 januari" tellen dus niet.
const AL = "(?:(?:al|reeds|nu|intussen|ondertussen|inmiddels|helaas|jammer genoeg|now|already|unfortunately|malheureusement|deja|desormais) )*";
const GESLOTEN = [
  new RegExp(`\\b(?:vacature|job|functie|positie|sollicitaties|inschrijvingen)\\b(?: \\w+){0,3} (?:is|zijn|werd|staat) ${AL}(?:gesloten|afgesloten|ingevuld|vervuld|verlopen|offline|niet (?:meer|langer) (?:beschikbaar|open|actief|online|mogelijk))(?! (?:door|op|via|met|in|voor|vanaf|worden|te)\\b)`),
  /\b(?:solliciteren|reageren) (?:is|kan) (?:helaas )?niet (?:meer|langer)\b/,
  new RegExp(`\\b(?:vacancy|job|position|role|posting|offer)\\b(?: \\w+){0,3} (?:is|has|was) ${AL}(?:no longer (?:available|open|active|accepting)|been (?:filled|closed)|closed|expired|filled)(?! (?:by|on|with|to)\\b)`),
  /\bno longer accepting applications\b|\bapplications are (?:now )?closed\b(?! on)/,
  new RegExp(`\\b(?:offre|poste|emploi|annonce)\\b(?: [\\w']+){0,3} (?:est|a ete|n'est) ${AL}(?:pourvue?|cloturee?|expiree?|plus (?:disponible|d'actualite|active|en ligne))`),
];

// Geeft { reden } als de vacature niet meer telt. Anders { geplaatst, deadline },
// aangevuld met wat we in de tekst zelf vonden.
export function beoordeel({ tekst = "", geplaatst = null, deadline = null, pdf = null, pagina = null, kop = "", url = "" }, nu = new Date()) {
  const vandaag = dag(nu), grens = dag(nu - MAX_DAGEN * DAG), jaarGeleden = dag(nu - 365 * DAG);
  if (deadline && deadline < vandaag) return { reden: "verlopen" };
  if (geplaatst && geplaatst < grens) return { reden: "te_oud" };
  // Wanneer is de pagina gemaakt en het laatst aangepast?
  if (!geplaatst && pagina) {
    const laatst = [pagina.gemaakt, pagina.aangepast].filter(Boolean).sort().pop();
    if (laatst && (laatst < grens || (pagina.gemaakt && pagina.gemaakt < jaarGeleden))) return { reden: "te_oud" };
  }
  const begin = [tekst, kop].map((t) => plat((t || "").slice(0, 3000)).slice(0, 1500));
  if (GESLOTEN.some((r) => begin.some((t) => r.test(t)))) return { reden: "gesloten" };

  const datums = vindDatums(tekst, nu), laatste = (lijst) => lijst.map((d) => d.datum).sort().pop() || null;
  const inTekst = laatste(datums.filter((d) => !d.zonderJaar && GEPLAATST.test(d.ervoor)));
  if (!geplaatst && inTekst && inTekst <= vandaag) {
    if (inTekst < grens) return { reden: "te_oud" };
    geplaatst = inTekst;
  }
  const uiterst = deadline || laatste(datums.filter((d) => UITERST.test(d.ervoor) && !GEPLAATST.test(d.ervoor) && !START.test(d.ervoor) && (!d.zonderJaar || TOT.test(d.ervoor))));
  if (uiterst && uiterst < vandaag) return { reden: "verlopen" };
  const start = laatste(datums.filter((d) => !d.zonderJaar && START.test(d.ervoor)));
  if (!geplaatst && !uiterst && start && start < dag(nu - 60 * DAG)) return { reden: "te_oud" };

  if (pdf && !uiterst) {
    // Het adres zegt soms wanneer een bestand opgeladen is: /uploads/2024/05/
    const m = /\/(20\d\d)[/-](0[1-9]|1[0-2])\//.exec(url);
    const wanneer = [pdf.datum, m && `${m[1]}-${m[2]}-28`].filter(Boolean).sort();
    // De oudste aanwijzing telt: een oude pdf die opnieuw opgeladen is, blijft oud.
    if (!wanneer.length || wanneer[0] < grens) return { reden: "oude_pdf" };
  }
  return { geplaatst, deadline: uiterst };
}

// Hetzelfde, voor een pagina die we net gelezen hebben.
export const beoordeelPagina = (p, v = p.vacature, nu = new Date()) => beoordeel({
  tekst: v?.beschrijving || p.inhoudTekst || p.tekst, kop: p.inhoudTekst, geplaatst: v?.geplaatst, deadline: v?.deadline, pdf: p.pdf, pagina: p.datums, url: p.url,
}, nu);
