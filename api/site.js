// POST /api/site  { url, zoek?, max? }
import { maakHandler } from "../lib/api.js";
import { site } from "../lib/lezer.js";

export default maakHandler(({ url, zoek, max }) => site(url, { zoek, max }));
