# v10 — Transportation: the front of the truck (December 26, 2026)

Copied from `v9`, which is unchanged. Only the Transportation scene in section 03 differs. `index.html` is byte-identical, so no copy changed. Static files only.

## What changed

- **A stray road barrier is gone.** A concrete barrier ran the length of the bridge down the middle of the truck's own lane (`z = 0`), through the truck and out of its front bumper. It hid half the bumper and the bottom of the grille, in v7, v8 and v9 alike. The real median, between the two roadways, is a separate object and is unchanged.
- **Front fenders.** The arch now sweeps down in one curve to a low, squared nose behind the bumper, with every corner edge drawn. In v9 the front corners had no side edges, which left a loose red spike under each headlamp.
- **Headlamps and grille.** The headlamp housings match their outlines and stand on short pedestals above the fender; a bracket that ran into the fender is gone. The grille shell reaches down behind the bumper, so there is no gap under it.
- **Headlamp glow.** The glow is a flat sprite. It now sits in front of the bodywork instead of cutting through it, which had left hard-edged dark patches on the fender, housing and bumper.

## Files

- `js/sets/bridge.js` — all of it.

## Checks

Chromium: 1440 x 900 and 375 x 812; four moments in the shot, plus close-ups from the front, side and above; no console errors, no horizontal overflow. Not tested in Safari or Firefox, or on a physical phone.

The notes below are v9's.

---

# v9 — Transportation: the fenders and the moon (December 26, 2026)

Copied from `v8`, which is unchanged. Only the Transportation scene in section 03 differs. `index.html` is byte-identical, so no copy changed. Static files only.

## What changed

- **Front fenders.** The old outline crossed over itself behind the wheel, and the block under each headlamp was a separate part pushed through the fender. Nose, arch and tail are now one shape that meets the hood in a clean seam, with a dark wheelhouse behind the tire so the hood's lower edge no longer shows through the arch.
- **The moon.** The outlined disc with drawn craters and an outer ring is gone. It now matches the hero's moon: a soft disc with faint seas and a low halo, showing tonight's phase, about a fifth smaller than before. `?moon=0.xx` forces a phase in both places (0 new, 0.5 full).

## Files

- `js/sets/bridge.js` — the fenders and the moon's phase. `js/sets/render.js` — how the moon is drawn.

## Checks

Chromium: 1440 x 900 and 375 x 812; four moments in the shot, front and rear views of the fender, five moon phases; no console errors, no horizontal overflow. Not tested in Safari or Firefox, or on a physical phone.

The notes below are v8's.

---

# v8 — Section 03 stays wireframe, and the people are rebuilt (December 22, 2026)

Copied from `v7`, which is unchanged. Only section 03 differs. `index.html` is byte-identical, so no copy changed. Static files only: no libraries, images, build step, server code or outside requests.

## What changed

- **No more wireframe-to-realism transition.** Each scene is a line drawing from its first frame to its last. Changing scenes is a plain fade of about 0.7 seconds.
- **The lit look is gone.** Shadows, light shafts, depth of field and solid materials are removed. Surfaces only hide the lines behind them. Light shows as brighter, warmer lines near its source, for example around the molten steel and the welding arc.
- **Colour.** Ice blue to deep blue for most things, crimson for the accents, amber only for lights and hot metal. The boxcar's paint line now turns blue lines crimson.
- **New people.** Real proportions, faces, hands and work clothes (hard hats, hi-vis vests, harnesses, foundry coats, welding hood, aprons), drawn with contour lines that wrap each limb the way a 3D wireframe does. Shoulders, elbows and knees bend smoothly, and hands close on what they hold.
- **Poses.** Every worker was re-posed. The two ironworkers now wait on one knee and reach once the beam arrives.

## Files

- `js/sets/people.js` (new) — the people. `js/sets/render.js` (rewritten) — the wireframe renderer. `js/sets/engine.js` — modelling kit, with the old figures removed. `js/sets/props.js` — outfits and shared props.
- `js/industries.js` — the fade, and loading `people.js`. `js/film.js` — one comment.
- In the scene files, `st.look` and `st.env` have new fields; `st.cam` and `st.frame` work as before.

## Checks

