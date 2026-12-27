// The docs page runs the skill's own lint and token engine, so what you see here is what your agent gets.
import { lintPage } from "./lib/lint-page.js";
import { LINT_RULES } from "./lib/rules.js";
import { buildTokens, DIALS } from "./lib/tokens-core.js";

const $ = (s) => document.querySelector(s);
const NAMES = {
  creamSerif: "Cream page, serif headline", accentWord: "One word dressed up", eyebrow: "Label above the headline", middleDots: "Facts joined by dots", arrowText: "Arrows on the links",
  statRow: "Big numbers nobody gave us", emojiIcon: "Emoji as icons", iconTiles: "Three icon tiles", buzzwords: "Filler words", trackedCaps: "Letter-spaced capitals", monoCostume: "Monospace labels",
};

/* ---- the sample ---- */
const frame = $("#sample"), list = $("#findings"), verdict = $("#verdict"), all = $("#fixall");
const fixed = new Set();
let order = [];

function run() {
  const w = frame.contentWindow, d = frame.contentDocument;
  d.getElementById("marks")?.remove();
  const hits = [];
  // Run it inside the frame, so it reads that page and not this one.
  const found = new w.Function("rules", "onFind", `return (${lintPage.toString()})(rules, {}, onFind)`)(LINT_RULES, (rule, el) => hits.push([rule, el]));
  return { found: found.filter((f) => f.level === "tell"), hits };
}
// Mark the words, not the full width of their block.
const box = (el) => { const g = el.ownerDocument.createRange(); g.selectNodeContents(el); const r = g.getBoundingClientRect(); return el.children.length > 2 || !r.width ? el.getBoundingClientRect() : r; };
function mark(hits) {
  const w = frame.contentWindow, d = frame.contentDocument, layer = d.createElement("div");
  layer.id = "marks"; layer.setAttribute("aria-hidden", "true");
  layer.style.cssText = `position:absolute;left:0;top:0;width:100%;height:${d.documentElement.scrollHeight}px;pointer-events:none;overflow:hidden`;
  let svg = "", tags = "";
  hits.forEach(([rule, el]) => {
    const n = order.indexOf(rule) + 1, r = box(el), x = r.left + w.scrollX, y = r.top + w.scrollY;
    if (!n || !r.width) return;
    const p = 7, x0 = Math.max(4, x - p), y0 = y - p / 2, x1 = Math.min(d.documentElement.clientWidth - 6, x + r.width + p), y1 = y + r.height + p / 2, wob = 3 + (n % 3);
    svg += `<path d="M${x0 + 8} ${y0 + wob}Q${(x0 + x1) / 2} ${y0 - wob} ${x1 - 3} ${y0 + 2}Q${x1 + wob / 2} ${(y0 + y1) / 2} ${x1 - 4} ${y1}Q${(x0 + x1) / 2} ${y1 + wob} ${x0 + 2} ${y1 - 1}Q${x0 - wob / 2} ${(y0 + y1) / 2} ${x0 + 12} ${y0 - 1}"/>`;
    tags += `<b style="position:absolute;left:${Math.max(2, x0 - 10)}px;top:${Math.max(2, y0 - 12)}px;width:24px;height:24px;border-radius:50%;background:#b5121b;color:#fff;font:700 14px/24px sans-serif;text-align:center">${n}</b>`;
  });
  layer.innerHTML = `<svg width="100%" height="100%" style="position:absolute;inset:0" fill="none" stroke="#b5121b" stroke-width="2.5" stroke-linecap="round">${svg}</svg>${tags}`;
  d.body.append(layer);
}
function paint() {
  const { found, hits } = run();
  if (!order.length) order = [...new Set(hits.map(([r]) => r))].filter((r) => found.some((f) => f.rule === r)).sort((a, b) => top(hits, a) - top(hits, b));
  const left = new Set(found.map((f) => f.rule));
  mark(hits);
  if (!list.children.length) {
    list.innerHTML = order.map((r, i) => `<li><button type="button" data-rule="${r}" title="${LINT_RULES[r][2]}"><i>${i + 1}</i><span>${NAMES[r] || LINT_RULES[r][1]}</span><b>Fix</b></button></li>`).join("");
  }
  for (const b of list.querySelectorAll("button")) {
    const done = fixed.has(b.dataset.rule);
    b.classList.toggle("fixed", done); b.setAttribute("aria-pressed", done); b.querySelector("b").textContent = done ? "Undo" : "Fix";
  }
  verdict.textContent = left.size ? `${left.size} sign${left.size > 1 ? "s" : ""} that nobody decided.` : "The lint is clean. And you'd still forget this page by lunch. Removing slop isn't the same as designing.";
  all.textContent = left.size ? "Fix all of them" : "See it with a direction";
}
const top = (hits, rule) => hits.find(([r]) => r === rule)[1].getBoundingClientRect().top;
const setFix = (rule, on) => { on ? fixed.add(rule) : fixed.delete(rule); frame.contentWindow.setFix(rule, on); };

