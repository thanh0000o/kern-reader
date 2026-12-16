// POST /api/links  { url, zoek?, max? }
import { maakHandler } from "../lib/api.js";
import { links } from "../lib/lezer.js";

export default maakHandler(({ url, zoek, max }) => links(url, { zoek, max }));
