// POST /api/lees  { url }
import { maakHandler } from "../lib/api.js";
import { lees } from "../lib/lezer.js";

export default maakHandler(({ url }) => lees(url));
