---
name: ClearSpot
description: The nearest good hour, drawn as light on a warm cream map.
colors:
  ground: "#f6f0e3"
  ground-2: "#eee4cf"
  card: "#fffbf2"
  line: "#ded2b9"
  track: "#e6dccb"
  ink: "#2a241c"
  ink-2: "#5c5344"
  ink-3: "#7a705f"
  sun: "#f2b90f"
  sun-hover: "#e6ad06"
  sun-soft: "#fbe7a6"
  sun-deep: "#8f6600"
  sea: "#12918c"
  sea-soft: "#bfe6e2"
  sea-deep: "#0b6764"
  sand: "#e9d7ae"
  olive: "#a7b386"
  cloud: "#b8afa0"
  night: "#1e2942"
  night-ink: "#f4efe2"
  danger: "#a93c29"
  warn: "#a86509"
  warn-bg: "#f6e2bd"
  warn-ink: "#6a4500"
  ok: "#2e7a4d"
  focus: "#0b6764"
  map-bg: "#f3ecdc"
  map-water: "#bfe3df"
typography:
  display:
    fontFamily: "Bitter, 'Noto Serif', Georgia, 'Times New Roman', serif"
    fontSize: "1.728rem"
    fontWeight: 700
    lineHeight: 1.15
    letterSpacing: "-0.01em"
  title:
    fontFamily: "Bitter, 'Noto Serif', Georgia, 'Times New Roman', serif"
    fontSize: "1.2rem"
    fontWeight: 600
    lineHeight: 1.15
    letterSpacing: "-0.01em"
  site-hero:
    fontFamily: "Bitter, 'Noto Serif', Georgia, 'Times New Roman', serif"
    fontSize: "clamp(1.9rem, 5vw, 2.8rem)"
    fontWeight: 700
    lineHeight: 1.15
    letterSpacing: "-0.01em"
  body:
    fontFamily: "system-ui, -apple-system, 'Segoe UI', Roboto, 'Noto Sans', 'Noto Sans Arabic', 'PingFang SC', 'Microsoft YaHei', sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.45
  label:
    fontFamily: "system-ui, -apple-system, 'Segoe UI', Roboto, 'Noto Sans', 'Noto Sans Arabic', 'PingFang SC', 'Microsoft YaHei', sans-serif"
    fontSize: "0.875rem"
    fontWeight: 600
    lineHeight: 1.45
  fine:
    fontFamily: "system-ui, -apple-system, 'Segoe UI', Roboto, 'Noto Sans', 'Noto Sans Arabic', 'PingFang SC', 'Microsoft YaHei', sans-serif"
    fontSize: "0.75rem"
    fontWeight: 400
    lineHeight: 1.45
rounded:
  ribbon: "4px"
  note: "8px"
  ctl: "10px"
  sheet: "14px"
  pill: "999px"
spacing:
  gap-1: "4px"
  gap-2: "8px"
  gap-3: "12px"
  gap-4: "16px"
  gap-5: "24px"
  gap-6: "32px"
