---
name: ClearSpot
description: The interface is the sky over you, with your good hour lit on the sun's real path.
colors:
  sky-morning-top: "#8fb6ea"
  sky-morning-mid: "#f6cfae"
  sky-morning-low: "#ffbd7c"
  sky-noon-top: "#6db1f7"
  sky-noon-mid: "#a6d5fe"
  sky-noon-low: "#e2f2fb"
  sky-dusk-top: "#1f2a5e"
  sky-dusk-mid: "#573463"
  sky-dusk-low: "#87414f"
  sky-night-top: "#060a1e"
  sky-night-mid: "#0b1433"
  sky-night-low: "#142149"
  sky-overcast-top: "#a9bacd"
  sky-overcast-mid: "#cbd6e0"
  sky-overcast-low: "#e3e6e7"
  ink-day: "#0b1a35"
  ink-day-2: "#22314d"
  ink-day-3: "#2a3954"
  ink-night: "#f6f8ff"
  ink-night-2: "#dbe3f5"
  ink-night-3: "#d2dbf0"
  pill-day-hover: "#1b2f57"
  solid-day: "#ffffff"
  solid-day-2: "#e6eef8"
  solid-night: "#14204a"
  solid-night-2: "#22316a"
  veil-day: "rgb(255 255 255 / 0.5)"
  veil-day-2: "rgb(255 255 255 / 0.78)"
  veil-night: "rgb(6 10 30 / 0.32)"
  veil-night-2: "rgb(6 10 30 / 0.56)"
  line-day: "rgb(11 26 53 / 0.2)"
  line-night: "rgb(246 248 255 / 0.22)"
  track-day: "rgb(11 26 53 / 0.16)"
  track-night: "rgb(246 248 255 / 0.2)"
  mode-sun: "#ffd53d"
  mode-shade: "#8fdc7c"
  mode-sea: "#4fe0dc"
  mode-wind: "#ffa873"
  mode-night: "#bac5ff"
  user-dot: "#1557e6"
typography:
  display:
    fontFamily: "Geologica, Noto Sans Arabic, system-ui, sans-serif"
    fontSize: "clamp(2.1rem, 9.4vw, 2.75rem)"
    fontWeight: 300
    lineHeight: 1.08
    letterSpacing: "-0.035em"
  display-site:
    fontFamily: "Geologica, Noto Sans Arabic, system-ui, sans-serif"
    fontSize: "clamp(2.5rem, 4.1vw, 4.5rem)"
    fontWeight: 300
    lineHeight: 1.08
    letterSpacing: "-0.035em"
  headline:
    fontFamily: "Geologica, Noto Sans Arabic, system-ui, sans-serif"
    fontSize: "1.625rem"
    fontWeight: 300
    lineHeight: 1.08
    letterSpacing: "-0.035em"
  title:
    fontFamily: "Geologica, Noto Sans Arabic, system-ui, sans-serif"
    fontSize: "1.25rem"
    fontWeight: 600
    lineHeight: 1.25
    letterSpacing: "-0.015em"
  body:
    fontFamily: "Geologica, Noto Sans Arabic, system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.5
  action:
    fontFamily: "Geologica, Noto Sans Arabic, system-ui, sans-serif"
    fontSize: "1.125rem"
    fontWeight: 700
  label:
    fontFamily: "Geologica, Noto Sans Arabic, system-ui, sans-serif"
    fontSize: "0.9063rem"
    fontWeight: 600
  caption:
    fontFamily: "Geologica, Noto Sans Arabic, system-ui, sans-serif"
    fontSize: "0.8125rem"
    fontWeight: 400
rounded:
  ctl: "16px"
  card: "26px"
  pill: "999px"
spacing:
  gap-2: "8px"
  gap-3: "12px"
  gap-4: "16px"
  gap-5: "24px"
  gap-6: "40px"
