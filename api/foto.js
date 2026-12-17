// POST /api/foto  { url, volledig? }   Werkt alleen op een server met Chrome.
import { maakHandler } from "../lib/api.js";
import { foto } from "../lib/lezer.js";

export default maakHandler(async ({ url, volledig }) => {
  const uit = await foto(url, { volledig: volledig === true });
  return { ...uit, foto: `data:image/png;base64,${uit.foto.toString("base64")}` };
});
