# canvas-ui

[![skills.sh](https://skills.sh/b/riz007/canvas-ui)](https://skills.sh/riz007/canvas-ui)
[![test](https://github.com/riz007/canvas-ui/actions/workflows/test.yml/badge.svg)](https://github.com/riz007/canvas-ui/actions/workflows/test.yml)

**Design that doesn't look generated. Or act like it.**

canvas-ui is a design skill for coding agents. It makes them choose a direction before they build, then checks the finished page by looking at it and by using it.

**[Read the docs and take a generated page apart](https://riz007.github.io/canvas-ui/)**

![Three directions for one product: a search-first workspace, a single recording as the whole screen, and a map](assets/readme/directions.png)

## Install

```bash
npx skills add riz007/canvas-ui
```

It works with Claude Code, Codex, Gemini CLI, Cursor, Copilot, OpenCode and the [other agents](https://github.com/vercel-labs/skills) the skills tool supports. There are other ways in:

| For | Do this |
| --- | --- |
| Claude Code, as a plugin | `/plugin install canvas-ui --marketplace riz007/canvas-ui` |
| Gemini CLI, as an extension | `gemini extensions install https://github.com/riz007/canvas-ui` |
| From a clone | `./install.sh claude`, `./install.sh agents` (Codex and Gemini CLI), or `./install.sh --help` |
| A chat with no file access | Paste [the portable prompt](adapters/generic/PROMPT.md) |

Then ask for what you want:

- "Use canvas-ui to explore three directions for our booking app."
- "This page looks like AI made it. Redesign it."
- "Review our checkout with canvas-ui. Don't change anything."

If you have several design skills installed, name this one. Otherwise your agent picks.

## Why pages come out the same

A model fills every gap in a brief with the most likely answer, and that answer is the same for a bakery and a bank. Banning a style doesn't help for long, because the model moves to its next default: from purple gradients to cream with a serif, then to black with one green button.

canvas-ui works on the missing decision instead.

1. **Words first.** The agent studies the product and its competitors, then sends you three directions in a few lines each. Each one starts from something real, such as a harbour's tide board or a roaster's gauges, and any two may share at most one of layout, type, color and main image.
2. **A canvas to compare them.** See three first screens side by side. Blur them to check they're really different, hide the names, drag the dials, leave notes, and press Pick. It copies one instruction to paste back.
3. **The build.** Real content, the main flow, and the empty, slow and failed states. Behavior comes from your project's library, the browser or a headless library, never from scratch.
4. **The checks.** All of them run on the rendered page, not the code.

![The comparison canvas](assets/readme/canvas.png)

## The checks

**The lint** (`shoot.mjs`) takes the screenshots and reads the page. It finds real defects, such as low contrast, clipped text and sideways scrolling, and it finds tells: cream with a serif, a label over every heading, one italic word in a headline, facts joined by dots, rows of invented numbers. The agent removes a tell, or keeps it with a written reason.

**The probe** (`probe.mjs`) uses the page. It tabs through everything, clicks every button, opens and closes every popup, and loads the page again with reduced motion on.

```
$ node skills/canvas-ui/scripts/probe.mjs site/samples/order-broken.html
  3 controls, 3 tab stops; clicked 2, 1 did something, 1 opened a popup
  ✖ fix   deadControl: Control does nothing when clicked ×1 — button.ghost "See pickup times"
  ✖ fix   noFocus: No visible change when a control gets keyboard focus ×2 — button#go "Reserve"; …
  ✖ fix   noEscape: Escape doesn't close the popup ×1 — div#ok "Success! Your order is confirmed"
  …
```

It exits with 1 when there's something to fix, so you can run it in CI. On a page you don't host, it only presses Tab unless you pass `--click`. While clicking, it blocks every request that would change data.

Both need Node 20+ and Chrome, Edge, Chromium or Brave. Neither installs anything. Every check is listed [in the docs](https://riz007.github.io/canvas-ui/#checks).

## Does it help?

The same model got the same brief twice, with the skill and without. It worked alone and nothing was edited.

| Without | With canvas-ui |
| --- | --- |
| ![A teal hero with a slogan and two pill buttons](site/proof/tidepool-without.jpg) | ![A green page that says Good for beginners in very large type, with day tabs above and wave readings below](site/proof/tidepool-with.jpg) |

The brief said visitors mostly want to know whether the waves suit a beginner on their day. One page opens with a slogan, the other with the answer. It cost $0.70 instead of $0.32. A second brief, a dashboard, had a more mixed result, and [the docs show both](https://riz007.github.io/canvas-ui/#proof).

## Limits

- The checks know patterns. They can tell you a page isn't broken or obviously default, not that it's good.
- The probe can tell that a button did something, not that it did the right thing.
- An agent that can't view images can follow the method but can't judge the result. It's told to say so.
- Tested end to end in Claude Code and Codex. It installs correctly for Gemini CLI, but I haven't run a full design there yet.
- Codex runs in a sandbox that stops Chrome. The skill asks you to approve the two commands that need it. Say no and you still get a page, but one nobody has looked at.

## Working on it

```
skills/canvas-ui/   the skill: SKILL.md, references, scripts, the canvas, a card template
site/               the docs page, with live samples
examples/           four direction rounds
adapters/           the portable prompt, and rules for Cursor and older Gemini CLI and Codex builds
tests/              npm test
```

```bash
npm test        # the browser tests are skipped if there's no Chrome
npm run site    # builds the docs into _site/
```

The browser guidance draws on [Modern Web Guidance](https://github.com/GoogleChrome/modern-web-guidance), and the list of tells was checked against Anthropic's frontend-design skill and [Hallmark](https://github.com/Nutlope/hallmark). The idea of comparing directions side by side began with [oil-ui](https://github.com/oil-oil/oil-ui).

MIT licensed.