components:
  go:
    backgroundColor: "{colors.ink-day}"
    textColor: "{colors.solid-day}"
    typography: "{typography.action}"
    rounded: "{rounded.pill}"
    height: "60px"
  go-hover:
    backgroundColor: "{colors.pill-day-hover}"
  go-night:
    backgroundColor: "{colors.ink-night}"
    textColor: "{colors.ink-day}"
  go-night-hover:
    backgroundColor: "{colors.ink-night-2}"
  button:
    backgroundColor: "{colors.veil-day-2}"
    textColor: "{colors.ink-day}"
    rounded: "{rounded.pill}"
    padding: "0 22px"
    height: "52px"
  button-hover:
    backgroundColor: "{colors.solid-day}"
  search:
    backgroundColor: "{colors.solid-day}"
    textColor: "{colors.ink-day-2}"
    rounded: "{rounded.pill}"
    padding: "0 18px"
    height: "52px"
  round-button:
    backgroundColor: "{colors.solid-day}"
    textColor: "{colors.ink-day}"
    rounded: "{rounded.pill}"
    size: "52px"
  mode-dock:
    backgroundColor: "{colors.solid-day}"
    textColor: "{colors.ink-day-2}"
    rounded: "{rounded.pill}"
    padding: "5px"
  mode-dock-selected:
    backgroundColor: "{colors.ink-day}"
    textColor: "{colors.mode-sun}"
    typography: "{typography.label}"
    rounded: "{rounded.pill}"
    padding: "0 18px"
    height: "52px"
  field:
    backgroundColor: "{colors.solid-day}"
    textColor: "{colors.ink-day}"
    typography: "{typography.body}"
    rounded: "{rounded.ctl}"
    padding: "0 16px"
    height: "52px"
  card:
    backgroundColor: "{colors.veil-day}"
    rounded: "{rounded.card}"
    padding: "22px 20px"
---

# Design System: ClearSpot

## Overview

**Creative North Star: "Canlı gökyüzü (The Living Sky)"**

The interface stands inside the sky over the user. Its ground colour is computed from the sun's real elevation and the cloud cover at their place, so a gold morning, a blue noon, a rose dusk, a starred night and a grey overcast day each look like themselves. Before a word is read, the screen has said how much light is left.

Everything else stays quiet so that the sky can speak. Text sits directly on it in navy by day and near-white by night, large and light, with only the number that matters in bold. The map melts into it, the 3D model of a place floats in it, and saturated colour appears only as light: on the sun arc, on the discs, on the chosen mode.

Motion is cinematic and always means something real: the sun moves, the camera descends, the hour changes. The system rejects the weather app's wall of numbers, the booking site's photo cards, the grey table-heavy tool and the neon dashboard.

**Key Characteristics:**
- A real, computed sky as the only ground of every screen
- The dotted sun arc, with the stay lit on it, as the signature
- One light sans at large size, its key number bold
- Navy or near-white pills for action and selection
- Five mode colours used as light, never as decoration
- Map, sky and 3D place joined by continuous movement

## Colors

A sky of three computed stops, two families of ink that stay readable on it, and five lights.

### Primary
- **Living Sky** (`--sky-1`, `--sky-2` at 55%, `--sky-3`): the page ground, a vertical gradient. The code interpolates day stops between -0.833 and 90 degrees of elevation and night stops between -0.833 and -30, then mixes in grey by up to 85% of the cloud cover. The morning, noon (50 degrees), dusk, deep night and overcast stops in the frontmatter are samples of that function, not separate themes. Morning is the resting value before the sky is known.
- **Sun Glow** (`--glow`, `--glow-c`, `--sun-x`, `--sun-y`): a soft radial light where the sun stands on a south-facing screen, gold near the horizon and white when high. It fades with cloud and is off at night, and off where a screen draws its own sun.
- **Stars** (`--stars`): appear from 3 degrees below the horizon and are full at 12, only under clear sky, and only as many as city light and the moon leave visible at the place.

