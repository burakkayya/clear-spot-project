---
version: 1
slug: "app-src-app-features-home-home-page-ts"
primary_target: "app/src/app/features/home/home.page.ts"
related_targets: ["app/src/app/site/landing.page.ts", "app/src/app/features/place/place.page.ts"]
---

# Home (map-first) — ClearSpot app

Scope: app home screen (web + Android WebView), map with nearby places and the best recommendation card. Mode: Operate.
Audience: city worker on a grey winter day, holidaymaker each summer morning, outdoor people, foreign tourists (9 languages, RTL Arabic).
Job: see where the good light / clear sea is right now near me, how long it lasts after I arrive, and go.
Proof: live tile data (sun probability, sea class/clarity), travel minutes, the stay window. No invented claims.
Constraints: location never leaves the phone; "Bilgiler tahminidir" only in the footer; one feedback question; no ads; no weather-app number wall; no booking-site photo cards; no cold grey tool look. Replaced direction chosen by the user on 2026-12-22 (redesign): living sky, cinematic motion, new layout, full landing page.

## Direction contract

THESIS: The interface is the sky over you. Its colour is computed from the real sun elevation and cloud at the user's place, so opening the app already answers "how much light is left?". Refuses the cream map-app card and the dark neon "futuristic" dashboard.

OWN-WORLD: Real sky gradients (gold morning, blue noon, rose dusk, navy starred night, grey under cloud) as the only ground. Ink navy by day, near-white by night. One filled pill per screen. Yellow, green, turquoise, coral and periwinkle belong to the five modes and appear only as light on the arc, the discs and the chosen mode. Geologica, light at display size with the minutes bold. No cards on the home screen: the map melts into the sky.

STORY: The visitor sees their map with the light over it, reads "Güneş 13 dk uzakta" standing in the sky, sees the stay lit on today's real sun path, and presses Git. Choosing a place tilts the map and flies down into its 3D model, where dragging the sun moves the light and the whole page's sky.

FIRST VIEWPORT: Phone: map in the upper ~40 %, search and two round buttons on it, then the sky with headline, place, sun arc with times, one line of facts, weather, full-width Git; a five-mode dock in the thumb zone. Desktop: sky column at the reading start, map to the edge, dock centred over the map. Landing: headline left, live 3D Ölüdeniz right, the sun disc at its real position.

FORM: user pick "Canlı gökyüzü"; seed:12046010d7960788. Signature move: the sun arc, the day's true elevation curve with the stay lit on it; on the site, scrolling is that arc.

FINISH: "unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance"