components:
  button-go:
    backgroundColor: "{colors.sun}"
    textColor: "{colors.ink}"
    rounded: "{rounded.ctl}"
    typography: "{typography.body}"
    height: "48px"
  button-go-sea:
    backgroundColor: "{colors.sea-deep}"
    textColor: "#ffffff"
    rounded: "{rounded.ctl}"
    height: "48px"
  button-go-night:
    backgroundColor: "{colors.night}"
    textColor: "{colors.night-ink}"
    rounded: "{rounded.ctl}"
    height: "48px"
  button-primary:
    backgroundColor: "{colors.sun}"
    textColor: "{colors.ink}"
    rounded: "{rounded.ctl}"
    padding: "0 16px"
    height: "44px"
  button-primary-hover:
    backgroundColor: "{colors.sun-hover}"
  button-outline:
    backgroundColor: "transparent"
    textColor: "{colors.ink}"
    rounded: "{rounded.ctl}"
    padding: "0 16px"
    height: "44px"
  button-outline-hover:
    backgroundColor: "{colors.ground-2}"
  button-outline-on:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.card}"
  search-pill:
    backgroundColor: "{colors.card}"
    textColor: "{colors.ink-2}"
    rounded: "{rounded.pill}"
    padding: "0 16px"
    height: "48px"
  round-button:
    backgroundColor: "{colors.card}"
    textColor: "{colors.ink}"
    rounded: "{rounded.pill}"
    size: "46px"
  mode-switch:
    backgroundColor: "{colors.card}"
    rounded: "{rounded.pill}"
    padding: "3px"
  mode-switch-item:
    textColor: "{colors.ink-2}"
    typography: "{typography.label}"
    rounded: "{rounded.pill}"
    padding: "8px 14px"
    height: "40px"
  mode-switch-item-sun:
    backgroundColor: "{colors.sun}"
    textColor: "{colors.ink}"
  mode-switch-item-sea:
    backgroundColor: "{colors.sea}"
    textColor: "#ffffff"
  mode-switch-item-night:
    backgroundColor: "{colors.night}"
    textColor: "{colors.night-ink}"
  sheet:
    backgroundColor: "{colors.card}"
    rounded: "{rounded.sheet}"
    padding: "8px 20px 16px"
  card:
    backgroundColor: "{colors.card}"
    rounded: "{rounded.sheet}"
    padding: "16px"
  chip:
    backgroundColor: "{colors.sun-soft}"
    textColor: "{colors.ink}"
    typography: "{typography.label}"
    rounded: "{rounded.pill}"
    padding: "1px 8px"
  note:
    backgroundColor: "{colors.ground}"
    textColor: "{colors.ink-2}"
    rounded: "{rounded.note}"
    padding: "6px 10px"
  note-warn:
    backgroundColor: "{colors.warn-bg}"
    textColor: "{colors.warn-ink}"
  field:
    backgroundColor: "{colors.card}"
    textColor: "{colors.ink}"
    rounded: "{rounded.ctl}"
    padding: "0 12px"
    height: "44px"
  light-ribbon-cell:
    backgroundColor: "{colors.sun}"
    rounded: "{rounded.ribbon}"
    height: "14px"
---

# Design System: ClearSpot

## Overview

**Creative North Star: "Light on Limestone"**

ClearSpot answers one question, where the good hour is right now, and draws the answer as light on a warm cream map. The ground is limestone and paper, the ink is a warm brown-black, and the only saturated colours are the three things the product measures: sun yellow for sunlight, Aegean turquoise for sea clarity, and a deep evening blue for clear night sky. Colour therefore always means data or the single action that follows from it; it is never decoration.

The home screen is a full-bleed map with one sheet carrying one place, one time window and one Go. Everything else (search, saved places, settings, alternatives) is quiet chrome in the same cream card material. Bitter, a slab serif, speaks the headline and the place name in a friendly, unhurried voice; every number, label and control is the device's own sans, so nine languages, Arabic RTL and Chinese all read natively. The public SEO pages reuse this exact world in a reading layout rather than inventing a marketing skin.

The system rejects the weather-app default (number walls, icon grids, charts), the booking-site photo card, and the cold grey tool look. Depth is soft daylight shadow on cream, never glass, never gradient text.

**Key Characteristics:**
- Cream limestone ground and card surfaces with warm brown ink; no greys, no pure white surfaces.
- Saturated colour is reserved for measured light: sun, sea, night, and the Go action in the active mode's colour.
- Slab-serif display (Bitter) for headlines and place names only; system sans for everything else.
- One signature device, the light ribbon, repeated as probability-filled discs on the map.
- Soft, warm-tinted daylight shadows; 14 px sheets, 10 px controls, pills for map-floating chrome.
- Mirrors fully in RTL: the sheet, ribbon, icons and map fit all follow the reading direction.

## Colors

A warm, low-contrast paper world with three saturated "light" hues, each bound to one mode.

