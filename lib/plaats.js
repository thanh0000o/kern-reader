// Herkent plaatsen in tekst. Kern is er voor België, dus we moeten weten of
// een vacature hier is. Vinden we niets, dan zeggen we dat eerlijk in plaats
// van de plaats van het bedrijf in te vullen.
export const simpel = (t) => String(t ?? "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");

const BELGIE = {
  Brussel: ["brussel", "brussels", "bruxelles", "elsene", "ixelles", "schaarbeek", "schaerbeek", "anderlecht", "etterbeek", "ukkel", "uccle", "evere", "woluwe", "oudergem", "auderghem", "bosvoorde", "boitsfort"],
  Leuven: ["leuven", "louvain"], Mechelen: ["mechelen", "malines"], Antwerpen: ["antwerpen", "antwerp", "anvers"], Gent: ["gent", "ghent", "gand"],
  Brugge: ["brugge", "bruges"], Hasselt: ["hasselt"], Genk: ["genk"], Kortrijk: ["kortrijk", "courtrai"], Roeselare: ["roeselare", "roulers"], Oostende: ["oostende", "ostend"],
  Aalst: ["aalst", "alost"], "Sint-Niklaas": ["sint-niklaas"], Turnhout: ["turnhout"], Herentals: ["herentals"], Mol: ["mol"], Lier: ["lier"], Dendermonde: ["dendermonde"], Waregem: ["waregem"], Ieper: ["ieper", "ypres"], Tienen: ["tienen"], Aarschot: ["aarschot"], Halle: ["halle"], Temse: ["temse"], Beveren: ["beveren"], "Sint-Truiden": ["sint-truiden"], Tongeren: ["tongeren"], Doornik: ["tournai", "doornik"], Aarlen: ["arlon"], Geel: ["geel"], Diegem: ["diegem"], Zaventem: ["zaventem"], Machelen: ["machelen"], Vilvoorde: ["vilvoorde", "vilvorde"],
  Hoeilaart: ["hoeilaart"], Tervuren: ["tervuren"], Waterloo: ["waterloo"], Waver: ["wavre", "waver"], Luik: ["liege", "luik"], Namen: ["namur", "namen"], Charleroi: ["charleroi"], Bergen: ["mons"],
  "België": ["belgie", "belgium", "belgique", "benelux", "vlaanderen", "flanders", "vlaams-brabant"],
};
const BUITENLAND = ["nederland", "netherlands", "amsterdam", "rotterdam", "utrecht", "eindhoven", "den haag", "haarlem", "irvine", "germany", "deutschland", "duitsland", "berlin", "munich", "munchen", "frankfurt", "hamburg", "cologne", "koln", "dach", "austria", "osterreich", "oostenrijk", "vienna", "wien", "switzerland", "zurich", "greece", "griekenland", "athens", "france", "frankrijk", "paris", "parijs", "lyon", "spain", "spanje", "madrid", "barcelona", "portugal", "lisbon", "lissabon", "italy", "milan", "united kingdom", "london", "londen", "ireland", "dublin", "poland", "warsaw", "bulgaria", "sofia", "romania", "bucharest", "sweden", "stockholm", "denmark", "copenhagen", "united states", "usa", "new york", "nyc", "san francisco", "boston", "canada", "toronto", "australia", "sydney", "melbourne", "singapore", "japan", "tokyo", "uk", "glasgow", "edinburgh", "manchester", "munster", "stuttgart", "dusseldorf", "basel", "geneva", "luxembourg", "luxemburg", "cluj", "prague", "budapest", "oslo", "helsinki", "texas", "california", "india", "bangalore", "vietnam", "saigon", "ho chi minh", "dubai", "apac"];

const woord = (w) => new RegExp(`(^|[^a-z])${w.replace(/[-\s]/g, "[-\\s]")}(?![a-z])`);
const BE = Object.entries(BELGIE).map(([naam, w]) => [naam, w.map(woord)]);
const BUITEN = BUITENLAND.map(woord);

export function belgischePlaatsen(tekst) {
  const t = simpel(tekst);
  return BE.filter(([, w]) => w.some((r) => r.test(t))).map(([naam]) => naam);
}
export const buitenlands = (tekst) => { const t = simpel(tekst); return BUITEN.some((r) => r.test(t)); };
export const varianten = (w) => Object.values(BELGIE).find((g) => g.includes(w)) || [w];

// Voor vacatures met vaste gegevens: is minstens één plaats in België?
export function isInBelgie({ plaatsen, landen, thuiswerk }) {
  if (landen.length) return landen.some((l) => /^(be|bel|belgie|belgium|belgique)$/.test(simpel(l)));
  const t = plaatsen.join(" ; ");
  if (belgischePlaatsen(t).length) return true;
  return !buitenlands(t) || (thuiswerk && !t);
}

// Voor pagina's zonder vaste gegevens: zoek rond de titel en bij woorden als
// "Locatie". Geeft null als de vacature duidelijk in het buitenland is.
export function plaatsUitTekst(functie, inhoud, slot = "") {
  const t = inhoud.replace(/\s+/g, " "), klein = t.toLowerCase(), naald = functie.toLowerCase().slice(0, 40);
  // De titel staat vaak twee keer op een pagina, bijvoorbeeld ook in een kruimelpad.
  const rondom = [];
  for (let i = klein.indexOf(naald); i >= 0 && rondom.length < 4; i = klein.indexOf(naald, i + naald.length)) rondom.push(t.slice(Math.max(0, i - 120), i + functie.length + 160));
  if (!rondom.length) rondom.push(t.slice(0, 280));
  const regels = [...t.matchAll(/\b(locations?|locaties?|country|land|standplaats|werkplek|plaats van tewerkstelling|lieu|based in|office in|kantoor in)\b.{0,60}/gi)].slice(0, 6).map((m) => m[0]).join(" ; ");
  const kantoor = [...t.matchAll(/.{0,30}\b(office|kantoor|bureau)\b/gi)].slice(0, 4).map((m) => m[0]).join(" ; ");
  const eigen = `${functie} ; ${slot.replace(/-/g, " ")}`;
  if (buitenlands(eigen) && !belgischePlaatsen(eigen).length) return null;
  for (const stuk of [eigen, ...rondom, regels, kantoor]) {
    const hier = belgischePlaatsen(stuk);
    if (hier.length) return hier.length > 1 ? hier.filter((p) => p !== "België") : hier;
    if (buitenlands(stuk)) return null;
  }
  if (/\((m\/w\/d|w\/m\/d)\)/i.test(functie) || /[-_](de|at|gr)(-copy)?$/i.test(slot)) return null;
  return [];
}