### Secondary
- **Sunlight Yellow** (#ffd53d): sun mode, sunny probability, the checked switch by day.
- **Leaf Shade** (#8fdc7c): shade mode.
- **Clear Cove** (#4fe0dc): sea mode.
- **Warm Breeze** (#ffa873): wind mode.
- **Moonlight** (#bac5ff): night mode.

### Tertiary
- **Position Blue** (#1557e6): the user's dot on the map, with a white ring, and nothing else.

### Neutral
- **Deep Navy** (#0b1a35), with quieter steps (#22314d, #2a3954): day text, the day pill and the casing around lit strokes.
- **Star White** (#f6f8ff), with quieter steps (#dbe3f5, #d2dbf0): night text and the night pill.
- **Float** (#ffffff by day, #14204a by night; hover #e6eef8 and #22316a): opaque controls over the map or scene, and form fields.
- **Veil** (white at 50% or 78% by day, navy-black at 32% or 56% by night): grouped content directly on the sky.
- **Hairline and Track** (ink at 20% and 16% by day, 22% and 20% by night): list dividers; the unfilled part of bars and ribbons.

The map has its own pale-blue day and navy night palettes in `map-style.ts`. The 3D scene has a separate limited ten-colour palette in `scene/palette.ts`; the sun, water depth, wind and weather do the rest.

### Named Rules

**The Real Sky Rule.** The ground colour comes from `skyFor(elevation, cloud)`. Never hard-code a screen background, and never offer a manual theme override. Light becomes dark at -0.833 degrees, the moment of apparent sunset.

**The Light Only Rule.** Mode colours are light. They fill arcs, discs, ribbons, bars and the chosen mode; they never colour body text, backgrounds or decoration.

**The Readable Sky Rule.** Any new sky stop or text ink must pass `sky.spec.ts`: 4.5:1 for every ink on every stop, from night to noon and clear to overcast.

## Typography

**Display and Body Font:** Geologica (with Noto Sans Arabic, then system-ui)
**Map Labels:** bundled Open Sans and Noto Sans Arabic glyphs (`cs-regular`, `cs-semibold`)

One variable sans, self-hosted in weights 300 to 700 with Latin, Latin Extended and Cyrillic subsets. It is open and slightly technical: airy when large and light, firm when bold. Noto Sans Arabic is self-hosted too. Chinese uses the device's own font.

### Hierarchy
- **Display** (300, clamp(2.1rem, 9.4vw, 2.75rem), 1.08, -0.035em): the answer or page title. On the home column from 900px it is 2.5rem.
- **Display Site** (300, clamp(2.5rem, 4.1vw, 4.5rem) from 900px): landing headlines, at most 13ch wide. Smaller screens use clamp(2.1rem, 5.6vw, 5rem).
- **Headline** (300, 1.625rem): section headings on place and reading pages.
- **Title** (600, 1.25rem, 1.25): the recommended place. List names use the same size at 400.
- **Body** (400, 1rem, 1.5): facts and prose. Landing copy is limited to 36ch, site leads to 52ch.
- **Action** (700, 1.125rem): Go and the site's main button.
- **Label** (600, 0.9063rem): modes and field labels. Supporting lines use the same size at 400.
- **Caption** (400, 0.8125rem): time ticks and the footer note.

### Named Rules

**The Bold Number Rule.** Display text is light; only the number that answers the question is bold (700). Two bold numbers in a headline means the headline is wrong.

**The Script Rule.** Arabic and Chinese headings drop negative tracking and use weight 400 with 1.25 line height. Times and figures use tabular numerals.

## Layout

The layout is one sky with content standing in it. The main breakpoint is 900px.

- **Home, phone:** the map fills the top and fades out under the answer panel, which is 57dvh high, or 66dvh when the screen is 800px high or less. Search and two round buttons sit 14px from the edges; the mode dock sits in the thumb zone.
- **Home, wide:** a 440px sky column at the reading start and the map to the far edge, joined by a 170px fade. Search moves to the far top corner and the dock is centred over the map.
- **Place:** the 3D scene is 52dvh on a phone, at least 330px. On wide screens it is sticky and full height beside a 400 to 500px text column.
- **Landing:** a sticky full-height stage. On a phone the scene is above the words; on wide screens the words take 41vw at the reading start. Each part is one screen and owns one hour of 21 June over Ölüdeniz.
- **Reading pages:** a 680px column in the app, 860px on the site.

Spacing steps are 8, 12, 16, 24 and 40px. Phone gutters are 20 to 24px, and safe-area insets are always added at the top and bottom. Lists are open rows divided by a hairline.

**The Melt Rule.** The map has no frame. Its edge is a mask that dissolves into the sky, so the real gradient, glow and stars show through.

**The Reading Direction Rule.** Use logical properties. In Arabic the column, map fade, back and Go icons mirror, and so does the interactive arc, because time reads from the right. The decorative arc over a 3D scene never mirrors, because it must agree with the sun in that scene.

## Elevation & Depth

Depth comes from the sky, translucency and real 3D. Content on the sky has no shadow. Only controls that float over a map, scene or scrolling content are opaque and lifted.

### Shadow Vocabulary
- **Float, day** (`box-shadow: 0 1px 2px rgb(11 26 53 / 0.12), 0 10px 30px rgb(11 26 53 / 0.18)`): search, round buttons, mode dock, back button, sticky place actions.
- **Float, night** (`box-shadow: 0 1px 2px rgb(0 0 0 / 0.3), 0 10px 30px rgb(0 0 0 / 0.4)`): the same controls after sunset.

**The Float Rule.** A shadow means "this hovers over something that moves". If nothing passes beneath it, use a veil or nothing.

### Motion
- **The sky** changes over 1.4s, or 0.25s while a moment is being scrubbed or scrolled.
- **The dive:** choosing the recommendation or a map disc tilts the map to 58 degrees and flies down in 900ms; the page then sinks (420ms) and rises (620ms) into the 3D place, whose camera settles over 1.9s.
- **The day:** dragging the arc on a place, or scrolling the landing page, moves the real sun, the sky and the scene's light together.
- **Controls** respond in 160 to 320ms and press to 0.98. The shared curve is `cubic-bezier(0.16, 1, 0.3, 1)`.
- **Reduced motion:** the dive is skipped, the scene opens at rest without rotating, weather and water hold still, landing jumps are instant, and CSS transitions collapse. The arc still scrubs, because the user moves it.

## Shapes

The vocabulary comes from the sun and its path: discs, arcs and full pills. Actions, search, the dock and small buttons are pills (999px); icon buttons are circles. Grouped veils use broad corners (26px), fields use 16px. Bars and ribbon cells are rounded to half their height or 6px.

Strokes have round caps. The sun's path is always a row of dots; a lit stretch is a thick solid stroke. By day, lit strokes and discs on the arc carry a navy casing so yellow stays visible on a bright sky; by night they need none. Icons are Lucide line drawings at one stroke weight (1.75).

### Logo

A map pin whose shadow makes it a sundial: the right place at the right hour. Its sun has twelve rays, the hours of a clock face, with 12, 3, 6 and 9 longer. The name follows with "Clear" light and "Spot" bold, the same contrast as the headlines.

- By day the pin is Deep Navy (`#0b1a35`); by night it is blue (`#3a70e2`), so the yellow sun stays readable. Never put the yellow sun on white.
- The pin is centred in every icon; its shadow is short, falls to the left and never moves the pin off centre.
- The app icon sits on the morning sky. Below about 32px the shadow goes and the sun has eight thicker rays; at 16px it is a plain disc.
- One colour: the sun is cut out of the pin (`brand/logo-mono.svg`, Android themed icon).
- In the interface use `cs-logo`; files come from `node scripts/brand.mjs`, never drawn by hand.

## Components

### Buttons
Calm, full pills that press slightly.
- **Go / Primary:** filled Deep Navy with white text by day, Star White with navy text by night. 60px high; full width on home. The navigation icon moves 3px on hover.
- **Secondary:** a strong veil, 52px high, 22px side padding; it turns opaque on hover. Over a scene it is opaque and floats. When on, as with a saved place, it takes the primary fill.
- **States:** press scales to 0.98, disabled is 50% opacity, focus is a 3px ink outline with a 3px offset.

### Cards / Containers
- **Home** keeps the answer itself in the sky. Only today's best hour near home and work sits in small veils above it, at most two side by side, each a link: day and hours, place, way there.
- **Settings, saved and prose** may group content in a veil (26px radius, 22px 20px padding), without border or shadow. Prose uses the stronger veil. Site pages remove the veil entirely.
- **Lists** are hairline rows of at least 48px. Links in them indent 8px on hover or underline.

### Inputs / Fields
- **Search:** an opaque floating pill (52px on the map, 56px on its page) with a leading icon.
- **Select and text fields:** opaque, borderless, 16px radius, 52px high, label above.
- **Switch:** a 60 by 36px track whose knob is a small sun when on by day.

### Navigation
- **Mode dock:** five modes in one floating pill. The chosen mode is a filled pill with its word; by day its icon and word glow in the mode colour, by night they are navy on Star White. On phones the others show only icons but keep their accessible names; from 900px all words show.
- **Back:** a 48px floating circle at the reading start.

### Sun Arc (signature)
Today's true elevation curve at the place, drawn as dots: a low winter sun draws a low arc. The disc stands at arrival, or at the scrubbed moment, and the stay is lit in the mode colour with its two times below. After sunset it becomes the night from sunset to sunrise. On a place it is also a slider over the day, with a spoken time value. The bare version, a large sun with no times, belongs to the landing scene.

### Light Ribbon
The next five hours as 20 columns of 15 minutes. Each fills by its chance of light inside a full-height track. Use it instead of a table of percentages.

### First Question
A new user sees one question over the map, no dock and no permission box: a filled search pill, their position as the second way, and an underlined "not now". It never returns.

### Sky Calendar
Hairline rows on the live sky, each with a 44px drawing of its own event (streaks, a bitten sun, a moonless ring), the name, the night or hours in bold, and one or two plain facts. Home shows a single line only when an event is days away.

### Shared Pictures
A meeting is 1080 by 1350: day, a very large hour, the place, the arc of that day with the sun where it will stand, and the 3D place floating in that hour's sky. The daily Ankara picture uses the same sky and arc, with up to three sunny stretches and their places. Both end with the small pin and name.

### Map Discs
Places are discs from grey (weak) to the mode's saturated colour (strong), larger for the top three, whose names are shown. Over the map, sunlight pools, cloud shade, precipitation and wind come from live data.

### 3D Place
A round low-poly model about 500m around the place, cut from its real terrain, buildings, roads, coast and greenery, and lit by the real sun or moonlight. It has no background, so it floats in the page's sky. A loading sunrise precedes it, and a plain message replaces it when 3D is unavailable.

### Android Surfaces
The splash is the resting morning sky (#8fb6ea, #f6cfae, #ffbd7c), so opening never flashes white. The widget is one row high: the noon sky gradient with a 22dp radius, a small outlined sun, and navy text: the day with its hours and a place. The iPhone widget uses the morning sky gradient with a small sun.

## Do's and Don'ts

### Do:
- **Do** take every screen's ground from the computed sky, and check new screens at noon, dusk, night and overcast.
- **Do** answer with one place, one time window and one Go before showing alternatives.
- **Do** keep one primary action per screen; the filled pill otherwise marks only a selected state.
- **Do** draw time on the sun arc or the ribbon before reaching for figures.
- **Do** keep text at WCAG AA (4.5:1) and touch targets at 44px or more.
- **Do** give every movement a reduced-motion result that still shows the same information.
- **Do** test Arabic for mirrored layout and longer languages for wrapping.
- **Do** build scene geometry only from the real place.

### Don't:
- **Don't** add a light/dark switch or a fixed page background.
- **Don't** add "measured" or "forecast" labels, confidence warnings or explainer boxes. The estimate note belongs to the footer and terms.
- **Don't** build number walls: home has one line of facts and one line of weather.
- **Don't** invent figures, ratings, testimonials or user counts. Leave missing data out or show a dash.
- **Don't** put the home answer in a card or draw a border around the map.
- **Don't** use mode colours for text on the sky or as decoration.
- **Don't** use photo cards, campaign language, neon effects or grey table-heavy screens.
- **Don't** load fonts from another server.
