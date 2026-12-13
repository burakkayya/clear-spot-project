# ClearSpot

Kışın en yakın güneşli ve rüzgardan korunaklı yeri, yazın en yakın berrak ve dalgasız koyu bulan, tamamen ücretsiz uygulama (kod adı; ad tek yerden değişir).

- `pipeline/` — Python veri hattı: ECMWF, EUMETSAT, Copernicus, OSM verisini işler, her 10 dakikada bölge skor dosyaları üretir.
- `packages/engine/` — Cihazda çalışan öneri motoru (TypeScript).
- `app/` — Angular + Capacitor: web sitesi, Android ve iOS.
- `infra/` — Docker Compose: işleme servisi, geri bildirim API'si, OSRM, Photon.
- `docs/` — Tasarım, plan, yasal taslaklar, kalan işler.

Tasarım: [docs/superpowers/specs/2026-12-14-clearspot-design.md](docs/superpowers/specs/2026-12-14-clearspot-design.md)
