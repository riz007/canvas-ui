#!/usr/bin/env node
// Assemble the docs site: page + samples + the skill's own modules + example canvases -> _site/
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { LINT_RULES, PROBE_RULES } from "../skills/canvas-ui/scripts/lib/rules.js";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), ".."), SKILL = join(ROOT, "skills/canvas-ui");
const OUT = join(ROOT, process.argv[2] || "_site");
rmSync(OUT, { recursive: true, force: true });
mkdirSync(join(OUT, "lib"), { recursive: true });
for (const f of ["docs.css", "docs.js", "samples", "proof", "share.png"]) if (existsSync(join(ROOT, "site", f))) cpSync(join(ROOT, "site", f), join(OUT, f), { recursive: true });
for (const f of ["lint-page.js", "rules.js", "tokens-core.js"]) cpSync(join(SKILL, "scripts/lib", f), join(OUT, "lib", f));
cpSync(join(ROOT, "assets/readme/canvas.png"), join(OUT, "canvas.png"));
writeFileSync(join(OUT, ".nojekyll"), "");

const EXAMPLES = {
  tidepool: ["Tidepool", "A surf school. Most people book from a phone, a few days before they arrive."],
  rootstock: ["Rootstock", "A coffee roaster's day: what to roast next, and which beans are running out."],
  proof: ["Proof", "A jar lid that tells home bakers when their starter peaks."],
  fieldnote: ["Fieldnote", "Location recordings for film and game sound."],
};
const png = (file) => { const b = readFileSync(file); return [b.readUInt32BE(16), b.readUInt32BE(20)]; };
let examples = "";
for (const [id, [name, line]] of Object.entries(EXAMPLES)) for (const round of readdirSync(join(ROOT, "examples", id)).filter((r) => /^r\d+$/.test(r))) {
  const src = join(ROOT, "examples", id, round);
  execFileSync(process.execPath, [join(SKILL, "scripts/canvas.mjs"), src], { stdio: "ignore" });
  cpSync(src, join(OUT, "examples", id, round), { recursive: true, filter: (p) => !p.endsWith("report.json") });
  const [w, h] = png(join(src, "shots/sheet.png"));
  examples += `<a href="examples/${id}/${round}/canvas.html"><img src="examples/${id}/${round}/shots/sheet.png" width="${w}" height="${h}" loading="lazy" alt="Three first screens for ${name}, side by side"><h3>${name}</h3><p>${line}</p></a>`;
}

const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
const group = (title, rules, open) => `<details${open ? " open" : ""}><summary>${title}</summary><dl class="rules">${rules.map(([, [, label, fix]]) => `<div><dt>${esc(label)}</dt><dd>${esc(fix)}</dd></div>`).join("")}</dl></details>`;
const pick = (rules, ...levels) => Object.entries(rules).filter(([, r]) => levels.includes(r[0]));
const rules = group("Defects the lint finds", pick(LINT_RULES, "fix", "check")) + group("Tells the lint finds", pick(LINT_RULES, "tell")) + group("What the probe finds by using the page", pick(PROBE_RULES, "fix", "check", "tell"));

// Written by the real probe: node skills/canvas-ui/scripts/probe.mjs site/samples/order-broken.html --json
const report = JSON.parse(readFileSync(join(ROOT, "site/probe-broken.json"), "utf8"));
const probe = [`${report.controls} controls. Clicked ${report.clicked}, ${report.responded} did something.`, "", ...report.findings.filter((f) => f.level === "fix").map((f) => `<span class="f">fix</span>  ${esc(f.label)}\n     ${esc(f.examples.join(", "))}`)].join("\n");
const proof = existsSync(join(ROOT, "site/proof.html")) ? readFileSync(join(ROOT, "site/proof.html"), "utf8") : "";

let html = readFileSync(join(ROOT, "site/index.html"), "utf8");
for (const [slot, value] of Object.entries({ RULES: rules, PROBE: probe, EXAMPLES: examples, PROOF: proof })) {
  if (!html.includes(`<!--${slot}-->`)) throw new Error(`index.html has no ${slot} slot`);
  html = html.replace(`<!--${slot}-->`, () => value);
}
writeFileSync(join(OUT, "index.html"), html);
console.log(`site → ${OUT}`);
