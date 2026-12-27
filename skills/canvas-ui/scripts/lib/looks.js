// Spots a direction card heading for one of the looks generated pages share, before anything is built.
import { hexToOklch, luminance } from "./tokens-core.js";

// Good typefaces, reached for by default. A card may use one if it says why in type.why.
const REFLEX_FACES = ["inter", "roboto", "open sans", "poppins", "montserrat", "space grotesk", "geist", "dm sans", "playfair display", "instrument serif", "fraunces", "cormorant garamond", "dm serif display"];

export function defaultLooks(card) {
  const out = [], { bg, accent } = card?.color || {}, display = card?.type?.display || {};
  const face = (typeof display === "string" ? display : display.family || "").toLowerCase();
  try {
    const g = bg && hexToOklch(bg), a = accent && hexToOklch(accent);
    if (g && g.l > 0.93 && g.c > 0.004 && g.h > 50 && g.h < 110 && display.fallback === "serif") out.push(`cream ground (${bg}) with a serif display: the most common generated look. Take the ground color from the product.`);
    if (g && a && luminance(bg) < 0.02 && a.c > 0.15 && a.l > 0.6 && ((a.h > 100 && a.h < 160) || a.h < 45)) out.push(`near-black ground with an acid accent (${accent}): the second most common. Say what the darkness is for, or change it.`);
    if (a && a.c > 0.12 && a.h > 270 && a.h < 310) out.push(`purple accent (${accent}): the default AI hue. Take the accent from the product.`);
  } catch { /* a bad hex is reported by the token engine */ }
  if (REFLEX_FACES.includes(face) && !card.type.why) out.push(`${display.family || display} is a typeface generated pages reach for by default. Pick another, or give the reason in type.why.`);
  return out;
}
