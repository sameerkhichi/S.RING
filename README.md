<p align="center">
  <img src="./assets/logo-mark.png" alt="S.RING logo" width="120" />
</p>

<h1 align="center">S.RING</h1>

<p align="center">
  An open-source mobile app for collecting, organizing, and exporting health data from the Colmi R09 smart ring - built for everyday ease of use and power-user control.
</p>

---

S.RING connects directly to your smart ring over Bluetooth (BLE), pulls down your health data, processes it locally on your phone, and presents it in a clean, user-friendly interface. While the ring comes with a basic stock app, S.RING was built to offer better visuals, way more customization, full transparency into what is happening under the hood, and straightforward tools for technical users who want to send their own data to their own endpoints.

No accounts, no cloud lock-in, and no data collection - your readings stay on your phone unless you choose to export them.

## Supported Ring

- **Colmi R09** - S.RING is built around this ring and will also work with rebrands or off-brands that are the Colmi R09 under the hood. It has not been tested with other unencrypted smart rings.

> **Before you pair:**
> - Pair your ring directly inside **S.RING** rather than through your phone's Bluetooth settings.
> - These rings come with built-in gesture control (media remote) which can get pretty annoying. If you don't want it, **turn gesture control off in the QRing app before switching over to S.RING**.

---

## Everyday Tracking & Organized History

S.RING is designed to feel smooth and approachable from the moment you open it. The home screen gives you a live battery ring and sync status at a glance: **tap** the ring to jump into your vitals dashboard, or **press and hold** to sync on the spot.

### What You Can Track

- **Heart Rate:** Automatic background logging (as frequent as every 5 minutes) plus live, real-time BPM monitoring right from the dashboard.
- **Blood Oxygen (SpO2):** Hourly background readings and on-demand spot checks.
- **Body Temperature:** Logged every 30 minutes and on demand, displayed with clear zone indicators (Normal, Fever, and Hypothermia ranges).
- **Stress:** Ring-reported stress readings every 30 minutes plus manual checks, separating daytime stress from overnight readings with trend and distribution breakdowns.
- **Sleep:** Full night breakdowns showing sleep stages (Light, Deep, REM, Awake), sleep cycles, an estimated **Sleep Score** (age-adjusted if you add your birthday), and running **Sleep Debt** tracking (with a reset button whenever you want a fresh start).
- **Resilience & Recovery:** Calculated locally on your phone from your stress, heart rate, HRV, steps, and sleep over a rolling 14-day window, breaking down overall Resilience, Recovery, Stress Management, and Sleep Recovery.
- **Activity & Motion:** Daily steps, distance, and calories (with personalized BMR resting calories, active calories, and stride distance when you fill in your optional Body Profile), plus a live 3-axis **Accelerometer** view.

### Detailed, Organized History

- Every major metric opens into a clean **month-by-month calendar view**, making it easy to browse back through weeks or months and tap any day for detailed time-series charts, averages, peaks, and minimums.
- S.RING automatically merges and deduplicates readings locally on your phone, so you keep a continuous history well past the ring's own ~7-day onboard storage.
- Need to clean up bad readings or wipe a stretch of data? You can delete any specific date and time range from **Config → Saved history** without touching the rest of your data.

---

## Customizing Ring Settings & Alerts

Everything about how the ring samples and how the app notifies you can be tuned in **Settings**:

### Ring Sensor Controls
S.RING reads the stored settings straight off the ring and writes your changes back over Bluetooth:
- Toggle automatic background checks on or off individually for **Heart Rate**, **Blood Oxygen (SpO2)**, **Stress**, and **HRV**.
- Choose your **Heart Rate check interval** (`5`, `15`, `30`, or `60` minutes) - longer intervals stretch your ring's battery life. *(SpO2 and HRV run hourly, and Stress and Body Temperature run every 30 minutes as fixed by the ring itself.)*
- Toggle **Automatic Background Sync** so S.RING quietly syncs whenever your phone schedules background activity (just leave S.RING open in the background).

### Alerts & Notifications
- **Low Battery Alert:** Pick your own warning threshold with a slider anywhere from **5% to 50%**.
- **Activity Goal Notifications:** Set custom daily **step** and **calorie** goals from the dashboard and toggle notifications on or off when you hit them.
- **Background Wake Notifications:** Optionally get notified when background sync runs, with a choice of **Downloaded**, **Sent**, or **Either**.
- **Body Temperature Alerts:** Automatic alerts if a reading lands in fever or hypothermia territory.
- **Keep-Open Tip:** If auto-sync is enabled and you force-close the app, S.RING posts a quick reminder so background syncing doesn't silently stop.

---

## Built for Technical Users

S.RING was built with the idea that your biometric data should actually be accessible to you - whether you want to graph it in Grafana, feed it into Home Assistant, log it to a personal API, or send it to a port-forwarded microcontroller.

