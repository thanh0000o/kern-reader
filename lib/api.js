// Gedeelde buitenkant van de drie adressen onder /api.
// Alleen wie de sleutel kent mag erin: KERN_LEZER_SLEUTEL in Vercel.
import { createHash, timingSafeEqual } from "node:crypto";
import { LeesFout } from "./fout.js";

const hash = (t) => createHash("sha256").update(String(t)).digest();

export function maakHandler(functie) {
  return async function handler(req, res) {
    res.setHeader("cache-control", "no-store");
    const fout = (status, code, bericht) => res.status(status).json({ ok: false, code, fout: bericht });
    if (req.method !== "POST") return fout(405, "alleen_post", "Alleen POST is toegelaten.");
    const sleutel = process.env.KERN_LEZER_SLEUTEL;
    if (!sleutel || sleutel.length < 20) return fout(500, "niet_ingesteld", "De server is nog niet ingesteld.");
    if (!timingSafeEqual(hash(req.headers["x-kern-sleutel"] || ""), hash(sleutel))) return fout(401, "sleutel_fout", "De sleutel klopt niet.");
    let body = req.body;
    if (typeof body === "string") {
      try { body = JSON.parse(body); } catch { body = null; }
    }
    if (!body || typeof body !== "object") return fout(400, "ongeldig", "Stuur JSON met een url.");
    try {
      res.status(200).json({ ok: true, ...(await functie(body)) });
    } catch (e) {
      if (e instanceof LeesFout) return fout(e.status, e.code, e.message);
      console.error("Onverwachte fout", e?.name, e?.message);
      fout(500, "onbekend", "Er ging iets mis. Probeer het opnieuw.");
    }
  };
}
