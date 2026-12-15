# S.RING — App Store & Google Play Listing Copy

> Auto-generated from `tools/storeListing/listing.json` via `node tools/storeListing/check-copy.mjs`.
> Edit `listing.json` and re-run the script to verify limits and refresh this sheet.

## Character Budget Summary

| Field | Store | Length | Margin | Status |
| --- | --- | --- | --- | --- |
| App Name (iOS / Play) | iOS & Android | 29 / 30 | 1 left | PASS |
| Subtitle (iOS) | iOS | 30 / 30 | 0 left | PASS |
| Promotional Text (iOS) | iOS | 166 / 170 | 4 left | PASS |
| Keywords (iOS) | iOS | 99 / 100 | 1 left | PASS |
| Short Description (Play) | Android | 74 / 80 | 6 left | PASS |
| Full Description (iOS / Play) | iOS & Android | 3798 / 4000 | 202 left | PASS |
| What's New (iOS) | iOS | 452 / 4000 | 3548 left | PASS |

---

## Core Metadata

### App Name (`29/30`)
```text
S.RING - Smart Ring Companion
```

### Subtitle — iOS (`30/30`)
```text
Private Vitals, Sleep & Export
```

### Promotional Text — iOS (`166/170`)
*Can be updated in App Store Connect at any time without submitting a new binary.*
```text
Own your smart ring data. Track heart rate, SpO2, sleep, stress, temperature, and 14-day resilience locally on your phone — with zero accounts and custom JSON export.
```

### Keywords — iOS (`99/100`)
*Comma-separated with no spaces after commas; words already in App Name and Subtitle are intentionally omitted.*
```text
colmi,r09,biometrics,heart rate,spo2,hrv,stress,temperature,recovery,bluetooth,ble,tracker,json,api
```

### Short Description — Google Play (`74/80`)
```text
Open-source Colmi R09 smart ring tracker with local history & JSON export.
```

### Categories & Links
- **Primary Category:** Health & Fitness
- **Secondary Category:** Utilities
- **Support URL:** https://github.com/sameerkhichi/S.RING/issues
- **Marketing URL:** https://github.com/sameerkhichi/S.RING
- **Privacy Policy URL:** https://github.com/sameerkhichi/S.RING#privacy
- **Copyright:** 2026 Sameer Khichi

---

## Full Description (`3798/4000`)

```text
S.RING is a clean, open-source companion app for the Colmi R09 smart ring — built for effortless everyday health tracking and full power-user control.

No accounts. No subscriptions. No cloud lock-in. S.RING connects directly to your ring over Bluetooth (BLE), decodes and processes every reading locally on your phone, and keeps your biometric history strictly yours.

EVERYTHING YOUR RING MEASURES, ORGANIZED
- Live Battery & One-Tap Sync: See your ring's battery arc and sync status on the home screen. Tap the ring to open your vitals dashboard, or press and hold to sync on the spot.
- Heart Rate: Automatic background logging (every 5, 15, 30, or 60 minutes) plus live, real-time BPM monitoring.
- Blood Oxygen (SpO2): Hourly background checks and on-demand spot readings.
- Body Temperature: Logged every 30 minutes and on demand with clear Normal, Fever, and Hypothermia zones plus automatic alerts.
- Stress: Ring-reported 30-minute stress readings and manual checks, separating daytime and overnight trends with distribution breakdowns.
- Sleep Stages & Sleep Debt: Nightly breakdowns of Light, Deep, REM, and Awake stages, sleep cycles, age-adjusted Sleep Score, and running Sleep Debt with one-tap reset.
- 14-Day Resilience & Recovery: Computed on-device from stress, heart rate, HRV, steps, and sleep to summarize Resilience, Recovery, Stress Management, and Sleep Recovery.
- Activity & Live Motion: Daily steps, distance, and calories — with personalized BMR, active calories, and stride math via an optional Body Profile — plus a live 3-axis accelerometer view.

HISTORY THAT STAYS WITH YOU
- Browse every major metric in a month-by-month calendar and tap any day for time-series charts, averages, peaks, and lows.
- Automatic local deduplication preserves months of history far past your ring's ~7-day onboard memory.
- Delete any date and time window at will without touching the rest of your logs.

TUNE YOUR RING & ALERTS
- Read and write sensor schedules straight to the ring over Bluetooth: toggle automatic Heart Rate, SpO2, Stress, and HRV checks individually, and set your heart rate interval to balance detail and battery life.
- Turn on Automatic Background Sync so S.RING quietly keeps your readings fresh while open in the background.
- Customize your low-battery warning (5%–50%), daily step and calorie goal alerts, temperature alerts, and optional background wake notices.

BUILT FOR POWER USERS & SELF-HOSTERS
- Export to Any Endpoint: Automatically send readings to your own HTTP/HTTPS URL, local or public IP, REST API, Home Assistant, or Grafana pipeline — with optional X-Api-Key auth.
- Choose Raw JSON, Processed daily stats, or Both across Today, This Week, or All history.
- Reliable Offline Queue: Packets queue automatically if your server is offline, flush oldest-first on reconnect, and can be inspected or removed individually.
- Open Diagnostics: Inspect live sync status, discovered BLE GATT service UUIDs, and a scrollable connection log inside the Debug menu.

COMPATIBILITY & SETUP
- Built for the Colmi R09 smart ring (and hardware-identical Colmi R09 rebrands).
- Pair your ring inside S.RING rather than your phone's Bluetooth settings.
- Tip: To disable built-in ring gesture controls (media remote), turn gesture control off in the QRing app before switching to S.RING.

PRIVACY FIRST
Your optional Body Profile (height, weight, birthday, sex) stays strictly on-device for local calorie, stride, and sleep-target math. S.RING collects zero analytics and never sends data unless you configure your own export endpoint.

DISCLAIMER
Smart rings and consumer wearables are not medical devices. Readings, scores, temperatures, calorie estimates, and resilience values are informational estimates only and should not be used for medical decisions.
```

---

## What's New — Version 1.0.0 (`452/4000`)

```text
Initial release of S.RING for the Colmi R09 smart ring:
- Local Bluetooth (BLE) syncing with automatic background updates
- Heart rate, blood oxygen (SpO2), body temperature, stress, sleep stages, activity, and 14-day resilience tracking
- Month-by-month calendar history and detailed daily charts
- Full ring sensor controls, custom alerts, and raw/processed JSON export to your own endpoint
- Built-in Debug view and live 3-axis accelerometer readout
```

---

## App Review Notes (App Store Connect)

```text
S.RING is a local companion app for the Colmi R09 Bluetooth Low Energy (BLE) smart ring. No user account or sign-in is required.

Hardware notes:
- Without a physical Colmi R09 ring nearby, reviewers can still explore the Home screen, Vitals Dashboard, Settings, Config, Body Profile, Export Endpoint settings, Queue inspector, and Debug screen.
- Bluetooth (bluetooth-central) and background fetch/processing modes are used exclusively to connect to the user's paired Colmi R09 ring when nearby, download stored biometric logs (heart rate, SpO2, temperature, stress, HRV, sleep, steps, battery), and optionally deliver those readings to a user-configured HTTP/HTTPS endpoint.
- No data is collected by the developer; all processing happens locally on-device.
```

## App Privacy Nutrition Label Guidance

- **Data Collected:** None — Data Not Collected
- **Data Linked to You:** None
- **Data Used to Track You:** None
- **Notes:** Because all health metrics and optional Body Profile fields remain locally on the device (and any optional export goes solely to a server URL typed in by the user), S.RING qualifies for 'Data Not Collected' in App Store Connect Privacy Nutrition Labels.
