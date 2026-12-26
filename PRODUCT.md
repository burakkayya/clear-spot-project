# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

Angular (standalone, signals) + Capacitor (Android, iOS) + MapLibre GL + three.js; SSR prerender for site pages. Python data pipeline. Chosen in the source plan (Angular + three.js + Capacitor WebView) and confirmed by the user.

## Users

In priority order (confirmed 2026-12-14):
1. **City worker** — on a grey winter weekday lunch break or weekend, wants the nearest sunny, wind-sheltered spot (walk or short drive). Pilot: Ankara, under winter inversion fog.
2. **Holidaymakers and families** — each summer morning asks "which cove today?": clearest, calmest, no foam. Pilot: Muğla coast.
3. **Outdoor enthusiasts** — runners, cyclists, snorkelers/freedivers, boat/kayak/SUP users, photographers, stargazers.
4. **Foreign tourists** — visiting Turkey, using the app in their own language (en, tr, ru, de, ar, fr, es, it, zh-Hans).

## Product Purpose

Answers three questions: in winter "where is the nearest sunny, wind-sheltered place?", in summer "where is the nearest clear, calm sea?", and in both "how much good time will I have once I get there?" Success is a recommendation that turns out right (measured nightly against satellite truth and by a single 👍👎) and a user who comes back on the next grey day or holiday morning.

## Positioning

Recommendations are computed for the moment you arrive (travel time + stay window), from 10-minute satellite cloud measurements and a cloud-motion nowcast rather than only a weather model; pedestrian wind shelter per spot; a daily sea-clarity score per cove; Turkey-specific winter inversion ("get above the fog"); a live low-poly 3D scene of the destination; completely free, Turkish-first, with a public accuracy record.

## Operating Context

Opened on demand on a phone outdoors or at a desk: grey winter days, weekend planning, each summer holiday morning, and weeks ahead while planning a trip (climate + flexibility). Saved places and plans bring users back via at most one notification per place per day. A companion website serves search traffic ("Ankara'da bugün güneş nerede", "Muğla'da bugün en berrak koylar") with the same data.

## Capabilities and Constraints

- Coverage: all of Turkey, every feature at every point; Ankara and Muğla are the tuning/validation pilots.
- First screen: map with nearby places colored by quality; bottom card with the best recommendation and "Go".
- Location never leaves the phone; recommendations are computed on device from downloaded tile files.
- Single feedback question only: "Was yesterday's suggestion right? 👍 👎". Besides it, two things are asked once each and never again: "Where do you spend most of your time?" at the first start, and whether to add the morning message or widget once a first place is kept.
- Home and work (kept only on the phone) give "today's best hour" near them; at most one morning message a day at a chosen time, silent without sun unless a sky event is due.
- Café, restaurant and bar terraces are suggested only when OpenStreetMap says they have outdoor seating, at most one among the first three places.
- Places nobody can enter (embassies, private gardens) are never suggested.
- Usage is known only as daily totals (opened today, days since the first start, platform); it can be switched off.
- "Information is a forecast" appears only in the footer and terms; no measured/forecast labels, confidence warnings, or explainer boxes on screens. Confidence is shown as a plain percentage.
- No health claims (no "treats depression", no "safe/clean sea"), no bacteria/hygiene content, no swim-safety language.
- No ads for now (deferred). No subscriptions, no paid tier.
- Hail is not shown. Rain/snow are regional, not per-terrace.
- Mandatory attributions screen (EUMETSAT, ECMWF, Copernicus Marine, Copernicus DEM, Sentinel, EMODnet, ERA5, VIIRS night lights, © OpenStreetMap contributors).
- Product name is a code name ("ClearSpot") and must be changeable from one constant.

## Brand Commitments

- Visual direction pinned by the user (2026-12-22, replaces the cream + serif look): "Canlı gökyüzü" — the interface takes its colour from the real sky at the user's place and time; cinematic motion that lightens on slow phones; modern, striking, slightly futuristic; readable outdoors.
- 3D scene pinned by the user: default low-poly with a low/limited color scale, but geometry must look exactly like the real place (real terrain, buildings, roads, coastline, water, green areas, real sun).
- Voice: cheerful, witty, informal "you" (sen / du / tu / tú / ты / 你; gender-neutral in Arabic). Short.
- Must not feel like: a weather app (number/chart/icon overload), a tourism/booking site (crowded photo cards, campaign language), or a cold technical tool (grey, table-heavy).

## Evidence on Hand

- Source plan PDF (roadmap, cost and revenue model, 13 Dec 2026).
- No real accuracy metrics yet (pending SARAH-3 access); no testimonials, press, user counts, or photography. Do not fabricate any of these. Place names and geometry come from OpenStreetMap.

## Product Principles

1. Answer the question, not the weather: one place, one time window, one "Go".
2. The system carries the accuracy burden (nightly satellite verification), not the user.
3. Private by construction: computation on the phone, server never knows who is where.
4. Honest about the horizon: minute windows only for the next hours, probabilities for days, trends for weeks.
5. Free and calm: no paywalls, no nagging, at most one notification per saved place per day.

## Accessibility & Inclusion

Nine languages including right-to-left Arabic; automatic by device language with manual override; WCAG AA contrast; 3D scene has quality profiles and a 2D fallback for low-end phones.
