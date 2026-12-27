import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { findChrome } from "../skills/canvas-ui/scripts/lib/chrome.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
let chrome = true;
try { findChrome(); } catch { chrome = false; }

const probe = (page, ...args) => new Promise((done) => {
  const env = { ...process.env, ...(typeof args[0] === "object" ? args.shift() : {}) };
  const out = mkdtempSync(join(tmpdir(), "canvas-ui-probe-"));
  const child = spawn(process.execPath, [join(HERE, "../skills/canvas-ui/scripts/probe.mjs"), join(HERE, "fixtures", page), "--json", "--out", out, ...args], { env });
  let text = "", err = "";
  child.stdout.on("data", (d) => (text += d));
  child.stderr.on("data", (d) => (err += d));
  child.on("close", (code) => done({ code, report: text ? JSON.parse(text) : null, err }));
});
const opts = { skip: !chrome && "no Chrome found", timeout: 60000 };

test("probe.mjs finds every planted fault", opts, async () => {
  const [desktop, mobile] = await Promise.all([probe("broken.html"), probe("broken.html", "--size", "mobile")]);
  assert.equal(desktop.code, 1, desktop.err);
  const rules = desktop.report.findings.map((f) => f.rule);
  for (const r of ["deadControl", "deadAnchor", "noFocus", "focusHidden", "unreachable", "fakeButton", "noName", "placeholderLabel", "dialogFocus", "noEscape", "ignoresReducedMotion", "falseAffordance", "noHover", "noPress", "transitionAll", "slowControl", "endlessMotion"])
    assert.ok(rules.includes(r), `expected ${r} in ${rules}`);
  assert.deepEqual(desktop.report.findings.find((f) => f.rule === "deadControl").examples, ['button#dead "Dead"']);
  assert.ok(mobile.report.findings.some((f) => f.rule === "inputZoom"));
});

test("probe.mjs stays quiet on a page that works", opts, async () => {
  const { code, report, err } = await probe("working.html");
  assert.equal(code, 0, err);
  assert.deepEqual(report.findings, []);
  assert.equal(report.popups, 2);
  assert.equal(report.clicked, report.responded);
});

test("a browser that is stopped at launch is reported at once, with what to do", { timeout: 15000 }, async () => {
  const fake = join(mkdtempSync(join(tmpdir(), "canvas-ui-fake-")), "chrome");
  writeFileSync(fake, "#!/bin/sh\nexit 134\n", { mode: 0o755 });
  const started = Date.now();
  const { code, err } = await probe("working.html", { CHROME_PATH: fake });
  assert.equal(code, 3);
  assert.match(err, /request permission/);
  assert.ok(Date.now() - started < 5000);
});
