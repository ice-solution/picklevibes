---
version: 1
surface: home
mode: operate
world: league-navy-gold
pinned: true
---

# PickCourt visual world

Pinned by approved mobile mock + brand logo (2026-11). Homepage is an **Operate** booking surface: find vacancies fast; brand lives in navy / gold and the emblem wordmark.

## Mechanism

Alliance search: region → date → duration (1h / 2h) → gold CTA → KeeTa-style results. Activities and partner venues sit below as discovery, not marketing wallpaper.

## Palette

| Token | Role |
| --- | --- |
| `#0f1f3d` navy | Hero, selected chips, primary text CTAs |
| `#c9a227` gold | Wordmark “Court”, primary search CTA, accents |
| `#f8fafc` slate-50 | Page body |
| White | Search card, venue cards |

## Typography

Sporty italic wordmark (Pick navy / Court gold). UI sans for controls; no decorative display face required on this operate surface.

## First viewport (desktop)

Left: headline「一鍵搜尋…」+ sub「聯盟場地即時空缺 ・ 活動報名」. Right: white search card (region, date strip, 1h/2h, gold 搜尋空缺). Mobile stacks the same blocks.

## Constraints from PRODUCT

- Duration only **1h / 2h** (mock’s 1.5h is not shipped).
- Ratings / star UI stay hidden.
- Step B (start time / court type) expands after intent or search.

## Signature

Navy full-bleed search band + overlapping white control card + gold submit. Logo: circular emblem + PickCourt wordmark (`/images/pickcourt-logo.webp`).

## Venue listing (confirmed 2026-11-26)

- Cards show **areaLabel** (fallback district), never street address; address only on store detail.
- Hand-filled **displayListPrice** / **displayPromoPrice** (HK$/hr from).
- Fixed **featureTags** catalog (metro minutes exclusive; parking + play + gear); parking_nearby may link a map URL on detail.

## Store public `/:slug` (confirmed 2026-11-26)

Order: **Banner** → **galleryImages** strip → **court offer rows** (Trip.com-style left info + right price/book columns) → intro / facilities / policies.
