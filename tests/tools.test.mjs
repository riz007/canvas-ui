import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import {
  cpSync,
  existsSync,
  mkdtempSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { findChrome } from "../skills/canvas-ui/scripts/lib/chrome.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const node = (script, args) =>
  execFileSync(process.execPath, [join(ROOT, "skills/canvas-ui/scripts", script), ...args], {
    encoding: "utf8",
  });
const round = () => {
  const dir = mkdtempSync(join(tmpdir(), "canvas-ui-test-"));
  cpSync(join(ROOT, "examples/fieldnote/r1"), dir, {
    recursive: true,
    filter: (p) => !p.includes("/shots") && !p.endsWith("canvas.html"),
  });
  return dir;
};
let chrome = true;
try {
  findChrome();
} catch {
  chrome = false;
}

test("canvas.mjs embeds candidates, direction data and the token engine", () => {
  const dir = round();
  const out = node("canvas.mjs", [dir]);
  assert.match(out, /3 candidates/);
  const html = readFileSync(join(dir, "canvas.html"), "utf8");
  const data = JSON.parse(
    html.match(
      /<script id="canvas-data" type="application\/json">([\s\S]*?)<\/script>/,
    )[1],
  );
  assert.equal(data.candidates.length, 3);
  assert.equal(data.candidates[1].name, "Night Exterior");
  assert.ok(data.candidates[0].direction.tone);
  assert.ok(
    data.candidates.every((c) => c.html && !/<link[^>]+tokens\.css|<script src="content/.test(c.html)),
    "local files are packed in, since sandboxed pages can't load them",
  );
  assert.match(html, /function buildTokens/);
  assert.doesNotMatch(html, /^export /m);
});

test("canvas.mjs warns when two directions are variants of one", () => {
  const dir = round();
  const b = JSON.parse(readFileSync(join(dir, "b.direction.json"), "utf8"));
  const a = JSON.parse(readFileSync(join(dir, "a.direction.json"), "utf8"));
  writeFileSync(
    join(dir, "b.direction.json"),
    JSON.stringify({ ...b, type: a.type, engine: a.engine, color: a.color }),
  );
  assert.match(node("canvas.mjs", [dir]), /likely variants/);
});

test("tokens.mjs writes CSS for every card in a folder", () => {
  const dir = round();
  node("tokens.mjs", [dir]);
  for (const id of ["a", "b", "c"])
    assert.match(
      readFileSync(join(dir, `${id}.tokens.css`), "utf8"),
      /--accent-text:/,
    );
});

test(
  "shoot.mjs captures, lints and builds sheets",
  { skip: !chrome && "no Chrome found", timeout: 120000 },
  () => {
    const dir = round();
    const page = join(dir, "bad.html");
    writeFileSync(
      page,
      `<!doctype html><html><body style="margin:0;font-family:Inter">
    <h1 style="background:linear-gradient(90deg,#7c3aed,#2563eb);-webkit-background-clip:text;background-clip:text;color:transparent">Hi</h1>
    <p style="color:#bbb;background:#fff;font-size:10px">Low contrast tiny text</p>
    <div style="width:3000px;height:10px"></div></body></html>`,
    );
    const out = join(dir, "shots");
    node("shoot.mjs", [page, "--out", out, "--size", "800x600"]);
    const report = JSON.parse(readFileSync(join(out, "report.json"), "utf8"));
    const rules = report[0].lint.map((l) => l.rule);
    for (const r of [
      "lowContrast",
      "tinyText",
      "hScroll",
      "gradientText",
      "aiGradient",
    ])
      assert.ok(rules.includes(r), `expected ${r} in ${rules}`);

    node("shoot.mjs", [dir, "--out", out, "--sheet", "--squint", "--no-lint"]);
    assert.ok(
      existsSync(join(out, "sheet.png")) && existsSync(join(out, "squint.png")),
    );
  },
);

test(
  "shoot.mjs catches horizontal overflow on mobile, where the viewport widens to fit it",
  { skip: !chrome && "no Chrome found", timeout: 120000 },
  () => {
    const dir = mkdtempSync(join(tmpdir(), "canvas-ui-test-"));
    const page = join(dir, "wide.html");
    writeFileSync(
      page,
      `<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><body style="margin:0;font:16px/1.5 Georgia">
      <div style="display:flex"><code style="white-space:nowrap;font-size:20px">npx a-very-long-command-that-will-not-wrap/anywhere</code></div></body>`,
    );
    const out = join(dir, "shots");
    node("shoot.mjs", [page, "--out", out, "--size", "mobile"]);
    const report = JSON.parse(readFileSync(join(out, "report.json"), "utf8"));
    assert.ok(report[0].lint.some((l) => l.rule === "hScroll"), JSON.stringify(report[0].lint));
  },
);

const pageWith = (body, head = "") => {
  const dir = mkdtempSync(join(tmpdir(), "canvas-ui-test-"));
  const page = join(dir, "page.html");
  writeFileSync(
    page,
    `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>t</title>${head}<body>${body}</body></html>`,
  );
  return { dir, page };
};

test(
  "the lint knows the current house style of generated pages, and records what is kept",
  { skip: !chrome && "no Chrome found", timeout: 60000 },
  () => {
    const { dir, page } = pageWith(
      `<p class="k">Our story</p><h1>Bread worth <em>waiting</em> for</h1><p>Seamless baking for everyone.</p>
      <p class="k">Open daily</p><p>Flour · Water · Salt</p><p>Rye · Wheat</p><p>Bath · Bristol</p><a href="/a">Read more →</a> <a href="/b">Order now →</a>`,
      `<style>body{background:#f5f0e6;font:16px/1.5 Arial}h1{font:60px/1.1 Georgia,serif}.k{font-size:12px;letter-spacing:.15em;text-transform:uppercase}</style>`,
    );
    node("shoot.mjs", [page, "--out", dir, "--keep", "creamSerif=the bakery's paper bags"]);
    const lint = JSON.parse(readFileSync(join(dir, "report.json"), "utf8"))[0].lint;
    const rules = lint.map((l) => l.rule);
    for (const r of ["eyebrow", "accentWord", "trackedCaps", "middleDots", "arrowText", "buzzwords", "creamSerif"])
      assert.ok(rules.includes(r), `expected ${r} in ${rules}`);
    assert.ok(!rules.includes("hScroll"), "a desktop page that fits must not be reported as scrolling sideways");
    const kept = lint.find((l) => l.rule === "creamSerif");
    assert.equal(kept.level, "kept");
    assert.equal(kept.reason, "the bakery's paper bags");
  },
);

test("every rule is documented", () => {
  const src = readFileSync(join(ROOT, "skills/canvas-ui/scripts/lib/rules.js"), "utf8");
  const [lint, probe] = src.split("export const PROBE_RULES").map((s) => [...s.matchAll(/^ {2}(\w+): \["/gm)].map((m) => m[1]));
  const slop = readFileSync(join(ROOT, "skills/canvas-ui/references/slop.md"), "utf8");
  for (const r of lint) assert.ok(slop.includes(`\`${r}\``), `slop.md is missing ${r}`);
  assert.ok(probe.length > 15);
});

test("a card heading for a default look is flagged before anything is built", async () => {
  const { defaultLooks } = await import("../skills/canvas-ui/scripts/lib/looks.js");
  assert.match(defaultLooks({ color: { bg: "#f5f0e6", accent: "#b5532a" }, type: { display: { family: "Gloock", fallback: "serif" } } })[0], /cream/);
  assert.match(defaultLooks({ color: { bg: "#0a0a0a", accent: "#39ff5a" } })[0], /near-black/);
  assert.match(defaultLooks({ color: { bg: "#ffffff", accent: "#7c3aed" } })[0], /purple/);
  assert.deepEqual(defaultLooks(JSON.parse(readFileSync(join(ROOT, "skills/canvas-ui/templates/direction.json"), "utf8"))), []);
});

test(
  "the canvas keeps designs away from its own page, and can still tune them",
  { skip: !chrome && "no Chrome found", timeout: 60000 },
  async () => {
    const dir = round();
    writeFileSync(join(dir, "a.html"), `<!doctype html><html><head><title>A</title><link rel="stylesheet" href="a.tokens.css"></head><body style="background:var(--accent)"><script>
      let r = "reached"; try { parent.document.title; } catch { r = "blocked"; }
      setInterval(() => parent.postMessage({ test: r, bg: getComputedStyle(document.body).backgroundColor }, "*"), 50);</script></body></html>`);
    node("canvas.mjs", [dir]);
    const { launch } = await import("../skills/canvas-ui/scripts/lib/chrome.mjs");
    const { pathToFileURL } = await import("node:url");
    const browser = await launch();
    try {
      const page = await browser.newPage();
      await page.viewport(1440, 900);
      await page.goto(pathToFileURL(join(dir, "canvas.html")).href);
      await page.eval(`addEventListener("message", (e) => { if (e.data.test) window.__got = e.data; }); document.querySelector(".card .stage").click()`);
      await new Promise((r) => setTimeout(r, 900));
      const before = await page.eval("window.__got");
      assert.equal(before.test, "blocked");
      await page.eval(`(() => { const c = document.querySelector(".tune [data-color=accent]"); c.value = "#1f7a5c"; c.dispatchEvent(new Event("input", { bubbles: true })); })()`);
      await new Promise((r) => setTimeout(r, 400));
      assert.equal((await page.eval("window.__got")).bg, "rgb(31, 122, 92)");
      assert.notEqual(before.bg, "rgb(31, 122, 92)");
    } finally {
      await browser.close();
    }
  },
);
