// Haalt de tekst uit een pdf. Een gescande pdf is een foto en heeft geen tekst.
import { extractText, getDocumentProxy } from "unpdf";
import { LeesFout } from "./fout.js";

const MAX_PAGINAS = 40;

export const isPdf = (antwoord) => /application\/pdf/i.test(antwoord.contentType) || antwoord.buffer?.subarray(0, 5).toString("latin1") === "%PDF-";

// "V A C A T U R E" wordt "VACATURE" en "S tage" wordt "Stage".
const rechtzetten = (r) => r.trim().replace(/(?<!\S)(?:\p{L} ){3,}\p{L}(?!\S)/gu, (m) => m.replace(/ /g, "")).replace(/^([B-HJ-NP-TV-Z]) (?=\p{Ll}{3})/u, "$1");

export async function leesPdf(buffer, url) {
  let pdf;
  try {
    pdf = await getDocumentProxy(new Uint8Array(buffer));
  } catch {
    throw new LeesFout("pdf_onleesbaar", "Deze pdf kunnen we niet openen. Plak de tekst van de vacature zelf.");
  }
  try {
    if (pdf.numPages > MAX_PAGINAS) throw new LeesFout("te_groot", "Deze pdf is te lang om te lezen.");
    const { text } = await extractText(pdf, { mergePages: false });
    const tekst = text.join("\n\n").replace(/\u00a0/g, " ").replace(/[ \t]+/g, " ").replace(/ *\n */g, "\n").replace(/\n{3,}/g, "\n\n").trim();
    if (tekst.length < 100) throw new LeesFout("geen_tekst", "In deze pdf staat geen leesbare tekst, waarschijnlijk is het een scan. Plak de tekst van de vacature zelf.");
    const gegevens = await pdf.getMetadata().then((m) => m.info || {}, () => ({}));
    const info = gegevens.Title?.trim() || null;
    // Wanneer is het document gemaakt? In een pdf staat dat als D:20260315...
    const d = /^D?:?(20\d\d)(0[1-9]|1[0-2])(0[1-9]|[12]\d|3[01])/.exec(gegevens.CreationDate || gegevens.ModDate || "");
    // Een titel is kort en begint met een hoofdletter. Stukken uit een zin tellen niet.
    const alsTitel = (r) => r.length > 3 && r.length <= 80 && (/^[^a-z]/.test(r) || r.length < 40) && !/[,;:]$/.test(r);
    const eerste = tekst.split("\n").map(rechtzetten).filter(alsTitel).slice(0, 6);
    const titels = [...eerste, info && rechtzetten(info)].filter((t) => t && alsTitel(t));
    return { url, titel: info || eerste[0] || null, taal: null, omschrijving: null, vacature: null, tekst, titels, inhoudTekst: tekst, pdf: { datum: d ? `${d[1]}-${d[2]}-${d[3]}` : null } };
  } finally {
    await pdf.cleanup?.();
  }
}