list.addEventListener("click", (e) => { const b = e.target.closest("button"); if (b) { setFix(b.dataset.rule, !fixed.has(b.dataset.rule)); paint(); } });
all.addEventListener("click", () => { if (all.textContent.startsWith("See")) return view("directed"); order.forEach((r) => setFix(r, true)); paint(); });
let showing = "generated";
function view(name) {
  showing = name;
  document.querySelectorAll("[data-view]").forEach((b) => b.setAttribute("aria-pressed", b.dataset.view === name));
  list.hidden = all.hidden = name === "directed";
  if (name === "directed") verdict.textContent = "Same bakery, same facts. This one began with a question: what does someone want from a bakery at ten in the morning? What's out, and what's left. Try holding a loaf.";
  frame.src = `samples/${name}.html`;
}
document.querySelector(".seg").addEventListener("click", (e) => { const b = e.target.closest("button"); if (b && b.dataset.view !== showing) view(b.dataset.view); });
async function ready() {
  if (showing !== "generated" || !frame.contentWindow.setFix) return;
  await frame.contentDocument.fonts.ready;
  fixed.forEach((r) => frame.contentWindow.setFix(r, true));
  paint();
}
frame.addEventListener("load", ready);
if (frame.contentDocument?.readyState === "complete") ready();
let resizing; new ResizeObserver(() => { clearTimeout(resizing); resizing = setTimeout(() => order.length && showing === "generated" && mark(run().hits), 150); }).observe(frame);

/* ---- dials ---- */
const card = { tone: { energy: 60, finish: 70, density: 30, weight: 70, formality: 35 }, color: { bg: "#e9f1ec", ink: "#0f2b26", accent: "#0f6b5c" }, type: { base: 17 } };
const LABEL = { energy: "Energy", finish: "Finish", density: "Density", weight: "Weight", formality: "Formality" };
$("#dialform").innerHTML = Object.entries(DIALS).map(([k, [lo, hi]]) => `<label>${LABEL[k]}<span>${lo} to ${hi}</span><input type="range" min="0" max="100" value="${card.tone[k]}" data-dial="${k}"></label>`).join("") + `<label>Accent<input type="color" value="${card.color.accent}" data-accent></label>`;
function dials() {
  const { vars } = buildTokens(card), out = $("#dialout");
  for (const [k, v] of Object.entries(vars)) if (!k.startsWith("--font")) out.style.setProperty(k === "--ink" ? "--ink-d" : k, v);
}
$("#dialform").addEventListener("input", (e) => { const t = e.target; if (t.dataset.dial) card.tone[t.dataset.dial] = +t.value; else card.color.accent = t.value; dials(); });
$("#dialform").addEventListener("submit", (e) => e.preventDefault());
$("#join").addEventListener("click", (e) => { const on = e.target.getAttribute("aria-pressed") !== "true"; e.target.setAttribute("aria-pressed", on); e.target.textContent = on ? "You're in, press to leave" : "Join tomorrow"; $("#tide").textContent = on ? "See you at six" : "Water is 11 degrees"; });
dials();

/* ---- copy buttons and contents ---- */
document.addEventListener("click", async (e) => {
  const b = e.target.closest("[data-copy]"); if (!b) return;
  const code = document.getElementById(b.dataset.copy);
  try { await navigator.clipboard.writeText(code.textContent); b.textContent = "Copied"; }
  catch { getSelection().selectAllChildren(code); b.textContent = "Selected"; }
  setTimeout(() => (b.textContent = "Copy"), 1800);
});
const links = [...document.querySelectorAll(".toc a")];
const io = new IntersectionObserver((seen) => {
  for (const s of seen) if (s.isIntersecting) links.forEach((a) => (a.hash === "#" + s.target.id ? a.setAttribute("aria-current", "true") : a.removeAttribute("aria-current")));
}, { rootMargin: "-20% 0px -70% 0px" });
links.forEach((a) => io.observe(document.querySelector(a.hash)));
