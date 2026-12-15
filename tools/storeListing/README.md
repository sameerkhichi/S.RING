# S.RING App Store Listing Kit

Everything you need to publish **S.RING** on the Apple App Store (and Google Play Store), including validated metadata copy, an automated CLI phone-screenshot builder, and an interactive browser Screenshot Studio.

---

## Folder Structure

```text
tools/storeListing/
├── listing.json            # Single source of truth for store copy & metadata
├── listing.md              # Copy-paste-ready App Store & Google Play sheet (auto-generated)
├── check-copy.mjs          # Character-limit & ASO hygiene validator
├── slides.json             # Template definitions, headers, subtext, colors, & export presets
├── render-template.mjs     # Shared HTML/CSS phone mockup & layout renderer
├── build-screenshots.mjs   # Headless Edge/Chrome CLI batch renderer (zero extra deps)
├── studio.html             # Interactive browser Screenshot Studio (drag & drop + PNG export)
├── inputs/                 # Drop your raw phone screenshots here
└── output/                 # Generated store-ready PNGs & contact sheets
```

---

## 1. Store Copy (Description, Keywords, Promo Text)

- Edit [`listing.json`](./listing.json) whenever you want to tweak your App Name, Subtitle, Promotional Text, Keywords, Description, Release Notes, or App Review Notes.
- Run the validator to verify every Apple App Store & Google Play character limit and refresh [`listing.md`](./listing.md):

```bash
node tools/storeListing/check-copy.mjs
```

---

## 2. Building Promotional Phone Screenshots

You have **two ways** to generate screenshots:

### Option A — Automated CLI Builder (Best for batch-exporting all sizes)

1. Drop your raw app screenshots into `tools/storeListing/inputs/` using the filenames in `slides.json`:
   - `01-home.png` — Home screen (battery arc & ring logo)
   - `02-dashboard.png` — Vitals Dashboard
   - `03-sleep.png` — Sleep stages, score & debt
   - `04-resilience.png` — 14-day Resilience & Recovery
   - `05-history.png` — Month calendar & daily chart
   - `06-controls.png` — Ring sensor settings & alerts
   - `07-export.png` — Config, endpoint export & BLE debug info
2. Edit headers, subtext, accent colors, pills, or layouts in [`slides.json`](./slides.json).
   - Wrap any emphasized word in `{{double braces}}` in `headline` to give it the metallic accent gradient (e.g., `"Own Your {{Smart Ring}} Data."`).
3. Render PNGs at exact App Store / Google Play pixel dimensions:

```bash
# Default: iPhone 6.9" (1320x2868) + side-by-side contact sheet
node tools/storeListing/build-screenshots.mjs

# All device presets (iPhone 6.9", iPhone 6.5", Android 1080x1920) + Google Play 1024x500 Feature Graphic
node tools/storeListing/build-screenshots.mjs --all

# Render a single slide while iterating on copy
node tools/storeListing/build-screenshots.mjs --slide=01-home

# Also render the 1024x500 Google Play Feature Graphic
node tools/storeListing/build-screenshots.mjs --feature
```

### Option B — Interactive Browser Studio

Double-click [`studio.html`](./studio.html) in your browser:
- Drag and drop raw app screenshots directly onto any slide.
- Edit eyebrow, headline, subtext, pills, layout, and S.RING palette colors live.
- Export single or all PNGs at native store resolution (`1320×2868`, `1284×2778`, or `1080×1920`), or save your updated `slides.json`.

---

## Export Presets Included

| Preset | Resolution | Store Slot |
| --- | --- | --- |
| `ios-6.9` | `1320 × 2868` | Apple App Store — iPhone 6.9" (Primary required size) |
| `ios-6.5` | `1284 × 2778` | Apple App Store — iPhone 6.5" |
| `android-phone` | `1080 × 1920` | Google Play — Phone screenshots |
| Feature Graphic | `1024 × 500` | Google Play — Feature Graphic banner |
