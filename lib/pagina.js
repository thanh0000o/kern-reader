// Maakt van een webpagina propere tekst: zonder menu's, cookiebalken en
// reclame, in Markdown zodat Claude de structuur nog ziet.
import { parseHTML } from "linkedom";
import { Readability } from "@mozilla/readability";
import TurndownService from "turndown";

const turndown = new TurndownService({ headingStyle: "atx", bulletListMarker: "-", codeBlockStyle: "fenced", emDelimiter: "*" });
turndown.remove(["script", "style", "noscript", "iframe", "form", "button", "svg", "canvas"]);
turndown.addRule("geenAfbeeldingen", { filter: ["img", "picture", "video", "audio"], replacement: () => "" });

export function naarMarkdown(html) {
  return turndown.turndown(html)
    .replace(/ /g, " ")
    .replace(/\[\s*\]\([^)]*\)/g, "")
    .replace(/^-\s{2,}/gm, "- ")
    .replace(/[ \t]+$/gm, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function maakDocument(html) {
  const volledig = /<html[\s>]/i.test(html) ? html : `<!doctype html><html><head></head><body>${html}</body></html>`;
  return parseHTML(volledig).document;
}

const meta = (doc, ...namen) => {
  for (const n of namen) {
    const t = doc.querySelector(`meta[property="${n}"],meta[name="${n}"]`)?.getAttribute("content")?.trim();
    if (t) return t;
  }
  return null;
};

export function leesTekst(html, url) {
  const doc = maakDocument(html);
  const titel = meta(doc, "og:title") || doc.querySelector("title")?.textContent?.replace(/\s+/g, " ").trim() || doc.querySelector("h1")?.textContent?.trim() || null;
  const taal = doc.documentElement?.getAttribute("lang") || null;
  const omschrijving = meta(doc, "description", "og:description");

  // Alles wat een titel kan zijn, en de volledige tekst zonder menu en voet.
  const titels = [...[...doc.querySelectorAll("h1,h2")].slice(0, 8).map((h) => h.textContent), doc.querySelector("title")?.textContent, meta(doc, "og:title")].map((t) => t?.replace(/\s+/g, " ").trim()).filter(Boolean);
  const los = maakDocument(html);
  for (const e of los.querySelectorAll("nav,footer,script,style,noscript,[class*=footer],[id*=footer]")) e.remove();
  const inhoudTekst = naarMarkdown(los.body?.innerHTML || "").replace(/\]\([^)]*\)/g, "]");

  // Links volledig maken, zodat ze buiten de site ook werken.
  for (const a of doc.querySelectorAll("a[href]")) {
    try { a.setAttribute("href", new URL(a.getAttribute("href"), url).href); } catch { a.removeAttribute("href"); }
  }
  let inhoud = null;
  try {
    inhoud = new Readability(doc, { charThreshold: 200 }).parse()?.content || null;
  } catch { /* dan de hele pagina */ }
  let tekst = inhoud ? naarMarkdown(inhoud) : "";
  if (tekst.length < 200) {
    const opnieuw = maakDocument(html);
    for (const e of opnieuw.querySelectorAll("nav,header,footer,aside,script,style,noscript,form")) e.remove();
    const heel = naarMarkdown((opnieuw.querySelector("main") || opnieuw.body)?.innerHTML || "");
    if (heel.length > tekst.length) tekst = heel;
  }
  return { titel, taal, omschrijving, tekst, titels, inhoudTekst };
}
