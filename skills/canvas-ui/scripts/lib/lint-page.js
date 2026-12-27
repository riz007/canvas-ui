// Runs INSIDE the page (stringified by shoot.mjs, inlined by the docs page). Must be self-contained.
// lintPage(LINT_RULES, keeps) -> [{ rule, level, label, fix, count, examples, reason? }]
//   keeps: { rule: "why this tell stays" } turns a tell into level "kept".
//   onFind(rule, element) is called for each hit; the docs page uses it to draw the marks.
export function lintPage(LABELS, keeps = {}, onFind) {
  const out = new Map();
  const add = (rule, el, note) => {
    if (!out.has(rule)) out.set(rule, {
      rule, level: LABELS[rule][0] === "tell" && keeps[rule] ? "kept" : LABELS[rule][0], label: LABELS[rule][1], fix: LABELS[rule][2],
      ...(LABELS[rule][0] === "tell" && keeps[rule] ? { reason: keeps[rule] } : {}), count: 0, examples: [],
    });
    const r = out.get(rule);
    r.count++;
    onFind?.(rule, el);
    if (r.examples.length < 3) r.examples.push(desc(el) + (note ? ` (${note})` : ""));
  };
  function desc(el) {
    if (!el || el === document) return "page";
    let s = el.tagName.toLowerCase();
    if (el.id) s += "#" + el.id;
    else if (typeof el.className === "string" && el.className.trim()) s += "." + el.className.trim().split(/\s+/).slice(0, 2).join(".");
    const t = (el.textContent || "").trim().replace(/\s+/g, " ").slice(0, 28);
    return t ? `${s} "${t}"` : s;
  }

  // ---- color helpers ----
  const parse = (c) => {
    const m = c && c.match(/rgba?\(([^)]+)\)/);
    if (!m) {
      const o = c && c.match(/color\(srgb ([\d.]+) ([\d.]+) ([\d.]+)(?: \/ ([\d.]+))?\)/);
      return o ? [o[1] * 255, o[2] * 255, o[3] * 255, o[4] === undefined ? 1 : +o[4]] : null;
    }
    const p = m[1].split(/[ ,/]+/).filter(Boolean).map(Number);
    return [p[0], p[1], p[2], p[3] === undefined ? 1 : p[3]];
  };
  const toHex = (c) => "#" + c.slice(0, 3).map((v) => Math.round(v).toString(16).padStart(2, "0")).join("");
  const lum = ([r, g, b]) => {
    const f = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
  };
  const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
  const blend = (top, under) => { const a = top[3]; return [0, 1, 2].map((i) => top[i] * a + under[i] * (1 - a)).concat(1); };
  const sat = ([r, g, b]) => { const mx = Math.max(r, g, b), mn = Math.min(r, g, b); return mx === 0 ? 0 : (mx - mn) / mx; };
  const hue = ([r, g, b]) => {
    r /= 255; g /= 255; b /= 255;
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
    if (!d) return 0;
    let h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
    return (h * 60 + 360) % 360;
  };
  // Effective background: walk up until opaque; null if an image/gradient is in the way (can't judge).
  function bgOf(el) {
    let layers = [];
    for (let n = el; n && n.nodeType === 1; n = n.parentElement) {
      const s = getComputedStyle(n);
      if (s.backgroundImage && s.backgroundImage !== "none") return null;
      const c = parse(s.backgroundColor);
      if (c && c[3] > 0) { layers.push(c); if (c[3] >= 1) break; }
    }
    let base = [255, 255, 255, 1];
    for (const l of layers.reverse()) base = blend(l, base);
    return base;
  }

  // On mobile emulation an overflowing page widens the layout viewport (the phone "zooms out"),
  // so innerWidth grows with the overflow. Measure against the device width instead.
  const vw = Math.min(innerWidth, screen.width || innerWidth), vh = innerHeight;
  const visible = (el) => {
    const r = el.getBoundingClientRect();
    if (r.width < 3 || r.height < 3) return false; // 1px boxes are the visually-hidden pattern
    const s = getComputedStyle(el);
    return s.visibility !== "hidden" && s.display !== "none";
  };
  // Rendered line count of an element's own text (padding and children don't count).
  function lineCount(el) {
    const tops = new Set();
    for (const n of el.childNodes) {
      if (n.nodeType !== 3 || !n.textContent.trim()) continue;
      const range = document.createRange(); range.selectNodeContents(n);
      for (const rc of range.getClientRects()) if (rc.width > 1) tops.add(Math.round(rc.top));
    }
    return tops.size;
  }
  const ownText = (el) => [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join("").trim();
  const all = [...document.body.querySelectorAll("*")].filter((el) => !["SCRIPT", "STYLE", "NOSCRIPT", "TEMPLATE", "svg", "path"].includes(el.tagName));
  const texty = all.filter((el) => ownText(el) && visible(el));

  // ---- fix-level ----
  for (const el of texty) {
    const s = getComputedStyle(el), r = el.getBoundingClientRect();
    // SVG text is drawn in user units; scale by the SVG's on-screen transform to get the real size.
    const fs = parseFloat(s.fontSize) * (el instanceof SVGElement && el.getScreenCTM ? Math.hypot(el.getScreenCTM().a, el.getScreenCTM().b) || 1 : 1);
    if (el.closest("[aria-hidden='true']")) continue;
    // contrast
    const fg = parse(s.color), bg = bgOf(el);
    if (fg && bg && +s.opacity > 0.05) {
      const eff = blend([...fg.slice(0, 3), fg[3] * +s.opacity], bg);
      const large = fs >= 24 || (fs >= 18.66 && +s.fontWeight >= 700);
      const cr = ratio(eff, bg);
      if (cr < (large ? 3 : 4.5) && !el.closest("[disabled],[aria-disabled='true'],::placeholder")) add("lowContrast", el, cr.toFixed(2) + ":1");
      // gray text on a colored surface
      if (sat(bg) > 0.35 && sat(eff) < 0.08 && lum(eff) > 0.08 && lum(eff) < 0.6) add("grayOnColor", el);
    }
    if (fs < 12 && !["SUP", "SUB"].includes(el.tagName) && ownText(el).length > 1) add("tinyText", el, Math.round(fs * 10) / 10 + "px");
    const lh = s.lineHeight === "normal" ? fs * 1.2 : parseFloat(s.lineHeight);
    const lines = lineCount(el);
    if (fs < 28 && lines >= 2 && lh / fs < 1.25) add("tightLeading", el, (lh / fs).toFixed(2));
    if ((s.overflow === "hidden" || s.overflowX === "hidden") && s.textOverflow !== "ellipsis" && el.scrollWidth > el.clientWidth + 2 && !s.webkitLineClamp?.match(/\d/)) add("clipped", el);
    if (r.top < vh && r.bottom > 0) {
      let o = 1;
      for (let n = el; n && n.nodeType === 1; n = n.parentElement) o *= +getComputedStyle(n).opacity;
      if (o < 0.05) add("stuckHidden", el);
    }
    // centered long paragraphs and measure
    if (["P", "LI", "DD", "BLOCKQUOTE"].includes(el.tagName) || (el.tagName === "DIV" && ownText(el).length > 160)) {
      if (s.textAlign === "center" && lines > 3) add("centeredLong", el);
      if (r.width / (fs * 0.5) > 95 && lines >= 2) add("longMeasure", el, Math.round(r.width / (fs * 0.5)) + "ch");
    }
  }
  if (document.documentElement.scrollWidth > vw + 1) {
    const wide = all.filter((el) => el.getBoundingClientRect().right > vw + 1 && visible(el)).sort((a, b) => b.getBoundingClientRect().right - a.getBoundingClientRect().right);
    add("hScroll", wide[wide.length - 1] || document.body, `${document.documentElement.scrollWidth}px > ${vw}px`);
  }
  for (const img of document.images) if (!img.hasAttribute("alt") && visible(img)) add("missingAlt", img);
  if (vw < 600) {
    for (const el of document.querySelectorAll("a[href],button,[role=button],input:not([type=hidden]),select")) {
      const r = el.getBoundingClientRect();
      if (visible(el) && (r.width < 32 || r.height < 32) && !el.closest("p,li")) add("smallTarget", el, `${Math.round(r.width)}x${Math.round(r.height)}`);
    }
  }
  // overlap among text blocks in the first screen
  const blocks = texty.filter((el) => { const r = el.getBoundingClientRect(); return r.top < vh && r.bottom > 0 && r.width * r.height > 200; }).slice(0, 250);
  for (let i = 0; i < blocks.length; i++) for (let j = i + 1; j < blocks.length; j++) {
    const a = blocks[i], b = blocks[j];
    if (a.contains(b) || b.contains(a)) continue;
    const A = a.getBoundingClientRect(), B = b.getBoundingClientRect();
    const w = Math.min(A.right, B.right) - Math.max(A.left, B.left), h = Math.min(A.bottom, B.bottom) - Math.max(A.top, B.top);
    if (w > 4 && h > 4 && (w * h) / Math.min(A.width * A.height, B.width * B.height) > 0.25) add("overlap", a, "with " + desc(b));
  }

  // ---- tells ----
  const families = new Set();
  let pillish = 0, controls = 0, glassCount = 0;
  const cardy = (s) => (parse(s.backgroundColor)?.[3] > 0 || s.boxShadow !== "none" || parseFloat(s.borderTopWidth) > 0) && parseFloat(s.borderRadius) >= 8;
  for (const el of all) {
    if (!visible(el)) continue;
    const s = getComputedStyle(el), r = el.getBoundingClientRect();
    if (ownText(el)) families.add(s.fontFamily.split(",")[0].replace(/["']/g, "").trim().toLowerCase());
    if (/text/.test(s.backgroundClip + " " + s.webkitBackgroundClip) && /gradient/.test(s.backgroundImage)) add("gradientText", el);
    if (/gradient/.test(s.backgroundImage)) {
      const cols = (s.backgroundImage.match(/rgba?\([^)]+\)/g) || []).map(parse).filter((c) => c && sat(c) > 0.3);
      const hs = cols.map(hue);
      if (hs.some((h) => h >= 255 && h <= 300) && hs.some((h) => (h >= 200 && h < 255) || (h > 300 && h <= 335))) add("aiGradient", el);
      if (/radial-gradient/.test(s.backgroundImage) && r.width > vw * 0.4 && cols.length) add("glow", el);
    }
    const blur = s.filter.match(/blur\(([\d.]+)px\)/);
    if (blur && +blur[1] >= 40) add("glow", el);
    if (/blur\(/.test(s.backdropFilter || s.webkitBackdropFilter || "")) glassCount++;
    // side stripe: one thick colored side, other sides none, rounded
    const sides = ["Top", "Right", "Bottom", "Left"].map((k) => [parseFloat(s[`border${k}Width`]), parse(s[`border${k}Color`])]);
    const thick = sides.filter(([w]) => w >= 3);
    if (thick.length === 1 && sides.filter(([w]) => w > 0).length === 1 && parseFloat(s.borderRadius) > 0 && thick[0][1] && sat(thick[0][1]) > 0.3) add("sideStripe", el);
    if (cardy(s) && r.width > 120 && r.height > 60) {
      for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
        const ps = getComputedStyle(p);
        if (cardy(ps) && p.getBoundingClientRect().width < vw * 0.95) { add("nestedCards", el); break; }
      }
    }
    if (el.matches("button,a[href],[role=button],input,select,.tag,.badge,.chip")) {
      controls++;
      if (r.height > 0 && parseFloat(s.borderRadius) >= r.height / 2 - 1) pillish++;
    }
    // eyebrow: a short, small, inert label right before a much larger heading
    const next = el.nextElementSibling, label = (el.textContent || "").trim();
    if (label && label.length < 40 && next && /^H[1-3]$/.test(next.tagName) && !/^H[1-6]$/.test(el.tagName) && !el.matches("a,button,nav,img,figure,time") && !el.querySelector("a,button,input,img,svg")
      && !/[.!?]$/.test(label) && parseFloat(s.fontSize) <= 16 && parseFloat(getComputedStyle(next).fontSize) >= parseFloat(s.fontSize) * 1.4 && r.bottom <= next.getBoundingClientRect().top + 4) add("eyebrow", el);
  }
  if (glassCount >= 3) add("glass", document.body, glassCount + " surfaces");
  if (controls >= 6 && pillish / controls > 0.8) add("pills", document.body, `${pillish}/${controls}`);
  if (families.size > 3) add("fontSoup", document.body, [...families].join(", "));
  const defaults = /^(inter|roboto|arial|helvetica|helvetica neue|system-ui|-apple-system|ui-sans-serif|segoe ui|open sans|sans-serif)$/;
  if (families.size && [...families].every((f) => defaults.test(f))) add("defaultFont", document.body, [...families].join(", "));

  // emoji as icons: 2+ elements whose entire text is a single emoji
  const emoji = /^(?:\p{Extended_Pictographic}️?(?:‍\p{Extended_Pictographic}️?)*)$/u;
  const emojiEls = texty.filter((el) => emoji.test(ownText(el)) && !el.closest("p,blockquote"));
  if (emojiEls.length >= 2) emojiEls.forEach((el) => add("emojiIcon", el));

  // icon tiles: >= 3 siblings that each start with a small tinted square holding an svg/icon
  const seen = new Set();
  for (const el of all) {
    const p = el.parentElement;
    if (!p || seen.has(p)) continue;
    const kids = [...p.children].filter(visible);
    if (kids.length < 3) continue;
    const tiles = kids.filter((k) => {
      const f = k.firstElementChild;
      if (!f) return false;
      const fs = getComputedStyle(f), fr = f.getBoundingClientRect();
      return fr.width >= 28 && fr.width <= 72 && Math.abs(fr.width - fr.height) < 4 && parse(fs.backgroundColor)?.[3] > 0 && parseFloat(fs.borderRadius) >= 6 && (f.querySelector("svg,i,img,span") || /^\P{L}{1,3}$/u.test(f.textContent.trim()));
    });
    if (tiles.length >= 3) { seen.add(p); add("iconTiles", p, tiles.length + " tiles"); }
  }

  // ---- the current house style of generated pages ----
  const own = (el) => ownText(el).replace(/\s+/g, " ");
  const isMono = (f) => /mono|consolas|courier|menlo/i.test(f.split(",")[0]);
  const isSerif = (f) => { const list = f.toLowerCase(); return !/sans-serif/.test(list) && /(^|[\s,"'-])serif/.test(list); };
  const heads = texty.length ? all.filter((el) => /^H[1-3]$/.test(el.tagName) && visible(el) && el.textContent.trim()) : [];
  const flag = (rule, els, min) => { if (els.length >= min) els.forEach((el) => add(rule, el)); };

  const small = texty.filter((el) => parseFloat(getComputedStyle(el).fontSize) <= 15 && own(el).length >= 3 && own(el).length <= 48);
  flag("trackedCaps", small.filter((el) => {
    const s = getComputedStyle(el), t = own(el), caps = s.textTransform === "uppercase" || /small-caps/.test(s.fontVariantCaps) || (t === t.toUpperCase() && /[A-Z]{3}/.test(t));
    return caps && /[a-z]{3}/i.test(t) && parseFloat(s.letterSpacing) > parseFloat(s.fontSize) * 0.03;
  }), 2);
  const bodyMono = texty.length && texty.filter((el) => isMono(getComputedStyle(el).fontFamily)).length / texty.length > 0.6;
  if (!bodyMono) flag("monoCostume", small.filter((el) => isMono(getComputedStyle(el).fontFamily) && !el.closest("code,pre,kbd,samp,output,time") && /[a-z]{3}/i.test(own(el)) && !/\d/.test(own(el))), 4);
  // Swapping the dot for a dash or a slash is the same habit; a dash inside a real sentence is not.
  flag("middleDots", texty.filter((el) => /\S\s[·•]\s\S/.test(own(el)) || (own(el).length < 60 && /\S\s[—–|/]\s\S/.test(own(el)) && !/[.!?,;]/.test(own(el)))), 3);
  flag("arrowText", all.filter((el) => el.matches("a,button") && visible(el) && /[→↗➜›»]\s*$/.test(el.textContent.trim()) && el.textContent.trim().length > 3), 2);
  flag("numberedMarkers", texty.filter((el) => /^0\d[.\/)]?$/.test(own(el))), 3);

  for (const h of heads) {
    const hs = getComputedStyle(h), full = h.textContent.trim().length;
    for (const w of h.querySelectorAll("em,i,b,strong,span,mark")) {
      const ws = getComputedStyle(w), len = w.textContent.trim().length;
      if (len && len < full * 0.7 && visible(w) && (ws.fontStyle !== hs.fontStyle || ws.color !== hs.color || ws.fontFamily !== hs.fontFamily || parse(ws.backgroundColor)?.[3] > 0)) { add("accentWord", w); break; }
    }
    const before = h.previousElementSibling, after = h.nextElementSibling;
    if (before && after && visible(before) && visible(after)) {
      const box = h.getBoundingClientRect(), above = box.top - before.getBoundingClientRect().bottom, below = after.getBoundingClientRect().top - box.bottom;
      if (above >= 0 && below - above >= 12 && above < below * 0.75) add("crowdedHead", h, `${Math.round(above)}px above, ${Math.round(below)}px below`);
    }
  }

  const ground = bgOf(document.body) || [255, 255, 255, 1], [gr, gg, gb] = ground;
  const cream = gr >= 236 && gr >= gg && gg > gb && gr - gb >= 4 && gr - gb <= 42;
  const display = heads.filter((h) => parseFloat(getComputedStyle(h).fontSize) >= 28)[0] || heads[0];
  if (cream && display && isSerif(getComputedStyle(display).fontFamily)) add("creamSerif", display, `on ${toHex(ground)}`);
  else if (cream) add("creamGround", document.body, toHex(ground));
  // The stock hero: a headline and buttons in one half, one big visual beside them in the other.
  const h1 = heads.find((h) => h.tagName === "H1");
  if (h1 && vw >= 900) {
    const t = h1.getBoundingClientRect(), mid = vw / 2;
    if (t.top < vh * 0.6 && t.left < mid && t.right < vw * 0.66) {
      const beside = all.concat([...document.querySelectorAll("svg")]).find((el) => {
        const r = el.getBoundingClientRect(), s = getComputedStyle(el);
        return r.left >= t.left + 80 && r.left > vw * 0.42 && r.width > vw * 0.22 && r.height > vh * 0.3 && r.height < vh * 0.95 && r.top < t.bottom && r.bottom > t.top && visible(el)
          && (/^(IMG|svg|VIDEO|CANVAS|PICTURE)$/i.test(el.tagName) || s.backgroundImage !== "none" || (parse(s.backgroundColor)?.[3] > 0.5 && toHex(parse(s.backgroundColor)) !== toHex(ground)));
      });
      const acts = all.filter((el) => el.matches("a,button") && visible(el) && !el.closest("nav,header")).filter((el) => { const r = el.getBoundingClientRect(); return r.left < mid && r.top > t.bottom && r.top < vh; });
      if (beside && acts.length >= 1 && acts.length <= 3) add("splitHero", h1, `beside ${desc(beside)}`);
    }
  }
  if (lum(ground) < 0.02) {
    const acid = all.find((el) => {
      if (!visible(el)) return false;
      const s = getComputedStyle(el), c = el.matches("button,a,[role=button]") ? parse(s.backgroundColor) : null, t = ownText(el) && parseFloat(s.fontSize) >= 20 ? parse(s.color) : null;
      return [c, t].some((k) => k && k[3] > 0.8 && sat(k) > 0.7 && lum(k) > 0.2 && ((hue(k) >= 55 && hue(k) <= 165) || hue(k) <= 20));
    });
    if (acid) add("acidOnBlack", acid);
  }

  for (const el of all) {
    const s = getComputedStyle(el), r = el.getBoundingClientRect();
    if (r.width && r.width <= 14 && Math.abs(r.width - r.height) < 2 && parseFloat(s.borderRadius) >= r.width / 2 - 1 && [s, getComputedStyle(el, "::before"), getComputedStyle(el, "::after")].some((k) => k.animationName !== "none" && k.animationIterationCount.includes("infinite"))) add("pulseDot", el);
  }
  const rows = new Set();
  for (const el of texty) {
    if (parseFloat(getComputedStyle(el).fontSize) < 28 || !/^[<>~]?(?!0\d)\d[\d.,]*\s?(%|\+|x|k|m|b|ms|s|\/7|★)?\+?$/i.test(own(el))) continue;
    const row = el.parentElement?.parentElement;
    if (row && !row.closest("table,dl")) rows.add(row);
  }
  for (const row of rows) {
    const stats = [...row.children].filter((c) => c.textContent.trim().length < 90 && [...c.querySelectorAll("*")].some((k) => parseFloat(getComputedStyle(k).fontSize) >= 28 && /^[<>~]?\d/.test(own(k))));
    if (stats.length >= 3) add("statRow", row, stats.length + " numbers");
  }
  const cards = all.filter((el) => { if (!visible(el)) return false; const s = getComputedStyle(el), r = el.getBoundingClientRect(); return r.width > 140 && r.height > 80 && s.boxShadow !== "none" && cardy(s); });
  if (cards.length >= 8 && new Set(cards.map((el) => { const s = getComputedStyle(el); return s.borderRadius + s.boxShadow; })).size === 1) add("uniformCards", cards[0], cards.length + " identical cards");

  const FILLER = /\b(seamless(ly)?|effortless(ly)?|supercharge|unleash|elevate your|empower(s|ing)?|next[- ]gen(eration)?|cutting[- ]edge|revolutioni[sz]e|game[- ]chang(er|ing)|unlock the (power|potential)|take .{3,30} to the next level|world[- ]class|best[- ]in[- ]class|blazing(ly)?[- ]fast)\b/i;
  const STANDIN = /\b(lorem ipsum|dolor sit amet|(jane|john) (doe|smith)|acme (inc|corp|co)\b|feature (one|two|three)\b|your (text|headline|tagline) here)/i;
  for (const el of texty) {
    if (el.closest("code,pre,q,blockquote")) continue;
    const t = own(el);
    if (FILLER.test(t)) add("buzzwords", el, t.match(FILLER)[0]);
    if (STANDIN.test(t)) add("placeholderCopy", el, t.match(STANDIN)[0]);
  }
  for (const el of all) if (el.matches("button,[role=button],input[type=submit]") && visible(el) && lineCount(el) >= 2 && own(el).length < 40) add("wrappedLabel", el);

  // The longest stretch of the first screen with nothing in it, measured from the first content to the fold.
  const bands = all.filter((el) => (ownText(el) || /^(IMG|SVG|CANVAS|VIDEO|IFRAME|INPUT|BUTTON|SELECT|TEXTAREA)$/i.test(el.tagName)) && visible(el)).concat([...document.querySelectorAll("svg")].filter(visible))
    .map((el) => el.getBoundingClientRect()).filter((r) => r.top < vh && r.bottom > 0).sort((a, b) => a.top - b.top);
  if (bands.length > 3) {
    let end = bands[0].bottom, gap = 0;
    for (const r of bands) { gap = Math.max(gap, r.top - end); end = Math.max(end, r.bottom); }
    gap = Math.max(gap, vh - end);
    if (gap > vh / 3) add("emptyBand", document.body, `${Math.round(gap)}px of ${vh}px`);
  }

  const rank = ["fix", "check", "tell", "kept"];
  return [...out.values()].sort((a, b) => rank.indexOf(a.level) - rank.indexOf(b.level));
}
