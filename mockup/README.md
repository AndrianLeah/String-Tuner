# String Tuner — the design files

## The next look: the lamp panel

`string-tuner.figcraft` holds the look that will replace Liquid Glass: a panel of small lamps shows the note and the pitch, like a stage pedal. The reasons, the behaviour and the texts are in the [design document](../docs/superpowers/specs/2026-12-25-lamp-panel-first-version-design.md).

- **Pages:** Foundations, Components, Screens · Dark, Screens · Light, States.
- **Themes:** the light screens are the dark ones with the Theme variables switched.
- **`build/`** draws the file from scripts, with FigCraft and the Onest font installed: `python run.py` there writes `build.figcraft`. `panel.py` says which lamp is lit, and how bright. Change the scripts, not the file, or the next run loses the change.
- **Icons:** `build/icons.py`, drawn with the same lamps as the panel.
- **App icon:** `app-icon.vectorcraft`, three artboards: app, Android, browser tab. `python appicon.py` draws it again and `python appicon_files.py` makes every icon and splash screen of the app from it, with VectorCraft installed.
- **Animations:** `python motion.py` writes `build/motion.html`, a page that plays the interface with simulated strings. Its source is `motion.src.html`.

The app still uses the look below until the new one is built.

---

# "Liquid Glass" mockup (v2), the look in the app today

A *liquid glass* redesign of the interface: a **playful** tone, glass used **with restraint**, rules taken from Apple's Human Interface Guidelines. The app implements it as a design system in [`src/ui`](../src/ui/README.md).

| File | Contents | In Git |
| --- | --- | --- |
| `string-tuner-liquid-glass.figcraft` | FigCraft document with 4 pages: **Cover**, **Foundations** (dark and light), **Dark** (12 frames), **Light** (12 frames) | Yes, with Git LFS |
| `tokens/` | The document's variables (Theme, Spacing, Radius, Size) exported from FigCraft: `variables.json` can be imported again, `variables.css` is the CSS version | Yes |
| `background/` | The "Strings in resonance" background: VectorCraft source (`string-tuner-background.vectorcraft`) and 2000×2000 dark/light PNGs | Yes, with Git LFS |
| `png/foundations-*.png` | The foundations boards: colours, layers, spacing, radii, typography, control states | Yes, with Git LFS |
| `png/` (the rest) | One PNG per screen (phones at 2×, tablet and desktop at 1×) | No: export them again from the FigCraft file |

To open it: FigCraft → *Open* → `mockup/string-tuner-liquid-glass.figcraft`. After a clone, run `git lfs install` and `git lfs pull` to get the real files instead of the pointers.

**From design to code.** If a colour, a spacing or a radius changes in the FigCraft file, export the variables to `tokens/` again and copy the value into `src/ui/styles/tokens.css`. The app's background is `src/assets/background/resonance-*.avif` (with a `.jpg` fallback), made from the PNGs in `background/` at 1600 px.

---

## What changed from v1, and why

The rules come from the HIG → *Materials*, *Color*, *Buttons*, *Layout*, *Accessibility* and from *Adopting Liquid Glass*.

| v1 problem | Apple rule | v2 solution |
| --- | --- | --- |
| Glass everywhere: ring, meter, card, chips, needle | "Don't use Liquid Glass in the content layer", "use it sparingly" | Glass on **4 controls** only: the tuning pill, settings, the chip track, Start/Stop. The ring, the meter and the card use a **standard material** (blur + veil, no refraction or specular highlight). |
| Glass on glass (chips inside a card, a lens needle inside the meter, tabs inside sheets) | "Avoid layering Liquid Glass elements on top of each other" | The chips sit in **a single glass track**. Inside sheets, tracks and rows are solid. The needle is a solid capsule. |
| Purple with 5 meanings (locked chip, "Tune up", active tab, Start, chosen preset) | "Avoid using the same color to mean different things" | **One colour = one meaning** (see below). Active tabs and options become neutral segments (white/grey), like the segmented controls of iOS. |
| A solid red Stop | Red is the *destructive* role; one prominent button per view | Stop is a **neutral glass button**. Start is the only prominent one (purple tinted glass). Red is kept for errors. |
| A "muddy" light theme: a saturated aurora under 55% glass | Glass takes its colour from the content; monochrome controls on colourful backgrounds | A pastel light background, cleaner white glass, black/grey labels. Colour only appears for states. |
| The "in tune" state shown by green alone | "Convey information with more than color alone" | Tuned chips get a **✓**. Off pitch always has the **arrow** and the text. |
| No button states | "Always include a press state", at least 44×44 pt | A complete matrix: default, hover, pressed, focus, disabled, selected/loading (Foundations page). |

## A playful tone, with restraint

