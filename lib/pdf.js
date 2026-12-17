// Haalt de tekst uit een pdf. Een gescande pdf is een foto en heeft geen tekst.
import { extractText, getDocumentProxy } from "unpdf";
import { LeesFout } from "./fout.js";

const MAX_PAGINAS = 40;

export const isPdf = (antwoord) => /application\/pdf/i.test(antwoord.contentType) || antwoord.buffer?.subarray(0, 5).toString("latin1") === "%PDF-";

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
    const info = await pdf.getMetadata().then((m) => m.info?.Title?.trim(), () => null);
    const eerste = tekst.split("\n").map((r) => r.trim()).filter((r) => r.length > 3 && r.length < 100).slice(0, 6);
    const titels = [...eerste, info].filter(Boolean);
    return { url, titel: info || eerste[0] || null, taal: null, omschrijving: null, vacature: null, tekst, titels, inhoudTekst: tekst };
  } finally {
    await pdf.cleanup?.();
  }
}
