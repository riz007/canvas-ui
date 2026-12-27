#!/usr/bin/env node
// Use the page the way a person does: real Tab, click, press and Escape in an isolated headless Chrome.
import { existsSync, mkdirSync, statSync, writeFileSync } from "node:fs";
import { basename, extname, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { launch } from "./lib/chrome.mjs";
import { installProbe } from "./lib/probe-page.js";
import { PROBE_RULES } from "./lib/rules.js";

const HELP = `canvas-ui probe: find the controls that don't work

Usage:
  node probe.mjs <url | file.html> [options]

It tabs through the page, clicks every button, opens and closes every popup, and loads the page
again with reduced motion on. Then it lists what failed and draws the tab order on a screenshot.

Options:
  --size <s>      desktop (1440x900) | tablet | mobile | WxH. Default desktop. Run mobile as well
  --max <n>       Most controls to click. Default 30
  --no-click      Only test the keyboard, names and motion
  --click         Click on a remote site too. Off by default: only file:// and localhost are clicked
  --keep "<rule>=<why>"   Record why a tell stays (repeatable)
  --out <dir>     Output folder. Default .canvas-ui/probe
  --json          Print the report as JSON

While it clicks, every request that could change data (POST, PUT, PATCH, DELETE) is blocked, and
controls named like "Delete" or "Pay" are skipped. Exit code 1 means there is something to fix, 3 means the browser could not start.
`;
const argv = process.argv.slice(2);
const die = (m) => { console.error(`probe: ${m}`); process.exit(2); };
if (!argv.length || argv.includes("-h") || argv.includes("--help")) { console.log(HELP); process.exit(0); }
const SIZES = { mobile: [390, 844], tablet: [820, 1180], desktop: [1440, 900] };
const opt = { size: "desktop", max: 30, out: ".canvas-ui/probe" }, keeps = {};
let target;
for (let i = 0; i < argv.length; i++) {
  const a = argv[i];
  if (["--size", "--max", "--out"].includes(a)) opt[a.slice(2)] = argv[++i] ?? die(`${a} needs a value`);
  else if (["--json", "--click", "--no-click"].includes(a)) opt[a.slice(2)] = true;
  else if (a === "--keep") { const [r, ...w] = (argv[++i] || "").split("="); if (PROBE_RULES[r]?.[0] !== "tell" || !w.join("").trim()) die('--keep needs a tell and a reason, e.g. --keep "noHover=touch-only kiosk"'); keeps[r] = w.join("=").trim(); }
  else if (a.startsWith("--")) die(`Unknown option ${a}. Run with --help.`);
  else if (target) die("Give one page at a time."); else target = a;
}
const [w, h] = SIZES[opt.size] || opt.size.match(/^(\d+)x(\d+)$/)?.slice(1).map(Number) || die(`Bad size "${opt.size}".`);
if (!target) die("Give a URL or an HTML file.");
const remote = /^https?:\/\//.test(target);
const [path, query] = target.split(/(?=[?#])/, 2);
if (!remote && (!existsSync(path) || statSync(path).isDirectory())) die(`Not a page: ${target}`);
const url = remote ? target : pathToFileURL(resolve(path)).href + (query || "");
const local = !remote || /^(localhost|127\.0\.0\.1|\[::1\]|.+\.(localhost|test))$/.test(new URL(url).hostname);
const clicking = !opt["no-click"] && (local || opt.click);
const RISKY = /\b(delete|remove|erase|pay|buy|purchase|order now|place order|send|publish|sign ?out|log ?out|unsubscribe|deactivate|reset)\b/i;

const mobile = w < 600, sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const found = new Map(), stats = { controls: 0, tabStops: 0, clicked: 0, responded: 0, popups: 0, skipped: [] };
const add = (rule, example) => {
  const [level, label, fix] = PROBE_RULES[rule];
  if (!found.has(rule)) found.set(rule, { rule, level: keeps[rule] ? "kept" : level, label, fix, ...(keeps[rule] ? { reason: keeps[rule] } : {}), count: 0, examples: [] });
  const f = found.get(rule); f.count++; if (f.examples.length < 4 && !f.examples.includes(example)) f.examples.push(example);
};
const outDir = resolve(opt.out); mkdirSync(outDir, { recursive: true });
const stem = `${basename(remote ? new URL(url).pathname : path, extname(path)).replace(/[^\w-]+/g, "-") || "index"}-${opt.size}`;

const browser = await launch().catch((e) => { console.error(`probe: not run. ${e.message}`); process.exit(3); });
let errors = [], stops = [];
try {
  await Promise.all([keyboardAndNames(), reducedMotion(), clicking ? clicks() : null]);
} catch (e) { await browser.close(); die(String(e?.message || e).split("\n")[0]); }
await browser.close();

async function open({ reduced = false, block = false } = {}) {
  const page = await browser.newPage();
  await page.viewport(w, h, { mobile, reducedMotion: reduced });
  await page.send("Emulation.setFocusEmulationEnabled", { enabled: true });
  page.requests = 0;
  if (block) {
    await page.send("Fetch.enable", { patterns: [{ urlPattern: "*" }] });
    page.on("Fetch.requestPaused", ({ requestId, request }) => {
      page.requests++;
      const safe = ["GET", "HEAD", "OPTIONS"].includes(request.method);
      page.send(safe ? "Fetch.continueRequest" : "Fetch.failRequest", { requestId, ...(safe ? {} : { errorReason: "BlockedByClient" }) }).catch(() => {});
    });
    page.on("Page.javascriptDialogOpening", () => { page.nativeDialog = true; page.send("Page.handleJavaScriptDialog", { accept: false }).catch(() => {}); });
    await page.send("Page.addScriptToEvaluateOnNewDocument", { source: `{ const did = () => { (window.__probe ||= {}).copied = true; }; const c = navigator.clipboard; if (c) { c.writeText = async () => did(); c.write = async () => did(); } window.open = () => { did(); return null; }; window.print = did; const play = HTMLMediaElement.prototype.play; HTMLMediaElement.prototype.play = function () { did(); return play.call(this); }; }` });
  }
  page.load = async (wait = 350) => { await page.goto(url, { wait }); await page.eval(`(${installProbe.toString()})()`); return page.eval("__probe.collect()"); };
  return page;
}
async function key(page, name, code) {
  await page.send("Input.dispatchKeyEvent", { type: "rawKeyDown", key: name, code: name, windowsVirtualKeyCode: code });
  await page.send("Input.dispatchKeyEvent", { type: "keyUp", key: name, code: name, windowsVirtualKeyCode: code });
}
function mouse(page, type, p, down) {
  return page.send("Input.dispatchMouseEvent", { type, x: p.x, y: p.y, button: down === undefined ? "none" : "left", buttons: down ? 1 : 0, clickCount: down === undefined ? 0 : 1 });
}

async function keyboardAndNames() {
  const page = await open(), controls = await page.load();
  stats.controls = controls.length;
  for (const c of controls) {
    if (c.noName) add("noName", c.what);
    if (c.placeholderOnly) add("placeholderLabel", c.what);
    if (mobile && c.fontSize && c.fontSize < 16) add("inputZoom", `${c.what} (${c.fontSize}px)`);
  }
  for (const a of await page.eval("__probe.anchors()")) add("deadAnchor", a);
  const t = await page.eval("__probe.transitions()");
  t.all.forEach((x) => add("transitionAll", x)); t.layout.forEach((x) => add("layoutMotion", x)); t.slow.forEach((x) => add("slowControl", x));

  // A click handler on a plain element: ask the browser, since frameworks hide listeners from the DOM.
  const { result } = await page.send("Runtime.evaluate", { expression: "__probe.fakes()" });
  const { result: list } = await page.send("Runtime.getProperties", { objectId: result.objectId, ownProperties: true });
  for (const p of list.filter((x) => /^\d+$/.test(x.name))) {
    const { listeners } = await page.send("DOMDebugger.getEventListeners", { objectId: p.value.objectId });
    const { result: d } = await page.send("Runtime.callFunctionOn", { objectId: p.value.objectId, functionDeclaration: "function(){ return __probe.describe(this) + (Object.keys(this).some((k) => k.startsWith('__reactProps') && this[k].onClick) ? '\\u0000' : ''); }", returnByValue: true });
    const react = d.value.endsWith("\u0000");
    add(react || listeners.some((l) => /^(click|mousedown|pointerdown|pointerup)$/.test(l.type)) ? "fakeButton" : "falseAffordance", d.value.replace("\u0000", ""));
  }

  const seen = new Map();
  let limit = controls.length * 2 + 20, n = 0, frames = 0;
  for (; n < limit; n++) {
    await key(page, "Tab", 9);
    await sleep(25);
    let f = await page.eval("__probe.focused()");
    if (f.end) break;
    // Rings ease in and smooth scrolling takes a moment: look again until the page has settled.
    for (let t = 0, was = -1; t < 6 && !f.end && (!f.changed || f.hidden) && (t < 2 || was !== f.y0); t++) { was = f.y0; await sleep(180); f = await page.eval("__probe.focused()"); }
    if (f.end) break;
    if (f.frame) { if (++frames > 400) break; limit++; continue; } // tab on through an embedded page
    const id = f.i >= 0 ? f.i : f.what;
    if (f.parts && seen.has(id) && seen.get(id) === seen.size - 1) { limit++; if (++frames > 400) break; continue; } // day, month and year are separate stops
    if (seen.has(id)) {
      const missed = controls.filter((c) => !seen.has(c.i) && !c.roving);
      if (missed.length && seen.get(id) > 0 && !f.modal) add("keyboardTrap", `${f.what} comes round again before ${missed[0].what}`);
      break;
    }
    seen.set(id, seen.size); stops.push(f);
    if (f.hidden) add("focusHidden", f.what); else if (!f.changed && !(await ringDrawn(page, f))) add("noFocus", f.what);
  }
  stats.tabStops = stops.length;
  if (n < limit && frames <= 400) for (const c of controls) if (!seen.has(c.i) && !c.roving) add("unreachable", c.what);
  errors = [...new Set(page.consoleErrors)].slice(0, 5);

  await page.eval("__probe.blur(); scrollTo(0, 0)");
  await page.eval(`(() => { const box = document.createElement("div"); box.style.cssText = "position:absolute;inset:0;z-index:2147483647;pointer-events:none"; const stops = ${JSON.stringify(stops)};
    const mid = (s) => (s.x + Math.min(s.w / 2, 14)) + "," + (s.y + Math.min(s.h / 2, 14));
    box.innerHTML = '<svg style="position:absolute;left:0;top:0;overflow:visible" width="1" height="1"><polyline fill="none" stroke="#e5007a" stroke-width="1.5" stroke-dasharray="5 4" points="' + stops.map(mid).join(" ") + '"/></svg>' + stops.map((s, i) => '<i style="position:absolute;left:' + (s.x - 3) + 'px;top:' + (s.y - 3) + 'px;width:' + (s.w + 6) + 'px;height:' + (s.h + 6) + 'px;border:1.5px solid #e5007a;border-radius:4px"></i><b style="position:absolute;left:' + (s.x - 10) + 'px;top:' + (s.y - 10) + 'px;min-width:20px;height:20px;border-radius:10px;background:#e5007a;color:#fff;font:700 12px/20px system-ui;text-align:center">' + (i + 1) + "</b>").join("");
    document.documentElement.appendChild(box); })()`);
  writeFileSync(join(outDir, `${stem}-tab-order.png`), await page.screenshot({ full: true }));
  await page.close();
}

// The styles didn't change, so compare pixels: some rings are drawn by another element.
async function ringDrawn(page, f) {
  const clip = { x: Math.max(0, f.x - 8), y: Math.max(0, f.y - 8), width: f.w + 16, height: f.h + 16 };
  const on = await page.screenshot({ clip, full: true });
  await page.eval("window.__probe.was = document.activeElement; document.activeElement.blur()"); await sleep(200);
  const off = await page.screenshot({ clip, full: true });
  await page.eval("__probe.was.focus({ preventScroll: true })");
  return !on.equals(off);
}

async function reducedMotion() {
  const page = await open({ reduced: true }); await page.load(1200);
  for (const m of await page.eval("__probe.moving()")) add("ignoresReducedMotion", m.what);
  await page.close();
  const normal = await open(); await normal.load(1200);
  for (const m of await normal.eval("__probe.moving()")) if (m.endless) add("endlessMotion", m.what);
  await normal.close();
}

async function clicks() {
  const page = await open({ block: true });
  let controls = await page.load(), dirty = false;
  const wanted = controls.filter((c) => (c.kind !== "a" || !c.href || c.href === "#" || c.href.startsWith("javascript:")) && !["input", "select", "textarea"].includes(c.kind) || /^(submit|button)$/.test(c.type)).filter((c) => !c.roving && !c.current && c.action);
  const skipped = remote && !local ? wanted.filter((c) => RISKY.test(c.name)) : [];
  stats.skipped = skipped.map((c) => c.what);
  const queue = wanted.filter((c) => !skipped.includes(c));
  if (queue.length > +opt.max) stats.skipped.push(`${queue.length - opt.max} more (raise --max)`);
  for (const c of queue.slice(0, +opt.max)) {
    if (dirty) { controls = await page.load(200); dirty = false; }
    if (controls[c.i]?.what !== c.what) continue;
    const at = await page.eval(`__probe.at(${c.i})`);
    if (!at || at.covered) continue; // the lint reports covered text; this can't be clicked by hand either
    page.nativeDialog = false;
    await page.eval(`__probe.copied = false; __probe.quiet = true; __probe.watch(${c.i})`);
    await mouse(page, "mouseMoved", { x: 0, y: 0 }); await sleep(120);
    const rest = await page.eval(`__probe.look(${c.i})`);
    await mouse(page, "mouseMoved", at); await sleep(170);
    const hover = await page.eval(`__probe.look(${c.i})`);
    await page.eval("__probe.quiet = false; __probe.changes = 0");
    const requests = page.requests;
    await mouse(page, "mousePressed", at, true); await sleep(110);
    const press = await page.eval(`window.__probe?.controls?.[${c.i}]?.isConnected ? __probe.look(${c.i}) : null`).catch(() => null);
    await mouse(page, "mouseReleased", at, false); await sleep(330);
    stats.clicked++; dirty = true;
    const r = await page.eval("window.__probe?.result ? __probe.result() : { moved: true }").catch(() => ({ moved: true }));
    if (!mobile && rest === hover) add("noHover", c.what);
    if (press !== null && press === hover && !r.moved) add("noPress", c.what);
    if (r.changed || r.moved || r.scrolled || r.copied || r.focusMoved || r.popup || r.invalid || page.nativeDialog || page.requests > requests) stats.responded++;
    else { add("deadControl", c.what); dirty = false; }
    if (r.popup) {
      stats.popups++;
      if (r.popup.modal && !r.popup.focusInside) add("dialogFocus", `${r.popup.what} from ${c.what}`);
      await key(page, "Escape", 27); await sleep(420);
      if (await page.eval("__probe.popupOpen()")) add("noEscape", r.popup.what);
      else if ((r.popup.modal || r.popup.focusInside) && !(await page.eval("__probe.backOnTrigger()"))) add("focusLost", `${r.popup.what} back to ${c.what}`);
    }
  }
  await page.close();
}

const rank = ["fix", "check", "tell", "kept"], findings = [...found.values()].sort((a, b) => rank.indexOf(a.level) - rank.indexOf(b.level));
const report = { target, size: `${w}x${h}`, ...stats, clicksTested: clicking, errors, findings, tabOrder: stops.map((s) => s.what) };
writeFileSync(join(outDir, `${stem}.json`), JSON.stringify(report, null, 2));
const failed = findings.some((f) => f.level === "fix");
if (opt.json) console.log(JSON.stringify(report, null, 2));
else {
  const rel = (p) => p.replace(process.cwd() + "/", "");
  console.log(`${target}  [${w}x${h}]\n  ${stats.controls} controls, ${stats.tabStops} tab stops${clicking ? `; clicked ${stats.clicked}, ${stats.responded} did something, ${stats.popups} opened a popup` : "; clicks not tested" + (remote && !local ? " (remote site, pass --click to allow)" : "")}`);
  if (stats.skipped.length) console.log(`  not clicked: ${stats.skipped.join(", ")}`);
  for (const e of errors) console.log(`  ✖ console: ${e}`);
  for (const f of findings) console.log(`  ${{ fix: "✖ fix  ", check: "? check", tell: "◇ tell ", kept: "· kept " }[f.level]} ${f.rule}: ${f.label} ×${f.count} — ${f.reason || f.examples.join("; ")}${f.level === "kept" ? "" : `\n            ${f.fix}`}`);
  if (!findings.length) console.log("  Nothing to fix.");
  console.log(`tab order ${rel(join(outDir, `${stem}-tab-order.png`))}  (look at it: the line should follow reading order)\nreport    ${rel(join(outDir, `${stem}.json`))}`);
}
process.exit(failed ? 1 : 0);