- **The "Strings in resonance" background**, drawn in VectorCraft.
  - Six soft ribbons vibrate like plucked strings: standing waves pinned at the edges, of different thicknesses like the strings of a guitar.
  - Colours: purple, cyan, coral, lavender, green, blue, over a blurred field of colour.
  - Some strings are blurred to add depth.
  - It fits the theme and gives the glass something rich to refract.
  - A **radial veil** (`bg/calm`) calms the centre, where the ring and the text sit, so legibility at rest is guaranteed (HIG). The edges stay lively.
- **A rounded font**: Nunito, the note in ExtraBold, capsules and generous radii.
- Details: the glowing "head" of the arc (like the dot of the icon), the ✓ on the chips, the final state with a closed green ring.

## Colour: one meaning per colour

All colours are variables of the **Theme** collection (Dark / Light modes). The *Light* frames are the *Dark* ones with the mode switched.

| Role | Token | Dark / Light | Use |
| --- | --- | --- | --- |
| Purple accent | `accent`, `accent/fill`, `accent/tint` | `#C4B1FF`·`#7C5CFA` / `#6A4FE0` | Selection and the primary action: Start, the locked string, the chosen preset, keyboard focus |
| Green | `green`, `green/tint`, `green/glow` | `#30D158` / `#0B7F38` | In tune: the arc, the needle in the band, tuned chips, "Hold steady…", "All strings in tune!" |
| Orange | `warn`, `warn/tint` | `#FF9230` / `#B84D00` | Off pitch: "Tune up" / "Tune down" (with the arrow), the note and the needle |
| Red | `error` | `#FF6165` / `#D70015` | Errors only, for example a denied microphone permission |
| Neutrals | `text/primary`, `text/secondary`, `text/tertiary` | white or black at decreasing opacities | Everything else. The glass controls are monochrome |
| Materials | `glass/fill`, `glass/sheet`, `material/thin`, `fill/secondary`, `fill/tertiary`, `separator` | — | Control glass, sheet glass, the content material, tracks, rows |

- Green and orange start from Apple's system colours (2025). In the light theme they are darkened for small text.
- Light secondary and tertiary text is at 85% and 70%, instead of the system's 60%.
- The target is the HIG/WCAG AA minimum: **4.5:1** up to 17 pt, **3:1** for large or bold text and for graphics. The values are estimated, not measured: check them with Accessibility Inspector on a device.

## Layers

1. **Background**: the illustration plus the veil.
2. **Content** (standard material): the lens of the ring, the meter, the card on tablet and desktop.
3. **Controls** (Liquid Glass): the tuning pill, settings, the chip track, Start/Stop. A soft shadow, a 1 px specular rim (`Glass/Edge`), the Glass effect (`Glass/Control`).
4. **Sheets** (Liquid Glass *regular*, more opaque because they are full of text): the selector and settings. Inside, only solid tracks and rows.

## Spacing system (4 pt grid)

The **Spacing** variable collection, bound to the gaps and padding of the frames.

| Token | pt | Use |
| --- | --- | --- |
| `space/1` | 4 | Inset of a selection inside a track (chips, segments) |
| `space/2` | 8 | Icon–label, tight groups, list rows |
| `space/3` | 12 | Between bezelled controls (HIG: ~12 pt), ring → info → hint |
| `space/4` | 16 | Padding of controls, sheets and rows; meter → button |
| `space/5` | 20 | iPhone side margin |
| `space/6` | 24 | Between groups and borderless elements (HIG: ~24 pt) |
| `space/8` | 32 | Between sections; tablet card padding; iPad margin |
| `space/10` | 40 | Desktop card padding |
| `space/12` | 48 | Between columns (ring \| controls) |
| `space/16` | 64 | Breathing room on desktop pages |

Safe areas (notch, Dynamic Island, home indicator) **add to** the margins.

**Radii** (*Radius* collection, concentric rule: inner radius = outer radius − inset):

