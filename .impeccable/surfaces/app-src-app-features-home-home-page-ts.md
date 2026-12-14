---
version: 1
slug: "app-src-app-features-home-home-page-ts"
primary_target: "app/src/app/features/home/home.page.ts"
related_targets: []
---

# Home (map-first) — ClearSpot app

Scope: app home screen (web + Android WebView), map with nearby places and the best recommendation card. Mode: Operate.
Audience: city worker on a grey winter day, holidaymaker each summer morning, outdoor people, foreign tourists (9 languages, RTL Arabic).
Job: see where the good light / clear sea is right now near me, how long it lasts after I arrive, and go.
Proof: live tile data (sun probability, sea class/clarity), travel minutes, the stay window. No invented claims.
Constraints: location never leaves the phone; "Bilgiler tahminidir" only in the footer; one feedback question; no ads; no weather-app number wall; no booking-site photo cards; no cold grey tool look.

## Direction contract

THESIS: The nearest good hour, drawn as light on a map. Refuses the weather-app default (grids of numbers, icons and charts) and answers with one place, one time window and one Go.

OWN-WORLD: Warm, calm Turkish outdoors. Cream limestone ground, warm ink text, sun yellow for sunlight and the primary action, Aegean turquoise for sea and clarity, sand for beaches, muted olive for parks. Slab-serif display (Bitter) for place names and the headline; system sans for every label, number and control. Soft daylight shadows, rounded 14 px sheets, no glass, no gradients on text.

STORY: The visitor sees sun discs (or sea drops) glowing on a cream map around their dot, reads "Güneş 18 dk uzakta" with the place and its light ribbon, trusts the percentage, taps Git and the navigation app opens; or taps a disc to open the place with its 3D scene.

FIRST VIEWPORT: Full-bleed map. Top: one search field and a three-way segmented control (Güneş / Deniz / Gece). Bottom sheet at ~42 % height on phones (left panel 400 px on desktop): serif headline with travel minutes, place name, the light ribbon for the stay window with start–end times, probability, one comfort or sea line, a full-width sun-yellow Git button, then two compact alternative rows; footer note at the sheet bottom. Signature move: the light ribbon, a horizontal strip of the stay in 15-minute cells lit sun-yellow by probability (turquoise depth for sea), reused on markers as discs filled to the probability.

FORM: pinned; seed: none (pinned) — "Sıcak ve sakin — krem zemin, güneş sarısı + deniz turkuazı vurgu, serif başlıklar; 'keyifli vakit' hissi." and "Harita + çevredeki yerler: Açılışta harita; güneşli/berrak yerler renkli işaretlerle, alt kartta en iyisi."

FINISH: "unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance"

## Open decisions
- Night mode visual treatment (deep blue map variant) is decided at Task 28.
