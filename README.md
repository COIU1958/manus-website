# Congress of Independent Unions — Website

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
