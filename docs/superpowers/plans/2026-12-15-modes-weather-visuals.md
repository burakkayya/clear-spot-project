# Modes, weather and living visuals — implementation plan

> Executed inline (superpowers:executing-plans), each behaviour test-first. Decisions come from the user's answers of 2026-12-15 (all questions asked up front as options).

**Goal:** Five modes (Güneş · Gölge · Deniz · Rüzgar · Gece), a short weather line, sunrise/sunset light–dark theme, a creative 2D light-and-weather layer, a richer 3D scene, and unreachable places kept with an honest label.

## Decisions (user)
- Modes in this order: Güneş · Gölge · Deniz · Rüzgar · Gece.
- Gölge: cool shade in hot hours (tree/building cover + feels-like); when it is not hot the card says so instead of recommending.
- Rüzgar: season-aware — cool weather → wind-sheltered places, hot weather → places with a pleasant breeze; the card says which.
- Weather: one line on the best card; a 5-hour strip on the place page.
- Theme: light from sunrise to sunset at the user's location, dark otherwise; no manual override.
- 2D: glowing light pools where it is sunny + soft drifting cloud shadows; light animated weather (rain streaks, snow, wind flow), static under reduced motion. Thinner roads.
- 3D: more oblique camera, wider plate; real shadows from buildings and terrain, sun shafts where sunny, wind flow bending around buildings + tree sway, sea motion and colour from wave class and clarity, rain/snow; always full effects.
- Unreachable by car: keep, label "yalnız yürüyerek" / "tekneyle", travel time estimated on foot.

## Tasks
1. Engine: `Mode` gains `shade` and `wind`; `weatherAt(live, lat, lon, t)`; shade/wind scoring and pass bars; unreachable kept with `reach: 'car'|'walk'|'boat'`.
2. Pipeline: spot `shade` (0–100 tree + building cover within 40 m); inland spots beyond 4 km from a road kept as walk; contract + schema.
3. App: 5-mode switch (compact at narrow widths), weather line + place strip, card copy for shade/wind/unreachable, i18n ×9.
4. Theme: `themeFor(now, lat, lon)` → `data-theme`, dark tokens, dark map style.
5. 2D map: thinner roads; WebGL custom layer for light pools, cloud shadows, rain, snow, wind flow.
6. 3D: camera/plate, sun shafts, building-aware wind, tree sway, data-driven sea, full quality.
7. Review captures (360/412/desktop, light/dark), tests, commit, push, morning video.
