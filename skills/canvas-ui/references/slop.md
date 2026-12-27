# Slop: what it is and how to catch it

Slop is a page where nobody decided. The model filled each gap with the most likely answer, and the most likely answer is the same for every product. So the tells aren't ugly in themselves. They're a sign that a decision is missing.

Removing the tell isn't enough. **Swapping cream for white, or a serif for a grotesque, just moves you to the next default.** Go back to the card, find the decision that was skipped, and make it from something true about the product: its material, its users, its numbers, the place it's used.

## The looks to recognize

Most generated pages land in one of these. Know them by sight.

1. **The boutique.** Cream page, high-contrast serif, clay or rust accent, one italic word in the headline.
2. **The terminal.** Near-black page, one acid green or orange accent, monospace labels, a glow.
3. **The broadsheet.** Hairline rules, dense columns, no corner radius, numbered sections.
4. **The SaaS kit.** Identical rounded cards with the same soft shadow, icon tiles, a gradient wash, three features and a call to action.
5. **The chrome.** Whatever the subject: a small label over every heading, tracked capitals, facts joined by dots, arrows on links, a pulsing dot.

`tokens.mjs` and `canvas.mjs` warn when a card is heading for the first two, before you've built anything. If a direction lands on one anyway, the reason has to come from the product, and goes in the card.

## The lint

`shoot.mjs` runs it on every capture. It reads the rendered page, so it works with any framework. It knows patterns, not taste: once it's clean, you still have to look.

### Fix: real defects

| Rule | What it catches | What to do |
| --- | --- | --- |
| `lowContrast` | Text contrast below WCAG AA | Use --ink-2, --ink-3 or --accent-text instead of opacity or an ad-hoc gray. |
| `tinyText` | Text smaller than 12px | Use --step-n2 or larger. |
| `tightLeading` | Multi-line text with line-height under 1.25 | Use --leading-body, or stop it wrapping. |
| `hScroll` | Page scrolls horizontally | Find the widest element; min-width: 0 on a grid or flex child is the usual cure. |
| `clipped` | Text clipped by its container | Let it wrap, add an ellipsis, or give it room. |
| `stuckHidden` | Text left invisible in the first screen | Make the final state the default and animate from it, so a script that never runs hides nothing. |
| `missingAlt` | Image without an alt attribute | Describe it, or alt="" if it is decoration. |
| `smallTarget` | Tap target under 32px on a narrow viewport | Grow the hit area with padding or a pseudo-element. |
| `wrappedLabel` | Button label breaks onto two lines | Shorten the label or give it room; white-space: nowrap. |
| `placeholderCopy` | Placeholder copy left on the page | Write the real words. Filler hides layout problems. |
| `emptyBand` | A third or more of the first screen is empty | Fine if the space is the point. Otherwise the layout ran out: enlarge the main thing or bring the next one up. |
| `overlap` | Text blocks overlap each other | Usually a bug. A deliberate layered composition is fine. |

### Tells: remove, or keep with a reason

| Rule | What it catches | What to do |
| --- | --- | --- |
| `creamSerif` | Cream page with a serif display face | The most common generated look right now. Take the ground color from the product, not from "warm and premium". |
| `creamGround` | Cream page | The default "warm" ground. Take the color from the product instead: its material, its place, its packaging. |
| `splitHero` | Text left, picture right, two buttons | The default first screen. Lead with the thing people came for, at a size that shows it matters. |
| `acidOnBlack` | Near-black page with one acid accent | The second most common. Say what the darkness is for, or change the ground. |
| `aiGradient` | Purple-blue gradient | It says nothing about the product. Use one anchor hue. |
| `gradientText` | Gradient-filled text | Decoration standing in for hierarchy. Use size, weight or a better face. |
| `glow` | Glow blob or aurora background | Remove it, or replace it with the thing the page is about. |
| `glass` | Backdrop blur on several surfaces | Blur is a tool for one floating layer, not a style. |
| `accentWord` | One word in a heading set in italic or another color | Set the whole heading one way. If a word needs stress, rewrite the line. |
| `eyebrow` | Small label sitting above a heading | Delete it. The heading already introduces the section. |
| `trackedCaps` | Small labels in letter-spaced capitals | Sentence case, no tracking, one step smaller than body. |
| `monoCostume` | Monospace used on labels that aren't code or figures | Use the body face. Keep mono for code and columns of numbers. |
| `middleDots` | Facts strung together with dots, dashes or slashes | Give each fact a place: a column, a line, a real sentence. Swapping the dot for a dash changes nothing. |
| `arrowText` | Arrow glued to the end of link text | Say where the link goes. The underline already says it is a link. |
| `numberedMarkers` | 01 / 02 / 03 markers | Only for things that happen in that order. |
| `pulseDot` | Small pulsing status dot | Keep it only if it reports something live. |
| `statRow` | Row of big numbers with small captions | Show one number in context. Never invent one. |
| `buzzwords` | Marketing filler in the copy | Say what the product does, in words a customer would use. |
| `emojiIcon` | Emoji used as icons | One icon set, or words. |
| `iconTiles` | Grid of icon-in-a-tinted-tile cards | The template's "three features". Show the feature instead. |
| `sideStripe` | Rounded card with a colored side stripe | Use spacing or a heading to set it apart. |
| `nestedCards` | Card inside a card | One container, then spacing. |
| `uniformCards` | Every block is the same shadowed card | Not everything is an object. Leave most content on the page itself. |
| `pills` | Pill shape on nearly every control | Keep the pill for one kind of control. |
| `crowdedHead` | Heading sits closer to the text above than to its own | More space above a heading than below it. |
| `defaultFont` | Only a default UI font on the page | Pick a face for a reason, at least for display. |
| `fontSoup` | More than three font families | Two, plus mono if there is code. |
| `centeredLong` | Centered paragraph longer than three lines | Left-align anything people read. |
| `longMeasure` | Lines longer than about 90 characters | Cap it with --measure. |
| `grayOnColor` | Gray text on a colored background | Tint it toward the background. |

To keep one, record why: `--keep "monoCostume=the page imitates a tape log"`, or in the card, `"keeps": { "numberedMarkers": "the roasts happen in this order" }`. It then shows as kept. More than two or three keeps on one page means the direction itself is a default.

The interaction checks are in [interaction](interaction.md).

## Tells the lint can't see

Check these by eye on the screenshots:

- The **left text / right image** split hero on every direction.
- **"Hero, three features, testimonial, CTA"** with nothing specific to the product.
- **Fake social proof**: invented logos, testimonials, "10,000+ teams", star ratings. Never ship invented proof.
- **Placeholder realism**: "John Doe", "Lorem ipsum", "$99", "Feature One", stock photos of people pointing at laptops.
- **Uniform everything**: every section the same height, the same card, the same radius, the same shadow.
- **Over-explaining**: a paragraph under every heading restating the heading.
- **Decorative numbers**: "01 / 02 / 03" labels on things that aren't steps.
- **Generic dark mode**: near-black + one neon accent + glow, regardless of product.
- **Icon soup**: an icon beside every label.
- **Spinner instead of a result**: loading states that don't show what's coming.

False positives happen (real step numbers, a genuinely needed label). Note them in one line and move on. Errors in the console unrelated to the UI (401/404 from an unwired API) get one line in the notes; don't change business code to silence them.
