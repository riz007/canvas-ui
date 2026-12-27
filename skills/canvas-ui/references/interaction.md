# Interaction

A page can look designed and still be hollow: buttons that do nothing, menus the keyboard can't close, a form that says "Sent" when nothing was sent. Generated pages do this constantly, because a screenshot can't show it. `probe.mjs` can, because it uses the page.

```
node <skill>/scripts/probe.mjs <page> --size desktop
node <skill>/scripts/probe.mjs <page> --size mobile
```

It presses Tab through the whole page, clicks every button, opens and closes every popup, and loads the page again with reduced motion on. Fix every `✖`. Then look at the tab-order picture: the line should follow the order you'd read in.

## Decide what each control does first

Before styling a control, write its line in the card's `interactions` field:

> **Save**: writes the draft, label becomes "Saved" for 2 s. Offline: stays on "Save", the message under the field says why and offers Try again.

If you can't write the line, the control shouldn't be on the page. Every control has a result the person can see, near where they acted.

## Don't build behavior by hand

Focus, dismissal, typeahead, roving arrow keys and screen reader roles take years to get right. In order of preference:

1. **What the project already uses.** Check `package.json` first and stay with it.
2. **The browser.** It now covers most of this with no script:

   | Need | Use | You get |
   | --- | --- | --- |
   | Dialog | `<dialog>` + `showModal()` | Focus moves in, stays in, and comes back; Escape; inert page behind |
   | Menu, popover | `popover` + `popovertarget` | Top layer, Escape, click outside, focus return |
   | Show and hide | `<details>` (same `name` for one open at a time) | Keyboard and state |
   | Pick from a list | `<select>`, radio group | Arrow keys, typing to jump, phone pickers |
   | On or off | `<input type="checkbox">`, `role="switch"` if it applies at once | Space, form value |
   | Validation | `required`, `type`, `pattern` with `:user-invalid` | Errors after the person has tried, not before |

3. **A headless behavior library** for what the browser can't do well: combobox, multi-select, tree, drag to reorder, date range, command menu. Use the one that fits the framework (UI SDK, Base UI, Radix, React Aria, Ark, Headless UI, Bits UI) and style it with your tokens.
4. **By hand**, only for a control that exists nowhere else. Follow the matching pattern in the WAI-ARIA Authoring Practices and probe it.

## States

Design them with the control, not after.

| State | What to do |
| --- | --- |
| Hover | One change: a color step or an underline. Never the only way to discover something. |
| Focus | `:focus-visible { outline: 2px solid var(--focus); outline-offset: 2px }`. It appears at once, never fades in. |
| Pressed | Immediate, about 80 ms: `scale: 0.97` or a 1px drop. |
| Busy | Keep the label's width. Say what is happening ("Saving"). Block a second submit, not the whole page. |
| Done | Show the result itself: the row appears, the count changes. A toast is for things that happened out of sight. |
| Failed | Keep what they typed. Say what broke and what to do, next to where it broke. |
| Empty | What goes here, and the one action that puts something here. |
| Disabled | Rare. Prefer letting people press and telling them what's missing. |

Use the same verb all the way through: the button says "Publish", the busy label says "Publishing", the result says "Published".

Things people can undo happen at once, with Undo for a few seconds. Ask for confirmation only when there is no way back, and name what will be lost.

## Honest results

Never show a success that didn't happen. If there's no backend yet, leave the control out, or wire it to something real (local storage, a `mailto:` link, a downloaded file) and say so in the delivery notes. "You're on the list!" over a form that posts nowhere is a lie to the person who trusted it.

Sample data is not a lie as long as you say so to the user in your notes. Tools, dashboards, lists and reports need enough of it to be used and judged.

## Keyboard and touch

- Everything a mouse can do, a keyboard can. Enter and Space press, Escape closes, arrows move within one group, Tab moves between groups.
- Closing anything returns focus to what opened it.
- Controls shown on hover also appear on `:focus-within`, and are always visible under `@media (hover: none)`.
- Touch targets 44px. Inputs 16px or more on phones, or iOS zooms the page.
- Give every field a visible label. A placeholder is an example, not a label.
- Sticky bars hide focused items: set `scroll-padding-top` to the bar's height.

## Motion that answers

Spend motion on what the person just did: the panel grows from its button, the removed row closes the gap, the playing dot lights in the row they pressed. Leave out fade-ups on every section, lifts on every card and anything that loops. Durations and springs are in [motion](motion.md).

## Reading the probe

| Finding | It means |
| --- | --- |
| `deadControl` | It clicked, waited, and nothing changed: no text, no request, no navigation, no focus move. |
| `noFocus` | Neither the styles nor the pixels around the control changed when Tab reached it. |
| `focusHidden` | Focus went somewhere off screen, covered or invisible. |
| `unreachable` | You can click it but Tab never gets there. |
| `fakeButton` | A plain element has a click handler. |
| `noEscape`, `focusLost`, `dialogFocus` | A popup that doesn't behave like one. |
| `ignoresReducedMotion` | Something still moves for people who asked for less. |

It can't judge whether the result was the *right* one, and it can't see inside a closed shadow root or a cross-origin frame. Walk the main flow yourself as well. While clicking it blocks every request that would write data, so a save will look failed; that is expected. Remote sites are only tabbed through unless you pass `--click`, and only do that on a site you're allowed to test.
