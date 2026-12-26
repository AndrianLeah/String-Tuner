# Design system

The interface is built from the pieces in this folder. They come from the FigCraft file in
[`mockup/`](../../mockup/README.md): its variables are the tokens, its components the pieces. A test
(`tokens.test.ts`) keeps the two the same, and checks that everything can be read.

The screens in `src/components` put these pieces together. They size them through tokens and do not
restyle them. A new screen should need no new colours or sizes; if it does, add them here first.

## Layers

| File                | What it holds                                                                              |
| ------------------- | ------------------------------------------------------------------------------------------ |
| `styles/tokens.css` | Every colour (dark and light), space, corner, size, type style and time                    |
| `styles/base.css`   | Page defaults: reset, font, the focus ring, reduced motion                                 |
| `styles/motion.css` | A stroke that draws itself, and the change of theme                                        |
| `styles/sheet.css`  | What sheets and dialogs share: the shade, the panel, `<Transition name="ui-sheet">`        |
| `index.css`         | Imports the styles above; `main.ts` loads it once                                          |
| `lampKey.ts`        | The pictures on the lamp keys: their lamps, how they move, the ring that leaves the finger |
| `modal.ts`          | `useModal()`: focus in, kept, and given back; Escape                                       |
| `motion.ts`         | `revealChange()`: a whole-page change that opens as a circle from the last tap             |
| `index.ts`          | Exports every component                                                                    |

The font is Onest. It lacks ♯ and ♭: `scripts/fonts/signs.py` draws them.

## Two kinds of picture

- **A picture you press is a lamp key** (`UiLampKey`): a small piece of the panel, with the picture
  lit on it. The pictures are in [`src/panel/lampIcons.ts`](../panel/lampIcons.ts), one `#` a lamp.
- **A mark that belongs to a word is a smooth line** (`UiMark`), as heavy as the letters beside it:
  the arrow of "Tune up", the check of a chosen row.

## Colour

Everything is ink on a neutral surface, and what is chosen is turned: light on dark becomes dark on
light. Only two colours have a meaning: **orange** (`--state-off`, `--lamp-off`), out of tune, and
**green** (`--state-ok`, `--lamp-ok`), in tune. Orange also fills the button that deletes.

## Components

| Component            | Props                                                                                     | Notes                                                                                                                                                       |
| -------------------- | ----------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `UiLampKey`          | `icon`, `label`, `size` (48 / 56 / 64), `round`, `active`, `invert`                       | `active` says on or off to a screen reader too; with `invert` it turns while on                                                                             |
| `LampFace`           | `icon`, `width`, `height`, `round`, `active`, `look`, `enters`                            | The picture alone, on a canvas                                                                                                                              |
| `UiMark`             | `name`                                                                                    | 24 px. Always beside a word that says the same                                                                                                              |
| `UiButton`           | `variant` (`main` / `plain` / `danger`), `size` (48 / 56 / 64), `block`, `loading`        | Slots: `mark`, default                                                                                                                                      |
| `UiSegmentedControl` | `options`, `label`, `v-model`                                                             | A radio group: arrow keys move the choice. Slot `picture`, over each label                                                                                  |
| `UiStepper`          | `label`, `min`, `max`, `step`, `valueText`, `decrementLabel`, `incrementLabel`, `v-model` | A spin button: arrow keys, Home and End. A key held down goes on, then faster                                                                               |
| `UiToggle`           | `label`, `v-model`                                                                        | The whole row is the switch                                                                                                                                 |
| `UiTextField`        | `label`, `placeholder`, `maxlength`, `v-model`                                            |                                                                                                                                                             |
| `UiSearchField`      | `label`, `clearLabel`, `placeholder`, `v-model`                                           | Clear mark while there is text                                                                                                                              |
| `UiListRow`          | `title`, `selected`                                                                       | Slots: default (second line), `meta`, `action` (outside the row's own button)                                                                               |
| `UiSection`          | `label`                                                                                   | A labelled group inside a sheet                                                                                                                             |
| `UiSheet`            | `title`, `closeLabel`, `size` (`md` / `lg`)                                               | Slots: default (scrolls), `actions`, `toolbar`, `footer`. From the bottom of a phone, in the middle of a larger screen. Closes with Escape or a tap outside |
| `UiDialog`           | `title`, `body`, `main`, `quiet`                                                          | A question before going on. Escape or a tap outside changes nothing                                                                                         |

## Motion

Everything answers from where it was touched, and arrives with `--ease-out` or `--ease-spring`. The
ring on a key starts at the finger; the thumb of a segmented control stretches as it slides; a
stepper's value comes in from the side of its key and nudges at its limit; a check is drawn. The
lamps have their own times: they light in `--duration-lamp-on` and fade in `--duration-lamp-off`.

**Reduced motion** turns all of it off: every movement goes straight to its end.

## Accessibility

- Every control is at least 48 px high.
- Words reach 4.5:1 on what they stand on, lamps and focus rings 3:1; the tests check it.
- Nothing is said by colour alone: there is always a word, an arrow or a sign with it.
- Lamps are pictures. What they show is also written, and read aloud when it changes.
