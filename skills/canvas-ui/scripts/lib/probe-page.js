// Runs INSIDE the page (stringified by probe.mjs). Must be self-contained.
// Installs window.__probe with the helpers the driver calls between real key and mouse events.
export function installProbe() {
  const CONTROL = "button,a[href],input:not([type=hidden]),select,textarea,summary,[role=button],[role=link],[role=checkbox],[role=switch],[role=radio],[role=tab],[role=menuitem],[role=option],[role=combobox],[role=slider],[contenteditable='true'],[tabindex]:not([tabindex='-1'])";
  const POPUP = "dialog[open],[role=dialog],[role=alertdialog],[role=menu],[role=listbox],[popover]";
  const px = (v) => parseFloat(v) || 0;
  const shown = (el) => {
    if (!el.isConnected || !el.checkVisibility?.({ opacityProperty: true, visibilityProperty: true })) return false;
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  };
  const describe = (el) => {
    if (!el || el === document.body) return "page";
    const cls = typeof el.className === "string" && el.className.trim() ? "." + el.className.trim().split(/\s+/)[0] : "";
    const text = nameOf(el).slice(0, 32);
    return el.tagName.toLowerCase() + (el.id ? "#" + el.id : cls) + (text ? ` "${text}"` : "");
  };
  function nameOf(el) {
    const ref = (el.getAttribute("aria-labelledby") || "").split(/\s+/).map((id) => id && document.getElementById(id)?.textContent).filter(Boolean).join(" ");
    const labels = el.labels ? [...el.labels].map((l) => l.textContent).join(" ") : "";
    const inner = [el.innerText || el.textContent, ...[...el.querySelectorAll("img[alt],[aria-label],svg title")].map((n) => n.getAttribute("alt") || n.getAttribute("aria-label") || n.textContent)].join(" ");
    const value = el.matches("input[type=submit],input[type=button],input[type=reset]") ? el.value || el.type : "";
    const text = el.matches("input,select,textarea") ? "" : inner;
    return [ref, el.getAttribute("aria-label"), labels, value, text, el.title].map((t) => (t || "").replace(/\s+/g, " ").trim()).find(Boolean) || "";
  }
  const LOOK = ["outlineStyle", "outlineWidth", "outlineColor", "boxShadow", "borderTopColor", "borderBottomColor", "borderBottomWidth", "backgroundColor", "backgroundImage", "color", "textDecorationLine", "textDecorationColor", "textDecorationThickness", "transform", "translate", "scale", "opacity", "filter"];
  // What a control looks like right now, including its pseudo-elements, children and two ancestors (for :focus-within).
  const look = (el) => {
    const one = (n, pseudo) => { const s = getComputedStyle(n, pseudo); return LOOK.map((k) => (k.startsWith("outline") && s.outlineStyle === "none" ? "" : s[k])).join("|"); };
    const parts = [el, ...[...el.querySelectorAll("*")].slice(0, 12), el.parentElement, el.parentElement?.parentElement, ...(el.labels || [])].filter(Boolean);
    const next = el.nextElementSibling; if (next && el.matches("input")) parts.push(next);
    return parts.map((n) => one(n) + one(n, "::before") + one(n, "::after")).join("\n");
  };

  const P = (window.__probe = { controls: [], rest: [], noise: new Set() });
  P.describe = describe;
  P.collect = () => {
    P.controls = [...document.querySelectorAll(CONTROL)].filter((el) => shown(el) && !el.matches(":disabled,[aria-disabled=true]") && !el.closest("[inert],[aria-hidden=true]"));
    P.rest = P.controls.map(look);
    return P.controls.map((el, i) => {
      const s = getComputedStyle(el), t = el.matches("input,textarea,select");
      return {
        i, what: describe(el), name: nameOf(el), href: el.getAttribute("href"), current: el.matches("[aria-pressed=true],[aria-selected=true],[aria-current]:not([aria-current=false]),[aria-checked=true]"), action: el.matches("button,a,summary,input,select,textarea,[role]"), kind: el.tagName.toLowerCase(), type: el.type || "", role: el.getAttribute("role") || "",
        // Arrow keys, not Tab, reach the rest of a composite widget or radio group.
        roving: (el.tabIndex < 0 && !!el.closest("[role=tablist],[role=menu],[role=menubar],[role=listbox],[role=toolbar],[role=radiogroup],[role=grid],[role=tree]")) || (el.type === "radio" && !!el.name)
          || (el.tabIndex < 0 && el.matches("button,[role]") && [...(el.parentElement?.children || [])].filter((k) => k.tagName === el.tagName && k.tabIndex === 0).length === 1),
        noName: !nameOf(el) && !el.placeholder, placeholderOnly: t && !nameOf(el) && !!el.placeholder,
        fontSize: t && !/checkbox|radio|range|color|file|button|submit/.test(el.type) ? px(s.fontSize) : null,
      };
    });
  };
  P.focused = () => {
    let el = document.activeElement;
    if (!el || el === document.body || el === document.documentElement) return { end: true };
    const i = P.controls.indexOf(el), r = el.getBoundingClientRect();
    const label = el.labels?.[0], near = (n) => n && (n === el || el.contains(n) || n.contains(el) || label?.contains(n));
    // A link that wraps has several boxes; seeing any of them is enough.
    const seen = [...el.getClientRects()].some((b) => {
      const x = b.left + b.width / 2, y = b.top + Math.min(b.height / 2, Math.max(4, innerHeight - b.top - 4));
      return b.width >= 2 && b.height >= 2 && x > 0 && y > 0 && x < innerWidth && y < innerHeight && near(document.elementFromPoint(x, y));
    });
    // Visually hidden native inputs are fine when their label is what people see.
    const hidden = label && shown(label) ? false : !shown(el) || !seen;
    return { i, what: describe(el), y0: scrollY, parts: /^(date|time|datetime-local|month|week)$/.test(el.type) || /^(AUDIO|VIDEO)$/.test(el.tagName), hidden, changed: i < 0 ? true : look(el) !== P.rest[i], x: r.left + scrollX, y: r.top + scrollY, w: r.width, h: r.height, modal: !!el.closest("dialog:modal,[aria-modal=true]"), frame: el.tagName === "IFRAME" };
  };
  P.blur = () => { document.activeElement?.blur?.(); getSelection()?.removeAllRanges(); };
  P.at = (i) => {
    const el = P.controls[i];
    if (!el || !shown(el)) return null;
    el.scrollIntoView({ block: "center", inline: "center", behavior: "instant" });
    const r = el.getClientRects()[0] || el.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2, hit = document.elementFromPoint(x, y);
    return { x, y, covered: !hit || !(el.contains(hit) || hit.contains(el)), what: describe(el) };
  };
  P.look = (i) => look(P.controls[i]);
  const popups = () => [...document.querySelectorAll(POPUP)].filter((el) => shown(el) && (!el.hasAttribute("popover") || el.matches(":popover-open")));
  P.watch = (i) => {
    P.i = i; P.changes = 0; P.before = popups(); P.start = { url: location.href, y: scrollY, active: document.activeElement, value: P.controls[i]?.value };
    P.observer?.disconnect();
    P.observer = new MutationObserver((list) => { for (const m of list) if (P.quiet) P.noise.add(m.target); else if (!P.noise.has(m.target)) P.changes++; });
    P.observer.observe(document, { subtree: true, childList: true, attributes: true, characterData: true });
  };
  P.result = () => {
    const el = P.controls[P.i], opened = popups().filter((p) => !P.before.includes(p))[0], active = document.activeElement;
    P.popup = opened;
    return {
      changed: P.changes > 0, moved: location.href !== P.start.url, scrolled: Math.abs(scrollY - P.start.y) > 4, copied: !!P.copied, invalid: !!el?.form && !el.form.checkValidity() && /submit/.test(el.type),
      focusMoved: active !== el && active !== document.body && active !== P.start.active,
      popup: opened ? { what: describe(opened), modal: opened.matches("dialog:modal,[aria-modal=true]"), focusInside: opened.contains(active) } : null,
    };
  };
  P.popupOpen = () => !!P.popup && popups().includes(P.popup);
  P.backOnTrigger = () => { const el = P.controls[P.i], a = document.activeElement; return !el?.isConnected || a === el || el.contains(a); };

  // Things that look or behave like controls without being one.
  P.fakes = () => [...document.body.querySelectorAll("*")].filter((el) => {
    if (!shown(el) || el.closest(CONTROL + ",label,option") || el.querySelector(CONTROL)) return false;
    return el.onclick || (getComputedStyle(el).cursor === "pointer" && getComputedStyle(el.parentElement).cursor !== "pointer");
  }).slice(0, 40);
  P.anchors = () => [...document.querySelectorAll("a[href^='#']")].filter((a) => { const id = decodeURIComponent(a.getAttribute("href").slice(1)); return id && id !== "top" && shown(a) && !document.getElementById(id) && !document.getElementById("user-content-" + id) && !document.getElementsByName(id).length; }).map(describe);
  P.transitions = () => {
    const all = [], layout = [], slow = [];
    for (const el of document.body.querySelectorAll("*")) {
      const s = getComputedStyle(el), props = s.transitionProperty.split(/,\s*/), times = s.transitionDuration.split(/,\s*/).map((t) => px(t) * (t.endsWith("ms") ? 1 : 1000));
      if (!times.some((t) => t > 0) || !shown(el)) continue;
      if (props.includes("all")) all.push(describe(el));
      if (props.some((p) => /^(width|height|top|left|right|bottom|margin|padding)/.test(p))) layout.push(describe(el));
      if (el.matches("button,a,input,[role=button]") && Math.max(...times) > 400) slow.push(`${describe(el)} (${Math.max(...times)}ms)`);
    }
    return { all, layout, slow };
  };
  P.moving = () => document.getAnimations().filter((a) => a.playState === "running" && a.effect?.target && shown(a.effect.target) && a.effect.getKeyframes().some((k) => ["transform", "translate", "rotate", "scale", "left", "top", "width", "height", "backgroundPosition", "offsetDistance"].some((p) => k[p] !== undefined && k[p] !== "none")))
    .map((a) => ({ what: describe(a.effect.target), endless: a.effect.getComputedTiming().iterations === Infinity }));
}