| Token | pt | Use |
| --- | --- | --- |
| `radius/lg` | 20 | Chips inside the track |
| `radius/xl` | 24 | The chip track (24 − 4 = 20), list rows (sheet 40 − padding 16) |
| `radius/2xl` | 32 | Meter |
| `radius/sheet` | 40 | Sheets and cards (the phone's corner ~48 − an 8 margin) |
| `radius/capsule` | 999 | Pills, buttons, hints |

**Sizes** (*Size* collection): `size/hit-min` 44, `size/control-lg` 52 (pill, settings), `size/control-xl` 60 (Start/Stop). Icons 16 / 20 / 24.

## Typography

Font: **Nunito** (Google Fonts, SIL OFL licence), rounded and playful. It can ship with the app and renders the same on iOS, Android and the web. It is a variable font (weights 200–900); the mockups use Medium, SemiBold, Bold and ExtraBold.

A scale modelled on Dynamic Type:

- Display 112 / ~150 / ~175 ExtraBold: the note.
- Title 28 Bold, Headline 17 SemiBold, Callout 16, Subhead 15, Footnote 13, Caption 12 / 11 (the iOS minimum).
- Tabular digits for Hz and cents. Nunito's digits are tabular by default: it has no `tnum` feature, but all its digits have the same width.
- With large text, bars and chips wrap instead of being cut off.

## Control states

The complete matrix is on the **Foundations** page, in the rows Primary (Start), Secondary (Stop), Icon (settings), String chip, Segment, Stepper (reference pitch) and List row.

The **stepper** is the first component of the file: the `stepper` set, with the variants `State=Default`, `Hover`, `Pressed`, `Focus` and `Disabled`, sits in the Stepper row of the dark board. The light board and the Settings sheets use instances of it. It is − and + around the value, in the grey track of the segmented control (`fill/secondary`, `space/1`, 44 buttons with `radius/capsule`). The `icon/minus` and `icon/plus` icons are drawn on the 24 grid like `icon/x` (stroke 2) and scaled down to 20 in the stepper, as the app draws them.

| State | Rendering |
| --- | --- |
| Default | As in the frames |
| Hover (pointer on iPad, Mac, web) | The `state/hover` veil |
| Pressed | The `state/pressed` veil and a slight enlargement: the glass "swells and lights up" on touch |
| Focus (keyboard) | A 3 pt purple ring |
| Disabled | Loses its colour and drops to 40%. It is the state of the chips while the tuner is not listening, as in today's app. In the stepper only the button at the limit (436 or 445 Hz) drops |
| Selected | A purple locked chip, a green tuned chip with ✓, a white/grey segment, a row with a purple veil and ✓ |
| Loading | Start shows an activity indicator ("Starting…") while the microphone permission is requested, as the HIG suggests |

## Layout by size

| Size | Layout |
| --- | --- |
| **Phone, portrait** 390×844 | One column, 20 margins: bar → chip track → 260 ring with info and hint → meter → Start/Stop at the bottom, near the thumb. The selector and Settings are floating glass sheets (8 margin, 40 radius). |
| **Phone, landscape** 844×390 | Two columns (56 side margins for the notch and the Dynamic Island): on the left the bar, chips, meter and button; on the right the 220 ring with info and hint. The selector becomes a wide sheet with a list in 2 columns. |
| **Tablet, portrait** 820×1180 | A centred material card (560, padding 32). A 325 ring. |
| **Tablet, landscape** 1180×820 | A wide card with two areas: a ≈350 ring on the left; chips, meter and button on the right (gap 48). |
| **Desktop** 1440×900 | Like the landscape tablet, but wider (card 1120, padding 40, ring ≈400). The selector becomes a centred dialog with a list in 2 columns. |

## Frames (Dark and Light pages)

Every dark frame has a light twin (`-light-` instead of `-dark-`), named like its PNG in `png/`.

| Frame | What it shows |
| --- | --- |
| `main-dark-phone-portrait-idle` | Idle: disabled chips, a grey note, the needle neutral in the centre, a prominent **Start** |
| `main-dark-phone-portrait-too-low` | Too low: A2 locked, an orange note, "Tune up" with the arrow, the needle at −30¢, 108.1 Hz |
| `main-dark-phone-portrait-in-tune` | In tune: D3 locked, the arc at 65%, "Hold steady…", the needle at +2¢ in the green band |
| `main-dark-phone-portrait-all-tuned` | All in tune: green chips with ✓, a closed ring with a tick, "All strings in tune!" (no meter or button, as today) |
| `selector-dark-phone-portrait` | The tunings sheet: segments, search, presets |
| `settings-dark-phone-portrait` | The Settings sheet: theme, language, reference pitch (the "A4 = 440 Hz" stepper) |
| `main-dark-phone-landscape` / `selector-dark-phone-landscape` | Landscape: the ring beside the meter; a list in 2 columns |
| `main-dark-tablet-portrait` / `main-dark-tablet-landscape` | A card on the material, with one or two areas |
| `main-dark-desktop` / `selector-dark-desktop` | A card with two areas; the selector in a dialog |
| `cover` | The icon, the concept and a preview of both themes |
| `foundations-dark` / `foundations-light` | Colours, layers, spacing, radii, sizes, typography, control states |

## Notes

- **Font.** The first v2 used SF Pro Rounded, but its licence covers Apple platforms only. All text is now in **Nunito** (OFL), with the equivalent weights (Heavy → ExtraBold). In Capacitor it ships as a file of the project (for example with `@fontsource/nunito`): no CDN is needed. Opening the `.figcraft` file on another machine needs Nunito installed there.
- **"Tune down"** uses the same orange pill as "Tune up", with the arrow pointing down. It has no frame of its own.
- **Not drawn yet:** the variants for *Increase Contrast* and *Reduce Transparency*, which Apple asks for when an app uses custom colours. The tokens are ready for another mode.
- **String numbering.** The mockups use 1 = E4 … 6 = E2, as the app does.
- The VectorCraft file of the background weighs about 24 MB because of its blur caches.