### Primary
- **Sun Yellow** (#f2b90f): sunlight. Fills the Go button and the active Güneş segment, lights ribbon cells and sun discs on the map. Hover darkens to #e6ad06.
- **Sun Deep** (#8f6600): sun-coloured text on cream where yellow itself would fail contrast: the bare percentage on alternative rows, rank numerals on site pages.
- **Sun Soft** (#fbe7a6): quiet sun tint for chips ("Sisin üstünde") and text selection.

### Secondary
- **Aegean Turquoise** (#12918c): sea clarity. Active Deniz segment, sea ribbon cells and climate bars.
- **Sea Deep** (#0b6764): sea-mode Go button, links, the user's location dot, the focus ring, water labels on the map.
- **Sea Soft** (#bfe6e2): soft sea tint.

### Tertiary
- **Night Blue** (#1e2942): clear night sky. Active Gece segment, night Go button, night discs, with Night Ink (#f4efe2) as its text.

### Neutral
- **Limestone Ground** (#f6f0e3): page background and the base under every screen.
- **Ground 2** (#eee4cf): hover fill for round buttons and outline buttons.
- **Card Cream** (#fffbf2): sheets, cards, pills, search field.
- **Line** (#ded2b9): row dividers, field borders, the sheet grip.
- **Track** (#e6dccb): unlit ribbon cells and empty bar tracks.
- **Warm Ink** (#2a241c), **Ink 2** (#5c5344), **Ink 3** (#7a705f): text from primary to footnote.
- **Sand** (#e9d7ae), **Olive** (#a7b386), **Cloud** (#b8afa0): land-use and low-probability tones; Cloud is the zero end of the sun disc ramp.
- States: Danger (#a93c29), Warn (#a86509), OK (#2e7a4d); the stale-data note uses Warn Background (#f6e2bd) with Warn Ink (#6a4500).

### Named Rules
**The Colour Is Data Rule.** Sun, sea and night hues appear only where they encode measured light or the Go that acts on it. A yellow that does not mean sunshine is a bug.

**The Mode Owns the Accent Rule.** The active mode recolours the Go button, the ribbon and the discs together: Güneş is sun on ink, Deniz is sea-deep on white, Gece is night on night-ink. Never mix two mode hues in one sheet.

**The Cream Map Rule.** The base map is the same paper as the UI (background #f3ecdc, water #bfe3df, wood #d9dcbd, parks #d5dcb4, roads near-white #fffaf0/#fffdf7, motorways #f7dd94). Labels are Ink 2 haloed in Ground; water names Sea Deep haloed in water. No grey or dark base layer.

## Typography

**Display Font:** Bitter (bundled woff2, latin and latin-ext subsets, weights 400 to 700), falling back to Noto Serif and Georgia. A warm slab serif that sounds like a friend, not a forecast.
**Body and Label Font:** the platform system sans, with Noto Sans Arabic, PingFang SC and Microsoft YaHei in the stack so Arabic and Chinese use native faces.
**Map Labels:** bundled glyph stacks `cs-regular` and `cs-semibold` (Open Sans for Latin, Greek and Cyrillic plus Noto Sans Arabic, both OFL); CJK ideographs are drawn by the device font; Arabic shaping and bidi come from the bundled MapLibre RTL text plugin, loaded only when Arabic text appears.

The ramp is a 1.2 ratio on a 1rem base: 0.75, 0.875, 1, 1.2, 1.44, 1.728rem.

### Hierarchy
- **Display** (Bitter 700, 1.728rem, 1.15, -0.01em): the home headline ("Güneş 13 dk uzakta"), page titles, empty-state headlines.
- **Site Hero** (Bitter 700, clamp(1.9rem, 5vw, 2.8rem)): the one headline on SEO pages.
- **Title** (Bitter 600, 1.2rem): the recommended place name; card section titles use Bitter 700 at the same size.
- **Body** (system sans 400, 1rem, 1.45): facts line, list names, inputs. Prose on legal and site pages runs at 1.6 line height, max 68ch.
- **Label** (system sans 600, 0.875rem): mode segments, alternatives heading, chips, field labels; meta lines use the same size at 400 in Ink 2.
- **Fine** (system sans 400, 0.75rem, Ink 3): the footer note and hour ticks only.

### Named Rules
**The Serif Speaks, the Sans Measures Rule.** Bitter is for headlines and place names; every number, time, percentage and control is system sans with tabular numerals (`.num`, `time`).

**The Native Script Rule.** Arabic and Chinese headings drop negative tracking (letter-spacing 0); no script is ever forced through a Latin face.

## Layout

The home screen is a fixed full-bleed map with floating chrome.

- **Header (all widths):** one row, [search pill][saved][settings], with the Güneş / Deniz / Gece segmented control on its own row below, aligned to the reading start. This fits 360 px in ru, de, tr and ar. Inset 12 px from the sides and safe-area top; gap 8 px.
- **Phone sheet:** bottom sheet, card cream, top radius 14 px, up to 52dvh tall (deliberately more than the contract's ~42 % so Git stays above the fold), scrolling internally with contained overscroll. Padding 8px 20px plus safe-area bottom; 4 × 40 px grip.
- **Desktop (≥ 900 px):** the sheet becomes a 400 px floating panel, 16 px from the top and from the reading-start edge (left in LTR, right in RTL), full radius, max height 100dvh minus 32 px. The header moves beside it (starts at 432 px, width min(560 px, 100vw − 460 px)).
- **Map fit:** fits the user and the top three places. Phones: padding top 130, bottom 52 % of viewport height + 32 px, sides 40. Desktop: top 90, bottom 60, 460 on the sheet side and 60 on the other. Max zoom 13.5.
- **Secondary screens** (saved, settings, search, place, legal): `.page` on Ground with a 640 px centred column, 24 px gaps, round back button plus Display title.
- **Site pages:** a 760 px reading column, brand in Bitter on the left of a slim bar, a sun-pill "open map" link, language list and the estimate note in the footer.
- **Spacing:** 4, 8, 12, 16, 24, 32 px. Touch targets are at least 44 px (search and Go 48 px, round buttons 46 px, mode segments 40 px inside a 46 px pill).

## Elevation & Depth

Flat cream surfaces lifted by warm, brown-tinted daylight shadows; nothing is glass, nothing is blurred.

**Shadow Vocabulary:**
- **Sheet** (`0 1px 2px rgb(60 40 10 / 0.1), 0 8px 28px rgb(60 40 10 / 0.14)`): the home sheet and hovered site city tiles.
- **Small** (`0 1px 2px rgb(60 40 10 / 0.12), 0 3px 10px rgb(60 40 10 / 0.1)`): search pill, round buttons, mode switch, cards, back button.
- **Go glow** (`0 1px 0 rgb(0 0 0 / 0.08), 0 4px 14px rgb(170 120 0 / 0.25)`, hover 0 6px 18px at 0.32): the sun Go button; sea and night variants tint the glow with their own hue.

**The Daylight Shadow Rule.** Shadows are warm-tinted (rgb 60 40 10 or the mode hue), soft and blurred. No neutral black drop shadows, no hard offsets.

## Shapes

Gently rounded, never sharp: sheets and cards 14 px; buttons, fields and city tiles 10 px; notes 8 px; ribbon cells 4 px; everything floating over the map (search, round buttons, mode switch, chips) is a full pill or circle. Borders appear only as 1.5 px outlines on secondary buttons and fields, and 1 px Line dividers between list rows. Icons are a single 24 px stroke set (1.75 stroke, round caps) inlined as SVG; directional icons (back, navigation) mirror in RTL.

## Components

### Go Button
The one action. Full-width block, 48 px tall, 10 px radius, Bitter-free bold system sans, navigation icon leading. Sun mode: Sun Yellow on Warm Ink with the Go glow; Deniz: Sea Deep on white; Gece: Night on Night Ink. Hover deepens the glow; active nudges 1 px down. Opens the device's navigation app.

### Buttons (secondary screens)
`.btn`: 44 px, 10 px radius, 1.5 px Warm Ink outline, transparent fill, semibold; hover Ground 2; disabled 50 % opacity. `.btn.primary` is Sun Yellow (hover #e6ad06); `.btn.on` (saved state) inverts to ink on cream.

### Search Pill and Round Buttons
Card cream pill, 48 px, search icon plus a one-line placeholder in Ink 2 that ellipsises. Saved and settings are 46 px cream circles with Ink icons and the small shadow; hover Ground 2.

### Mode Switch
Segmented pill radiogroup on card cream with 3 px padding and 2 px gaps. Segments are icon plus label at 0.875rem semibold in Ink 2; the selected one fills with its mode colour (sun, sea, night). 180 ms colour transitions on the house ease.

### Bottom Sheet and Best Card
The signature container. Order is fixed: optional feedback question, optional notes, Display headline with travel minutes, place name (Title) with kind · travel range · access meta, the light ribbon, the window text, the facts line (bold probability, comfort, optional sun-soft chip), Go, then up to two alternative rows, the accuracy badge and the footer note.

### Light Ribbon
The signature move: the stay drawn as six 15-minute cells, 14 px tall, 3 px gaps, 4 px radius, each mixed in OKLab from Track toward the mode colour by its probability. The same encoding appears on the map as discs whose fill interpolates Cloud → pale → full hue by probability, with a blurred halo at 28 % of the value; top three discs are larger and named under the disc in `cs-semibold` 12 px. Runs in reading direction.

### Alternative Rows
Three-column grid: name (semibold, ellipsis), travel range (0.875rem Ink 2), and the value. The value is a bare percentage in Sun Deep (or the sea class line in Deniz), with no "ihtimal" word. Rows are at least 44 px and divided by 1 px Line.

### Notes, Chips and Feedback
Notes are 0.875rem Ink 2 on Ground at 8 px radius; the stale-data note uses the warn pair. Chips are sun-soft pills. The single feedback question sits in a Ground panel with two pill buttons bordered in Line (hover Ink).

### Cards, Rows and Fields (secondary screens and place view)
Cream cards with the small shadow, 16 px padding, 12 px internal gap, Title-size Bitter heading. Fields are 44 px with a 1.5 px Line border that turns Sea Deep on focus. Bars on the place and climate views are 8 to 10 px Track tracks filled sun or sea.

### Site Pages
The app world in reading form: ranked lists with Bitter rank numerals in Sun Deep, monthly climate bars in sun and sea, city tiles as cream cards, the language list and estimate note in a Fine-size footer.

## Do's and Don'ts

### Do:
- **Do** keep every surface on Limestone Ground (#f6f0e3) or Card Cream (#fffbf2) with Warm Ink (#2a241c) text.
- **Do** reserve Sun Yellow (#f2b90f), Aegean Turquoise (#12918c) and Night Blue (#1e2942) for measured light and the Go button of the active mode.
- **Do** use Sun Deep (#8f6600) when sun-coloured text sits on cream.
- **Do** set headlines and place names in Bitter, and every number in system sans with tabular numerals.
- **Do** keep the header as one row [search][saved][settings] with the mode switch below it, and the phone sheet capped at 52dvh so Go stays above the fold.
- **Do** place the desktop sheet on the reading-start side and give the map fit 460 px padding on that side.
- **Do** render map labels with the bundled `cs-regular` / `cs-semibold` stacks and the bundled RTL plugin; let the device draw CJK.
- **Do** show confidence as a bare percentage; keep "Bilgiler tahminidir" in the footer only.
- **Do** mirror layout, ribbon and directional icons in RTL.

### Don't:
- **Don't** build number walls, icon grids or charts on the home screen; one place, one window, one Go.
- **Don't** use photo cards, campaign language or crowded tiles on site pages; they reuse the app world in a reading layout.
- **Don't** introduce grey or cold neutrals, glass or backdrop blur, gradient text, or neutral-black drop shadows.
- **Don't** use Sun Yellow as text on cream or as decoration that does not mean sunshine.
- **Don't** add eyebrow labels or kickers above the headline; the headline opens the sheet.
- **Don't** add labels like "measured" or "forecast", confidence warnings or explainer boxes to screens.
- **Don't** load web map fonts from a remote glyph server or force Arabic and Chinese through a Latin face.