### Export Data to Any Endpoint (URLs, IPs, or APIs)
Configure any HTTP/HTTPS destination under **Config → Endpoint Settings** (a domain URL, a local or public IP address, or a custom REST API) with an optional **API key** sent via the `X-Api-Key` header.

- **Flexible payload formats** (configurable in **Config → Export**):
  - **Raw:** Plain JSON containing the ring's timestamped samples (heart rate, SpO2, body temperature, stress, HRV, steps, sleep stages & cycles, battery, etc.).
  - **Processed:** Daily averages, peaks, minimums, personalized calorie & stride math, stress summaries, sleep scores/debt, and 14-day resilience/recovery metrics.
  - **Both:** The full Raw payload with the `processed` object included alongside it.
- **Processed window:** Choose whether processed stats cover **Today**, **This week**, or **All** stored history.
- **Reliable outgoing queue:** If your endpoint is offline, S.RING queues waiting packets automatically and sends them oldest-first as soon as it can reconnect (or whenever you tap **Send waiting readings**). You can open **View waiting readings** to inspect the exact JSON of every queued packet or remove individual items. Memory-safe snapshot coalescing and queue caps keep background wakes stable without ever touching your saved phone history.

### Visible Debug Menus & Under-the-Hood Views
Instead of hiding internals away, S.RING keeps its diagnostic tools right out in the open for anyone who wants to see how things work:

- **Debug Screen** (accessible straight from the side menu):
  - Summary of the latest stored reading, sample counts, accelerometer readout, and any ring warnings.
  - Live sync status and last background wake timestamp/result.
  - Persistent, scrollable **BLE & sync debug log** showing connections, commands, timeouts, and uploads.
  - On diagnostic/TestFlight builds: live **Current RAM**, **Peak RAM**, memory warnings, local storage sizes (**History size** and **Queue size**), and previous crash/exit logs.
- **Visible BLE Services:** Discovered GATT service UUIDs for your paired ring are displayed right inside the Ring card on the **Config** screen.

---

## Privacy

Your optional **Body Profile** (height, weight, birthday, sex) is used purely on-device for local calculations (Mifflin-St Jeor resting energy / BMR, stride length, and age-adjusted sleep targets). Nothing is ever collected, tracked, or publicized. Your data never leaves your phone unless you explicitly set up your own export endpoint.

---

## Tech Stack & Running Locally

S.RING is built with **React Native**, **TypeScript**, and **Expo**, using `@sfourdrinier/react-native-ble-plx` for BLE scanning/communication and a reverse-engineered Colmi protocol implemented locally.

```bash
# Install dependencies
npm install

# Type-check the project
npm run typecheck

# Run the unit test suite
npm test

# Start the Expo dev server
npm start
```

> **Note:** Because S.RING relies on native Bluetooth (CoreBluetooth / Android BLE) and OS background tasks, running it on a physical device requires a native development build (e.g., via Expo Dev Client / EAS Build) rather than Expo Go.

---

## Technical Documentation

If you want the full breakdown of how S.RING works under the hood (including BLE service/characteristic UUIDs, iOS/Android background task scheduling, every formula used for calories, sleep score, and resilience, queue caps, and complete **Raw** and **Processed** JSON payload examples), check out [`docs/S-RING.txt`](./docs/S-RING.txt).

---

## Open Source & Contributing

S.RING is completely open source under the [MIT License](./LICENSE). Everything from the UI to the local BLE decoding, background sync logic, and health calculations is out in the open so you can read it, learn from it, fork it, or build your own version on top of it.

Contributions, bug reports, and feature ideas are always welcome:

- **Found a bug or have an idea?** Open an issue on the [Issues](https://github.com/sameerkhichi/S.RING/issues) page. If it's a ring/sync bug, including screenshots or lines from the **Debug** screen helps a ton.
- **Want to contribute code?** Fork the repo, create a branch for your changes, make sure `npm run typecheck` and `npm test` pass, and open a [Pull Request](https://github.com/sameerkhichi/S.RING/pulls).
- **Building your own build?** If you fork S.RING to compile your own iOS/Android build, you'll want to update the bundle identifier, package name, and Expo/EAS project settings in `app.json` to your own.

---

## Disclaimer

Smart rings and consumer wearables are **not medical devices**, and the scores, temperatures, calorie estimates, and resilience values calculated by S.RING are heuristic estimates only. Do not use any readings or alerts from this app in a medical context.

---

Thank you for checking out S.RING - if you use it or find it helpful, spread the word! It really helps me as a developer to grow and get exposure :)

Using S.RING or modifying it to add your own twist using anything from this repository is completely welcome - please just credit me (**Sameer Khichi**). Thank you!