Chromium: 1440 x 900, 768 x 1024 and 375 x 812; reduced motion; WebGL2 missing (falls back to the v6 drawings); no HDR support; lost graphics context; rapid switching. WebKit (Safari's engine), opened from disk at 1440 x 900 and 390 x 844. 60 fps in Chromium on this Mac, no console errors, no horizontal overflow. Not tested on a physical phone, an older or low-power computer, or Firefox.

The notes below are v7's. Where they describe lit scenes, the arrival or the figures, see above.

---

# v7 — Section 03, Industries: six lit film sets (December 22, 2026)

Copied from `CIU website` (v6), which is unchanged. Only section 03 differs. `index.html` is byte-identical, so no copy changed, and none of the new scenes contains lettering.

The six isometric drawings are replaced by six 3D sets, modelled in metres and rendered live with WebGL2: real shadows, floor reflections, light shafts, depth of field, bloom. Static files only: plain JavaScript that runs in the browser, with no libraries, image files, build step, server code or outside requests.

## The scenes

1. **Warehousing & Distribution** — a high-bay aisle. The lamps are on motion sensors and come up over a crimson forklift as it brings a load out; a picker scans an order in the foreground.
2. **Manufacturing Plants** — a foundry pour. The molten steel is the main light. One worker on the skimmer, one on the tilt wheel, one on the crane pendant. (v6 showed a carton press line.)
3. **Building & Construction Trades** — high steel at blue hour. Three ironworkers land a crimson beam, with the lit city, the river and the Arch behind.
4. **Rail-Car Restoration** — one boxcar, rust to primer to fresh crimson. The paint line advances behind the painter's gun while a welder mends the sill.
5. **Grocery Store Employees** — a produce clerk builds the apple display; the checkout scans behind him.
6. **Transportation** — a tracking shot of a semi crossing the Clark Bridge after rain, the same bridge as the hero.

**Arrival.** Each plate appears as a blueprint, then a crimson front lights it outward from the work. It leaves the same way. The camera drifts and answers the pointer slightly.

These are illustrations, not engineering models. The places are invented apart from the Clark Bridge and the Arch, which are simplified.

## Other changes in the section

- The stage is about 12% wider at 1440 px and is now 3:2 (6:5 on phones).
- Plates advance every 10 seconds instead of 7, so each scene has time to play.

## Files

- `js/industries.js` — menu, clock, camera, quality steps. Loads the rest only when the section is near.
- `js/sets/engine.js` — modelling kit and the worker figures. `js/sets/render.js` — materials, lighting, camera. `js/sets/props.js` — shared props and outfits.
- `js/sets/warehouse.js`, `foundry.js`, `steel.js`, `railcar.js`, `market.js`, `bridge.js` — one file per scene. `st.cam` frames the shot, `st.frame` moves it, `st.look` grades it.
- `js/industries-flat.js` — the v6 drawings, used only where WebGL2 can't run.
- Small edits in `js/film.js`, `css/film.css`, `css/cinema.css`.

The new scene code is about 69 KB compressed in total and is not part of the first page load. Open `index.html?debug` for `window.SETS_DEBUG`.

## Behaviour

- Reduced motion: one lit still per plate, changed by click or keys.
- Slower machines: resolution and effects step down by themselves (four levels), then the frame rate halves.
- Rendering stops when the section is off screen or the tab is hidden, and recovers if the browser drops the graphics context.

## Checks

Chromium and WebKit (Safari's engine), served and opened from disk; 1440 x 900, 820 x 1180, 390 x 844; reduced motion; WebGL2 missing; WebGL2 failing part-way; lost graphics context; rapid switching. 60 fps at 1440 x 900 on an M5 Max, no console errors, no horizontal overflow. Not tested on a physical phone, an older or low-power computer, or Firefox.

The notes below are v6's. Where they describe the Industries plates, see above.

---

# v6 — Clark Bridge and the Mississippi in the living hero (December 22, 2026)

Built from `Opus 5.5 v4`, which is unchanged. The only file that differs from v4 is `js/hero-scene.js` (plus this README). Copy, layout, styles and every other section are the same.

## What changed

- **The mountains are gone.** In their place: the Mississippi behind the yard, the low wooded Missouri shore, and the Clark Bridge (US 67, Alton), drawn in the same Canvas 2D wireframe as the yard. No images or libraries were added.
- **Clark Bridge.** Modelled in metres: 756 ft main span, 108 ft deck on thin edge girders, two slim single pylons in the median with flared saddle heads, 44 stays (eleven a side per pylon, in two leaning planes), haunched pylon piers, twin-column approach piers, and an Illinois approach that curves over the end of the yard. At night the pylons are washed in gold, the stays fade from pale yellow to the yard's cool steel, red beacons pulse on the caps, lamps run along the deck and US 67 traffic crosses.
- **The river.** Current lines slide downstream, a broken moon path follows the real moon phase, and the pylons and deck lamps reflect in the water. A tow works down the channel and under the main span, then another follows (see below).
- **The tow (rebuilt later on December 22).** Nine jumbo hopper barges lashed three wide and three long, and a line-haul towboat pushing them, modelled in metres as shaded, hidden-line meshes. Barges are 195 x 35 x 12 ft loaded to 9 ft, so they ride with 3 ft of side showing: raked bows on the lead barges, square ends behind, bracketed coamings, and eight arched, ribbed covers that telescope over one another (one barge is crimson). Timberheads, ratchet wires, face wires, jackstaffs and two deckhands with a flashlight are there too. The towboat has push knees, three stepped decks with rails and lit cabins, a glazed pilothouse, twin banded stacks, turning radars and a skiff. Running lights follow Inland Rule 24 for the Western Rivers: two amber towing lights from astern, a sidelight from ahead. The tow leaves a dark reflection, lamplight, a bow wave and a wheel wash. Rib and rail detail comes and goes with size on screen, so it stays clean on phones. Code: `buildBarge()`, `buildTowboat()`, `drawTow()`, `drawTowWater()`; `BR_VIEW.*.channel` and `.tow` set its line across the river and its scale. The earlier scene is in `versions/2026-12-22-before-tow-rebuild/`.
- **Framing.** The bridge fills the open left side of the hero, opposite the headline. As the page scrolls, the crimson gantry frames it. The moon now hangs over the main span. Phones and portrait tablets use a smaller bridge turned slightly so both pylons fit under the buttons, and the scene sits 3.5% lower there.
- **Cold open.** Deck lamps run out along the bridge after the yard lights, then the pylons warm to gold.

## Where the shape comes from

Published figures: [Structurae](https://structurae.net/en/structures/clark-bridge), [Modern Steel Construction, October 1996](https://www.aisc.org/globalassets/modern-steel/archives/1996/10/1996v10_clark.pdf), [NOVA, "Super Bridge"](https://dipsy.pbs.org/wgbh/nova/transcripts/2416bridge.html), [Rivers and Routes](https://riversandroutes.com/directory/clark-bridge). Barge figures: [Jeffboat specification, Maritime Reporter, October 1977](https://magazines.marinelink.com/Magazines/MaritimeReporter/19771015/page/9). Lights: [33 CFR 83.24](https://www.law.cornell.edu/cfr/text/33/83.24). Shape, colour and lighting were studied from the photographs in [Wikimedia Commons](https://commons.wikimedia.org/wiki/Category:Clark_Bridge_(U.S._Route_67)); none are used on the site.

- Pylon height: Structurae lists 86.3 m above the deck. Side-on photographs agree with the other sources' roughly 250 ft (76 m) above the river, so that is what is drawn.
- Side spans (about 300 ft) are scaled from photographs. The river is drawn somewhat narrower than life. This is an illustration, not an engineering model, and the yard itself is still invented.

## Tuning

In `js/hero-scene.js`: `BR_VIEW` places, scales and turns the bridge (`wide` and `compact`), `RIVER` sets the banks, `MOON` the moon. Open `index.html?debug` for `window.TUNE` (`TUNE.bridge`, `TUNE.river`, `TUNE.tow`), and `?moon=0.5` to force a full moon.

## Checks

1440 x 900, 1920 x 1080, 2560 x 1080, 1280 x 640, 1200 x 800, 1024 x 1366, 820 x 1180, 844 x 390, 390 x 844 and 360 x 740; scroll start, middle and end on desktop and phone; cold open; reduced motion (still frame); ten simulated minutes. No console errors, no horizontal overflow. The first v6 cost roughly 10-25% more per frame than v4 in one test; the rebuilt tow adds about 12% to that (software rendering, no GPU, noisy timings). It still renders in its worker.

The notes below are v4's. Where they mention mountains or "the range behind", see above.

---

# Opus 5.5 v4 — CIU website

## Website of the Year polish pass (December 19, 2026)

Visual, interaction, and layout-craft pass preserving 100% of existing copy verbatim (`index.html` is untouched). Pre-pass files are snapshotted in `versions/2026-12-19-before-soty-pass/`.

- **Right-rail architectural gutter & top navigation (`css/styles.css`, `js/main.js`).** Added a dedicated desktop right gutter (`--pad-r`) and tightened the right-edge chapter rail so markers `01–05` never collide with About, Why CIU, Industries, How We Work, or Contact content. Restored the crimson `01–05` nav prefixes down to `1280px`, locked the brand wordmark to two balanced lines, synchronized active-chapter underlines across `.nav__links`, added scroll-margin offsets for anchor links, and refined scrolled glassmorphism.
- **Reticle cursor & tactile controls (`js/film.js`, `css/film.css`, `css/styles.css`).** Fixed stuck `VIEW` / `CALL` cursor labels by re-hit-testing under the pointer on scroll and fading the idle reticle cleanly; upgraded `.cursor__label` and `.cursor__xy` into high-contrast telemetry pills; suppressed clashing outer brackets on full-cell framed controls (`.sheet__call`, `.trades__menu button`); added architectural specular bevels, directional fill sweeps, and subtle GPU-composited magnetic pull on `.btn`, `.nav__call`, and `.sheet__orb`.
- **Hero choreography & approach (`css/styles.css`, `css/cinema.css`, `css/film.css`, `js/hero-scene.js`).** Tightened entrance timing so cold-open settles in ~2.5 s (and repeat visits in ~1.0 s), layered an asymmetric radial scrim behind the editorial column for crisp subhead contrast over bright wireframes, and tightened `.approach` travel (`70svh`) and rack-focus dissolve into `#numbers`.
- **Stats & About interactive Blueprint X-Ray (`css/cinema.css`, `css/film.css`, `js/film.js`).** Increased stat numeral gravitas, added hover column wash and snappier odometers (`1.25 s`), integrated the About portrait with a nocturnal vignette, tightened caption decoders, and turned `FIG. 01` into a pointer-tracked Blueprint X-Ray laser scanner once the initial reveal completes.
- **Why CIU, Industries & How We Work (`css/cinema.css`, `css/film.css`, `js/main.js`, `js/film.js`, `js/industries.js`).** Added drafting corners, divider rules, enlarged isometric stages, and GPU border-rim tracking on `.pillar` cards; fitted all 6 Industries rows cleanly onto 1 line with active crimson wash, synced 7 s progress resets, restrained 3D plate micro-tilt, and subtle floor crosshairs + bay light motes; added active headlamp step illumination (`.is-current`), faded track ends, and scroll-filled sticky `04` watermark in How We Work.
- **Quote, Contact radar table & Footer (`css/cinema.css`, `css/contact.css`, `css/film.css`, `js/contact-map.js`, `serve.js`).** Added a center focus vignette and scroll-drawn crimson/slate framing rules on the Quote; added concentric blueprint range rings and a rotating radar sweep around Alton HQ on the Contact canvas; kept `3002 Homer M Adams Pkwy` on one line, balanced the phone cell, raised crimson hover label contrast to `#fff`, centered the `05` chapter mark, and framed the Signoff diamond and blueprint-grid Footer. Added `.woff2` MIME type to `serve.js`.

Verified at `1440 × 900` across all sections and interactive states with zero console errors, zero failed requests, zero horizontal overflow, and 100% verbatim copy fidelity.

---

## Performance pass (December 16, 2026)

The cursor and the scroll effects lagged because nearly everything shared one busy main thread. Nothing looks different; the same frames now cost far less. The files as they were before this pass are in `versions/2026-12-16-before-performance-pass/`.

- **The hero yard renders in a worker.** It issues about 80,000 canvas calls a frame. `js/hero-scene.js` now keeps all drawing in `yardScene()`, which touches no DOM, and hands the canvas to a worker (OffscreenCanvas), so the cursor, scrolling and the rest of the page never wait on it. The page side at the end of the file reads the scroll position, pointer and sizes and posts them to the scene. Where a browser can't do this, with `?debug` (for `window.TUNE`), or if the worker fails, the yard runs on the page as before. **When editing `yardScene()`, don't use `document`, `window` or `location` in it**; add what it needs to the `host` object instead. It works opened from disk too.
- **One frame loop for scroll and pointer effects** (`js/frame.js`, loaded first). Each effect reads layout in `measure()` and writes in `mutate()`; every measure of a frame runs before any write, so the page lays out once a frame instead of once per script. It's used by `js/main.js`, `js/film.js` and the hero. New scroll- or pointer-linked effects should use `CIU_FRAME.follow({ measure, mutate })` or `CIU_FRAME.measure()` / `CIU_FRAME.mutate()` rather than their own scroll listener. Before, there were about 4 forced layouts and 7 style recalculations per scrolled frame.
- **Cursor.** The crosshair is now the system cursor, drawn from `assets/cursor/crosshair.png` (`@2x` for Retina), so it moves at hardware speed. The bracket ring and the Call / Open / View / Go and X/Y labels still follow it from `js/film.js`. The ring is four corners moved by transform (no layout), and its easing runs in real time, so it keeps the same pace at 60 Hz, 120 Hz or after a dropped frame. `mix-blend-mode: difference` is gone; it forced an extra full-screen composite every frame. The crosshair has a soft dark edge so it reads on light areas too.
- **Pointer lights and card tilt.** The lights over the Why CIU cards, the About figure and the Industries plate are now fixed gradients moved by transform, so they no longer repaint. The card tilt properties (`--rx`, `--ry`, `--lift`) are registered as non-inherited (`@property` in `css/film.css`), so a tilt restyles the card alone, not the hundreds of paths in its drawing. All of these update at most once per frame.
- **Smaller fixes.** The progress bar scales by transform, not width. The flag folds behind the quote drift by transform instead of `background-position`, which repainted the flag every frame of the held quote. The hero headline's rack-focus blur runs on its own layer. The leader line to the phone number redraws only when it moves.
- **Loading.** The contact map is built when the page is idle after load, or as the section comes within a screen and a half, instead of while the page first loads; the static SVG map stands in until then. The nav and footer logo is an 18 KB copy (`assets/ciu-logo-small.png`) instead of the 52 KB 800 × 600 original. The About illustration has 800 / 1200 px versions with `srcset` (71 KB instead of 115 KB on a 1440 px Retina screen). Nunito Sans is preloaded with the other fonts.

Measured in headless Chrome at 1440 × 900 (relative figures; absolute times on a real Mac are lower):

| | Before | After |
|---|---|---|
| Main-thread work while scrolling the whole page | 11.4 s | 6.8 s |
| Script while scrolling | 1.3 s | 0.45 s |
| Main-thread work, 120 pointer moves over the hero | 8.4 s | 2.0 s |
| Style recalculation, moving over a Why CIU card | 176 ms | 60 ms |
| DOMContentLoaded | 650–710 ms | 200–230 ms |
| Long tasks in the first 3 s | 40 | 1–2 |

Checked in Chrome at 1440 × 900 and 390 × 844 (touch), with reduced motion, with `?debug`, opened from disk, and with the worker forced to fail. No console errors.

---

## v4 changes


Built on December 16, 2026 from `Opus 5.5 v3`, which is left untouched beside it. Six changes; everything else is as in v3 (described below).

- **Industries scrolls normally.** The section is no longer held while the page scrolls through the plates. Click, tap or the arrow keys switch plates; while the plate is on screen it advances by itself every 7 seconds (the line under the current name shows the time), pausing on hover or focus. With reduced motion it only changes on click. `js/film.js` (`reel()`), `css/film.css`.
- **Transportation (06).** A sixth industry and plate, drawn in the same isometric set as the others (`transportation()` in `js/industries.js`): a freight terminal at night with the dock wall and its doors (one open and lit, one rolling up and down), a trailer backed in at the far door, a red tractor-trailer idling in the lane with exhaust drifting back, a driver in a cap and vest walking the pre-trip with a flashlight on the steer tire, and a spotter waving the lane clear with lit wands. On phones the menu is three rows of two.
- **How We Work diamond.** The marker on the track now sits on the track's centre line. It had inherited `transform-origin: 50% 0` from the old hover bar, so rotating it 45° swung it about 4px left. `css/cinema.css`.
- **Contact.** From 1200px wide, the right-hand column (heading and title block) now ends on the map's bottom frame line. The phone cell is compact (the number and the call button share a row, "Tap to call" sits opposite the label) and takes whatever height the other cells leave; on shorter windows the cells tighten, and below 790px tall the bottom strip is dropped. The "Office hours now" line no longer runs past its cell at 1200–1680px. `css/contact.css`.
- **Footer.** The large outlined "Congress of Independent Unions" line across the footer is removed (markup, `credits()` in `js/film.js`, styles in `css/film.css`); the footer's divider line is back.
- **Sound.** The Sound button and the yard sound are removed: the button markup, `yardSound()` in `js/film.js`, its styles, and the `ciu:yard` event `js/hero-scene.js` raised only for it. The sound was synthesised in the browser, so there were no audio files to delete.

Checked at 1200 × 800, 1280 × 720, 1366 × 768, 1440 × 900, 1536 × 864, 1680 × 1050, 1920 × 1080, 2560 × 1440, 820 × 1180 and 390 × 844 (touch), with and without reduced motion. No console errors.

---

# Opus 5.5 v3 — CIU website

Built on December 15, 2026 from `Opus 5.5 v2`, which is left untouched beside it. The copy, facts, palette, type and section order are unchanged (the visible text was compared with v2: identical; the one new label is the "Yard sound" button). v3 directs the page as one film: one night shift in the yard, filmed as a single shot, ending at first light over Alton. Contact now has the map on the left and the details on the right.

## Contact: map left, details right

- From 1200px wide, the heading, map and title block share one grid (`.contact__layout`): the dispatch table bleeds off the left edge and stays in frame (sticky) while the heading and title block scroll past on the right. Below 1200px the section stacks as before (heading, map, details); between 981 and 1199px two columns were too tight.
- The title block is restacked for the column: phone full width, then Address | Office Hours, Fax | Now in Alton, then the strip. The phone number stays on one line, the address on two, "Opens tomorrow at 9:00 AM" on one.
- `js/contact-map.js` fills ~95% of the narrower stage in the split layout and publishes Alton's screen position (`figure.hq`).
- Hovering or focusing the phone cell draws a crimson leader line from the Alton beacon to the number (`js/film.js`), alongside the existing lights running into Alton. A faint warm horizon sits behind the table (first light).

## The film (css/film.css, js/film.js)

Everything that moves is scoped to `html.film`, which is only set when the visitor has not asked for reduced motion. Native scrolling throughout: held shots use `position: sticky`, nothing intercepts the wheel, and anchors, keys and phone links work as before. No dependencies.

- **Cold open** (first visit of a session, set by a small script in `<head>`): the yard opens from black inside cinema bars; the lamps switch on near to far (sodium lamps strike, flicker and warm up, LEDs blink twice), the crane floods last, then the bars open as the title lands and the nav fades in. About 3 seconds, runs in CSS on its own, and any click, key, focus or scroll ends it at once. `js/hero-scene.js` gained `power()` for the lamps and a `ciu:yard` event when the crane picks up or sets down a container.
- **Rack focus**: the hero headline blurs as the camera pushes in. The crimson rule under the yard draws straight into the stats line.
- **Title cards**: section titles rise line by line through a mask; on desktop their tracking closes in; crimson words land with a glow. Drawing labels (`[ 01 / About ]`, figure captions) decode character by character (screen readers get the plain text).
- **Chapter numerals**: large outlined 01–05 behind each heading, on a slower parallax, turning crimson while their section is on screen.
- **Timecode**: under the right rail, a running 24 fps timecode for the page as a 4:58 reel, with the current chapter (desktop only).
- **Reticle cursor** (mouse only): a crosshair with labels (Call, Open, View, Go), brackets that frame links and buttons, and screen coordinates over the drawings. Moving grain, a soft vignette, and pointer light on the About figure and the Industries plate.
- **Stats**: numbers roll in like the phone number; "$0" lands with a glow; a grid of 50 dots lights one per state.
- **About**: the illustration holds and slowly pushes in while the text scrolls; "not affiliated with the AFL‑CIO" and "individuals, not numbers" underline in crimson as they reach the reading line.
- **Why CIU**: cards are dealt onto the table in perspective; on hover they tilt toward the pointer and the symbols separate into layers.
- **Industries**: on desktop the section holds while scrolling runs through the five plates (about 0.7 screen of scroll each), with a progress line on the active item. Clicking, tapping or arrow keys still go straight to any plate and the page follows. Plates change behind a crimson scan line that cuts away the old plate; the caption reveals. On smaller screens the plates auto-advance every 7 seconds while on screen, pausing on hover or focus. `js/industries.js` emits `trades:before` / `trades:after` and exposes `window.CIU_TRADES`.
- **How We Work**: the progress line is now a track (rails and ties) with a headlamp running down it; each step's marker flashes like a signal as the light passes.
- **Quote**: a held shot. The cinema bars close, the flag deepens, the quote brightens word by word with scroll, then the attribution lands.
- **End credits**: the footer carries the full name across the width in outline, filling as the page reaches its end (hidden on phones, where the footer heading already spans the width).
- **Yard sound** (off by default, desktop nav): synthesised with Web Audio, no files: diesel rumble, the hum of the floods, air over the yard, and a steel clank each time the crane sets a container down. Quieter once you leave the yard.

## Type

Rajdhani, Nunito Sans and DM Mono are now self-hosted Latin subsets in `fonts/` (WOFF2, SIL Open Font License, see `fonts/OFL-*.txt`) instead of Google Fonts, so the opening title doesn't reflow when a webfont arrives and the site works offline. The title faces are preloaded when served over http(s).

## Fallbacks and checks

- Reduced motion: none of the above moves; the page behaves as v2 with the new contact layout, numerals and credits. JavaScript off: the contact split, credits and fonts still apply; everything else is plain.
- Reviewed at 1920 × 1080, 1440 × 900, 1100 × 800, 820 × 1180 (touch), 390 × 844 and 360 × 740 (touch), with reduced motion and with JavaScript off. Exercised: cold open, scroll-driven Industries reel, menu click and arrow keys syncing the scroll, scan wipe, card tilt, leader line, sound toggle. No console errors.
- Preview: `node serve.js` and open http://127.0.0.1:5580/, or open `index.html` directly.

---

# Opus 5.5 v1 — CIU website

Built on December 15, 2026 from `astra 6.3 ciu website v1`, which is left untouched beside it. The copy, layout and section order are unchanged; this version rebuilds the hero's vehicles, redraws the Why CIU symbols, puts people to work in the Industries scenes and adds a finishing pass. The Contact section was redesigned afterwards, as described next.

## Contact section redesign (December 15, 2026)

The Contact section is rebuilt as the last sheet of the drawing set: a lit dispatch table of the country above the set's title block. The facts are unchanged (address, phone, fax, hours); the four cards and the separate call button are replaced.

- **Dispatch table** (`js/contact-map.js`). The lower 48 are laid out on a tilted plain in Canvas 2D, from the same state shapes as `assets/us-wire.svg`, with Alaska and Hawaii tucked in under the Southwest. The dot matrix sweeps outward from Alton with a bright front, coast and frontier lines draw brighter than interior borders, and the twelve lines of reach lift off the plain as arcs (each with a dashed trace on the ground) and land on a beacon over Alton. A light runs down each line on its own rhythm, and each landing sends a ring out from headquarters. As the section scrolls in, the table tilts up from a flat chart; a fine pointer turns it a few degrees. The `HQ Alton, IL` label rides the top of the beacon and hangs to the left when it would run off the screen. Drawing marks sit in the four corners: figure number, coordinates, caption, north arrow and "Not to scale". The lines still illustrate national reach and do not mark office locations.
- **Title block.** The phone number is the largest type in the section and the whole cell is the call link. Its digits roll in like a counter when the block draws in from the left; on hover the cell floods crimson and every line on the map carries a light into Alton at once. Address, office hours and fax keep their cells, and a fifth shows the current time in Alton (America/Chicago) with "Office hours now · until 5:00 PM" or when the office next opens (it doesn't know about holidays). A strip along the bottom reads Congress of Independent Unions / Sheet 05 / 05 / Est. 1958.
- **Fallbacks.** Without JavaScript or a canvas, the previous static SVG map is shown in place of the table, the phone number is already set and the time cell reads "Central Time". Reduced motion gets one still frame with every line drawn and no rolling digits.
- **Cost.** The plain is drawn on its own canvas and is only redrawn while the camera moves or the reveal runs; the beacon, lines and lights are a second, lighter layer. The fade at the far horizon and edges is a CSS mask, not canvas work. Both stop when the section is offscreen or the tab is hidden. Pixel ratio is capped at 1.5, as in the hero. `?debug` exposes `window.CONTACT_MAP` for stepping frames.
- **Files.** New `css/contact.css` and `js/contact-map.js`; the contact markup in `index.html`; the clock in `js/main.js`. The old contact-card rules were removed from `css/styles.css` and `css/cinema.css`. The files as they were before this change are in `versions/2026-12-15-before-contact-redesign/`.
- **Checks.** Reviewed at 1920 × 1080, 1440 × 900, 1100 × 2000, 820 (touch), 390 and 360 (touch), with reduced motion and with JavaScript off; keyboard focus reaches the call cell with the name "Call 618-462-2447"; 25 seconds of running animation with no console errors. The other sections render as before.

## What changed in Opus 5.5 v1

### Living hero: vehicles

- **Container flatcars.** 40 ft single-stack container cars at real proportions: 19.6 m over the couplers (the length of Trinity's [40' stand-alone car](https://www.trinityrail.com/railcars/flat-intermodal/40-well-car/), 64 ft 2 in). The deck runs level from end to end 1.25 m (about 4 ft 1 in) above the rail, carried on fish-belly side sills and a centre sill, and each container stands on four corner pedestals with twist locks, its floor 1.33 m above the rail, so the whole box shows above the car. These cars were first built as double-stack well cars with the box 0.27 m above the rail; there the sills hid the lower third of every load and the containers read as sunk into the train, so the well became a deck and the double-stack guides and well bulkheads were removed. Empty cars show an open skeleton deck of cross-bearers and stringers. Box side sills with stiffeners and a load-limit stencil, end platforms with deck plates, crossover handrails, a B-end hand brake, sill steps, couplers and three-piece trucks with spring nests and bearing caps.
- **Locomotives.** Two original models. The mainline unit is a six-axle wide-cab road locomotive in GE Evolution proportions (22.3 m, 42 in. wheels, flared rear radiator with roof fans, dynamic-brake grids, safety cab and nose, plow, ditch lights, step wells, walkway handrails, fuel tank, three-axle trucks). The crane track is worked by a four-axle low-nose road switcher in EMD GP proportions (18.0 m, Blomberg-style trucks). Neither is a manufacturer's CAD model.
- **Terminal tractor.** One-seat cab offset to the driver's side, engine hood and stack beside it, amber beacon, coiled air lines, and a lifting fifth wheel that now actually carries the 40 ft yard chassis' upper coupler plate. The chassis has bolsters with twist locks and a tandem slider. The container rides inside the model until the spreader takes it, so it occludes correctly from every side.
- **Forklift.** A 2.5 t counterbalance truck: LPG cylinder, seated operator in a vest and hard hat, raked overhead guard, and a two-stage mast whose inner channels rise half the carriage travel. Loads are 1200 × 1000 pallets with fork pockets under stretch-wrapped cartons.
- **Aircraft.** Restyled into the wireframe language: dark skin, light panel edges, a crimson fin and lit cabin windows, with back-face culling.
- Train spacing, the crane's drop height (the car's container pedestals), exhaust-stack and lamp positions follow the new models. The train waits to move a loaded car until whatever hangs from the hoist, bare spreader or load, is 0.6 m clear of the container tops, and a load held over the track waits high enough to clear the switcher. Head-end lamps show only from in front and markers only from behind, so no light shines through a hood.

### Renderer

- Panels are clipped against the near plane, so a long sill passing beside the camera keeps its visible part instead of vanishing.
- Runs of line work on one face (hatching, seams, louvres) are merged into one stroke when a model is built. The frame does about the same canvas work as Astra despite the heavier models.
- Road models gained far/near side passes, a slot for a box-built load, a two-layer draw (running gear, then superstructure) and lifting sections.

### Why CIU symbols

Four new isometric symbols generated on one grid, one scale and one set of line weights, each with a single crimson element: a column standing apart from a linked bloc under its own pennant; contract sheets dimensioned like a drawing; a classical portico knocked out under a prohibition ring and bar; coin stacks stepping down to one crimson coin. Lines draft on, then the face tints and dashed hidden edges settle in. The crimson element glows on hover.

### Industries: people at work

Each of the five isometric scenes has jointed figures doing the work. Arms and legs use two-bone inverse kinematics, so hands stay on the tool or part while it moves. The figures are drawn as solid, shaded bodies in the plates' lighting: tapered limbs with a dark contour and a lit edge, hands and boots, a rounded torso shaded by its surface normals with hips and a belt, a neck, and a head that shows hair, ear or face depending on which way the worker is turned. One light rim traces each whole silhouette so the figure reads against the dark plates. Clothing reads at a glance: fitted hi-vis vests with waist and shoulder bands and an open front, hard hats with a brim that runs out to a peak, rolled sleeves on the press operator and the cashier, the welder's jacket, gauntlets and helmet, and bib aprons with the neck strap and bow at the back. The figures breathe slowly while the scene runs.

- **Warehouse.** A seated forklift driver under an overhead guard that is now an open frame of bars, as on real trucks, so he can be seen through it; a picker checking pallets with a handheld scanner in the far bay, clear of the forklift's lane (the scanner no longer throws a red beam).
- **Manufacturing.** Cartons leave an erector cabinet through a strip curtain at the head of the line; a packer steadies each new one and smooths its shipping label on while the belt dwells. The press head is drawn after the cartons, so it comes down on top of the one beneath it, which turns red. Finished cartons ride into a shrink tunnel at the end of the belt instead of popping out of sight. The operator stands a step closer to the panel so his hand actually reaches it.
- **Construction.** An ironworker on the top beam signalling the pick, and a ground worker holding a tagline on the swinging beam from well off to the side.
- **Rail-car restoration.** A welder in a dark helmet holds the torch on the seam, standing in silhouette against the arc; the bead now runs slowly along the sill with a small weave instead of sweeping the car, and the cable runs from the machine to his hand. An inspector checks the trucks by flashlight.
- **Grocery.** A stocker lifting stock to the edge of the third shelf, clear of the stock already there. The cashier stands behind the counter at a scanner window set into the counter top, beside the end of the belt rather than in the middle of it: body first, then the counter over his legs, then everything on the counter, then his arms. Each item rides the belt to its end; he takes it in the right hand, sweeps it over the window (it flashes on the beep and the register line lights), passes it to the left hand and drops it into a paper bag. He shifts his weight toward the belt and then toward the bag, and every hand position is within reach.

Every scene paints in about 0.6 to 1.0 ms in the test browser (software rendering, no GPU), about 0.4 ms more than with the earlier stick figures; the scenes repaint at most 25 times a second.

### Finishing pass

- A soft light follows the pointer across the pillar and contact cards (fine pointers only).
- The contact cards' crimson corner brackets draw in on hover; a `background` shorthand had been wiping them, and the About frame's brackets, since the original build.
- `text-wrap: pretty` on paragraphs, a themed scrollbar, `theme-color`/`color-scheme`, and share metadata reusing the existing title and description.

### Checks

- Visible text, text nodes and every alt, aria-label, title and meta description string were compared with Astra: identical.
- Twenty simulated minutes: 15 containers loaded, 3 full cuts departed, consecutive cuts never closer than 6.5 m, no errors.
- Desktop (1440 × 900), tablet (820 × 1180), phone (390 × 844) and reduced motion were reviewed with no console errors.
- With the flatcars, the twenty-minute run still gives 15 containers loaded and 3 full cuts departed; every container lands exactly on the pedestals (1.33 m), the hoist and its load stay at least 2.8 m above loaded boxes moving under the crane, and no load is ever over the switcher.
- All five Industries scenes were reviewed at several times in the cycle and at four times the usual resolution, on desktop and phone and with reduced motion, with no console errors.

## Earlier notes (from Astra)

This is an independent static copy of the CIU website from December 14, 2026. It has no Git remote and does not publish itself. The original site archive is preserved in `original-site-backup/`.

## Open the site

Open the top-level `index.html` in a modern browser. For an optional local HTTP preview, run `node serve.js` from this folder and visit [localhost](http://127.0.0.1:5580/). The site uses relative assets and needs no installation or build. The existing Google Fonts link falls back to system fonts offline.

## GitHub Pages

Keep `index.html`, `css/`, `js/`, `assets/` and the icons at the root of the static site. The copied `.nojekyll` and `CNAME` files are present. The latter points to **www.ciu1958.org** and should only be used for that domain. The archive and the preview server are not required for hosting. No video, hosted graphics library, map tile service, API key or backend is used.

## Motion and artwork

- `js/hero-scene.js` animates the original freight yard. The camera starts wide and moves toward the working crane as the visitor scrolls. The scene has separate mobile framing, occasional rain, steam and moving reflected light. The page uses native scrolling and ordinary anchor links. Touch, keyboard input or scrolling skips the opening title sequence. The existing `?debug` mode holds the camera for manual inspection.
- `js/industries.js` draws the five isometric scenes on one canvas. Click, tap, or use the arrow, Home and End keys while focused on an industry. The scenes stop when hidden or offscreen.
- `js/main.js` handles navigation, keyboard interaction, chapter progress, counters and visibility. The mobile menu closes with Escape. Both canvases and the CSS transitions respect the system's reduced-motion setting.
- `css/cinema.css` provides the sticky transition, worker outline reveal, animated diagrams, timeline, flag movement and map arrival. The original palette and base rules remain in `css/styles.css`.
- `assets/us-wire.svg` uses simplified state boundaries projected from the [PublicaMundi U.S. states GeoJSON](https://github.com/PublicaMundi/MappingAPI/blob/master/data/geojson/us-states.json). Alaska and Hawaii are insets. The marker uses the Alton coordinates from the original site. The connecting lines illustrate national reach and do not indicate office locations.

## Previous version notes

The material below was copied from the December 14 backup. Older references to test suites, versions and visual review describe that earlier work. Those historical test and version directories were absent from the source backup.

### Congress of Independent Unions — Website

Redesigned website for the Congress of Independent Unions (CIU), Alton, Illinois.
Est. 1958 — [ciu1958.org](https://www.ciu1958.org).

Dark blueprint/wireframe design: animated freight-yard hero with a crimson gantry
crane, a wireframe US network map, and the union's story, pillars, and contact info.
Plain HTML/CSS/JS — no build step, no framework.

The hero (`js/hero-scene.js`) is a hand-rolled 3D hidden-line wireframe renderer on a
2D canvas: every solid is a set of boxes that fill the faces the camera can see, stroke
the visible edges, and ghost the hidden ones; objects are painter-sorted, sit on contact
shadows, and are lit by the yard lamps (pools, cones, headlight beams, wet-ground
reflections). Diesel exhaust puffs off each locomotive on a cadence set by its throttle,
river fog drifts across the far yard, the brightest lamps throw anamorphic streaks, the
range behind carries contour strata, hachures and spurs, and the moon shows tonight's
real phase (from the visitor's clock). Append `?debug` to the URL for camera readout and
frame timing, `?moon=0.25` to force a phase (0 new, 0.5 full).

## Structure

| Path | What it is |
| --- | --- |
| `index.html`, `css/`, `js/`, `assets/` | The site itself |
| `original-site-backup/` | Archive of the previous ciu1958.org site (see its README) |
| `serve.js` | Tiny Node static server for local preview only (not used in hosting) |

## Local preview

```
node serve.js
# → http://localhost:5580
```

## Hosting (GitHub Pages)

The site is static with fully relative paths, so it works from the repo root on
GitHub Pages (Settings → Pages → Deploy from branch → `main`, `/ (root)`).
`.nojekyll` is included so Pages serves files as-is.

## September 4 hero refinement

A moonlit working yard: richer metal panels and grounded tires, restrained wire edges,
softer light flares, a textured moon, clearer typography, and a separate phone composition.
The scene remains original procedural Canvas 2D artwork with no added runtime dependencies.

Motion now runs in fixed 1/120-second steps. Truck acceleration and braking are bounded,
following distance accounts for the leader, the gate waits for inspection and full opening,
and wheel rotation uses each tire's actual radius. The forklift reverses through a continuous
rear-steering turn between offset aisles. The crane uses a variable-length damped pendulum,
a level four-point spreader, slow landing approaches, and truck/rail clearance interlocks.
This is a physics-informed visual simulation, not an engineering or operational simulator.

Two original aircraft meshes replace the six-line outline: tapered fuselages, swept wings
with dihedral and winglets, nacelles and intakes, cockpit/cabin windows, and tail surfaces.
Aircraft follow straight world-space tracks at distinct constant speeds, with red/green
position lights, a white tail light, and timed strobes. The narrowbody uses the public
[A320 dimensions](https://www.aircraft.airbus.com/en/aircraft/a320-family/a320ceo);
light positions follow the [FAA Airplane Flying Handbook, Night Operations](https://www.faa.gov/sites/faa.gov/files/regulations_policies/handbooks_manuals/aviation/airplane_handbook/12_afh_ch11.pdf).
The second model is a generic regional jet; neither is a manufacturer CAD model.

Reduced-motion visitors receive a static frame. (The on-page pause/play button was removed
on December 14; see below.) Animation stops when hidden or offscreen and resumes without a
time jump.
Pixel ratio is capped at 1.5. Canvas failure retains the readable HTML hero and its CSS
background. The mobile menu supports keyboard focus management and Escape.

### Validation

- `node tests/scene-physics.cjs`: twenty simulated minutes, repeating crane transfers,
  forklift turns, and aircraft passes; collision spacing, gate clearance, pallet conservation,
  hoist limits, wheel direction, 30/60/144 Hz equivalence, and playback lifecycle checks.
- `tests/scene-review.html?debug`: local model close-ups, normal flyovers, cycle stepping,
  and measured render duration. The close-up deliberately enlarges the aircraft for review.
- `tests/responsive.html`: real iframe viewports at 390×844, 768×1024, and 1440×900.
  Desktop, tablet, and phone were visually reviewed; pause/play, menu/Escape, and the About
  anchor were exercised in the browser. No browser console errors were observed.
- Source snapshot before these changes: `versions/2026-09-04-v3-before-polish/`.

The preview server binds only to `127.0.0.1`; this update does not publish the website.

### Train/container overlap correction

The train's rear container could be overpainted by the crane's near leg because the
renderer ordered complete objects by distance to their reference points. A long railcar's
reference point can be farther away even when its rear corner is in front of the leg.
The renderer now calculates bounds from each object's geometry, checks projected overlap,
and orders separated volumes using their positions relative to the camera. A stable
ordering preserves those relationships; distance remains the fallback for disjoint objects,
atmosphere, and overlapping composite bounds.

`node tests/container-occlusion.cjs` checks the actual draw order at 363 overlapping poses
across desktop, tablet, and phone sizes and three camera angles. The same test fails with
the previous renderer. `tests/train-clipping.html?debug` provides a paused train-position
control for inspecting the reproduced overlap. The operating-cycle and playback checks
still pass after the correction.

### Solid containers and aircraft frequency

Container panels now stay fully opaque at every distance; fog changes their colour
without exposing the background. Container hidden edges are suppressed, and free
chassis/wheel lines are clipped against the load's actual surfaces. This preserves the
front sill and exposed car ends while hiding rear details. Working railcars use the
same combined load/chassis model after a crane drop, avoiding an independent chassis
layer drawing through the newly loaded container.

Aircraft retain their original speeds, tracks, and first arrival at eight seconds.
Passes now follow a fixed 30-second cadence, measured between both flight starts and
midpoint crossings. Each flight lasts 27 seconds with a brief gap before the next;
the 20-minute simulation records 40 passes. Pausing the scene pauses this schedule.

- `node tests/container-solidity.cjs`: 14,880 emitted-line samples across 28 views,
  opaque distance shading, and loaded working cars. The prior renderer fails this test.
- `node tests/aircraft-cadence.cjs`: first-arrival timing and a fixed 30-second interval
  between successive flight starts and midpoint crossings for both aircraft models.
- The existing 363-pose crane-overlap test and full operating-cycle checks still pass.

### Warehouse storage layout

The warehouse block uses aligned storage bays with a stepped, one- and two-tier
profile. Each upper container matches the footprint below and rests directly on it.
The dock apron beyond x=100 and forklift aisle at x=50–68 remain clear; faint painted
bay corners ground the arrangement. Mixed-length stacks elsewhere also retain the
same container length on every tier. Geometry checks confirmed support for all upper
tiers and no intersecting warehouse solids; the existing animation checks still pass.

## December 14 lighting pass

The crane bay is now the lit centre of the yard. Two pairs of white LED work floods under
the girders light the working track and the truck pad, with light cones and a soft spill
over the railcars and boxes beneath them. Everything else falls back toward moonlight:
an illumination field built from the lamp pools (squared falloff, so pools stay distinct)
dims grid lines between lamps and lowers the line and panel brightness of solids
standing in the dark. The effect fades out past ~170–420 m, where fog already carries
depth. Atmosphere (exhaust, river fog) keeps its own lamp lighting.

The yard now mixes colour temperatures, as many older yards do: the warehouse dock
lamps, the maintenance-shop door light, the gate hut, the mast serving the warehouse
block (x=100) and the far depot's wall packs are high-pressure sodium (warm glow,
warm anamorphic streak, warm pools and cones). The high masts and crane floods stay
white LED.

Polish fixes:
- The faint horizon city glow was a radial gradient cut off by a rectangle, leaving a
  hard line across the sky; it is now an ellipse fully inside its fill.
- The far edge of the paved grid met a dark haze band in a hard line. A lit ground mist
  over the far plain now dissolves that edge into the ridge bases.
- The far-right depot was an unlit slab. It now has a cross-dock face, two lit
  end-wall doors with sodium wall packs, roof seams and rooftop units.
- The hero's "The work never stops." label and pause/play button were removed at the
  owner's request. On phones, a bottom scrim keeps the scroll cue readable over the
  railcars.

`window.TUNE.lightAt(x, z)` reads the illumination field for tuning. All four
`tests/*.cjs` suites pass. Visually checked at 1440×900 and 375×812. Source snapshot
before these changes: `versions/2026-12-14-v4-before-lighting/`.
