# FloodAlert BLR

A mobile app that warns Bengaluru commuters and residents about flood-prone spots before they get there.

Every monsoon, the same junctions, underpasses and low-lying layouts in Bengaluru flood: Silk Board, Bellandur ORR, KR Circle underpass, Yelahanka, Horamavu. FloodAlert BLR combines **live rainfall forecasts** with a **map of known flood-prone spots** to show where flooding is likely in the next few hours.

> Built with React Native (Expo SDK 58), TypeScript and Open-Meteo rainfall data.

<p align="center">
  <img src="docs/screenshots/map.jpg" width="200" alt="Map tab: 21 flood-prone spots across Bengaluru, all green on a dry day, with search bar and Report water button" />
  <img src="docs/screenshots/alerts.jpg" width="200" alt="Alerts tab during a simulated 25 mm/h storm: spots sorted by risk, most marked Severe" />
  <img src="docs/screenshots/route.jpg" width="200" alt="Route tab: My location to Bellandur, 3 flood-prone spots on the way, 2 reports of water" />
  <img src="docs/screenshots/simulate.jpg" width="200" alt="Simulate tab: storm presets, custom intensity and duration, result 3 High and 18 Severe" />
</p>
<p align="center"><sub>Map (live, dry day) · Alerts during a simulated storm · Route check · Storm simulator</sub></p>

## Features

- **Live risk map.** 21 flood-prone spots, coloured Low / Moderate / High / Severe from live rainfall. Tap a spot for details. A one-line **rain outlook** in the header says whether it is raining, when rain starts ("Dry now. Rain expected from about 4 PM"), or that the next 24 hours are dry, so a green map on a dry day reads as a real all-clear.
- **Alerts list.** Every spot sorted by risk, with distance from you. Pull to refresh.
- **Near me.** Jump the map to your location to see nearby spots.
- **Simulate a storm.** Pick a rain intensity and duration ("25 mm/h for 2 hours") and watch which spots turn red. It runs through the same risk engine as live data, so the app can be demoed on a dry day.
- **Community reports.** Tap **+ Report water**, choose ankle / knee / impassable, answer up to four one-tap questions (rising or falling? traffic moving? which vehicles pass? flooded here before?), add an optional note and photo. Reports are anonymous, appear on the map for everyone and expire after 4 hours. A fresh report **raises the risk level** of the nearby spot, so people on the ground feed the engine.
- **Confirmations instead of duplicates.** If someone already reported water within 100 m in the last 30 minutes, the app shows that report and offers **"Yes, I see this too"**. Confirmations count as people, not new dots. Nearby reports are drawn as one marker with a people count; reports marked rising, road closed or impassable show as **urgent**.
- **Search.** Type an area, road or junction. Known flood-prone spots match instantly; anything else is geocoded, pinned on the map, and summarised: nearest spots with their risk, and any water reported within 2 km.
- **Route check.** Enter where you're going (from your location or any place) and the app fetches the road route from OSRM, finds every flood-prone spot and active report within 300 m of it, gives a verdict ("Passes 2 flood-prone spots. Waterlogging likely: allow extra time"), draws the route on the map coloured by the worst risk, and lets you share it.
- **Saved places and flood alerts.** Save up to five places (home, office, a junction on your commute) from any spot or searched place. Turn on alerts and the phone checks live rainfall and reports about every 30 minutes, **even with the app closed**, and sends a notification when a saved place reaches High risk. A place's risk is the worst of the known spots within 2 km, raised by water reported at the place itself. It won't nag: a place alerts again only if it gets worse or after 6 hours. Everything runs on the phone, with no push server or account. **Check now** and **Test alert** buttons show it working on a dry day.
- **Share.** Every spot, report, searched place and route check has a Share button that opens the phone's share sheet with a plain-text summary and a Google Maps link, ready for WhatsApp or SMS.
- **Light and dark mode**, screen-reader labels, and a risk label shown next to every colour, so the app never relies on colour alone.

## Try it on Android

Download the latest APK from the [Releases page](https://github.com/hamsadwajd52-prog/floodalert-blr/releases/latest), open it on your phone and allow "install from this source" when asked. No account or sign-in is needed. Reports you file are shared with everyone else running the app.

## Run it

```bash
npm install
npx expo start
```

The map is [MapLibre](https://maplibre.org/) with free [OpenFreeMap](https://openfreemap.org/) vector tiles, so **no map API key, Google account or billing is needed**. MapLibre is native code that Expo Go does not ship, so the app runs in a *development build* instead of Expo Go:

```bash
npx expo run:android          # local build; needs Android Studio + a device or emulator
# or, with an Expo account and no local toolchain:
npx eas-cli build --profile development --platform android
```

Install the resulting APK once; after that `npx expo start` reloads your code into it like Expo Go would. No other keys are needed for development: without a backend, reports are stored on the device only.

### Shared reports (optional, free)

1. Create a project at [supabase.com](https://supabase.com) (free tier is enough).
2. Open **SQL Editor → New query**, paste [`supabase/schema.sql`](supabase/schema.sql) and run it. It creates the `reports` and `report_confirmations` tables, the abuse-limit triggers, a public `report-photos` bucket and the access rules. The script is idempotent: re-run it after pulling an update.
3. Copy `.env.example` to `.env` and fill in the project URL and publishable key from **Project Settings → API Keys**.
4. Restart `npx expo start`. The report sheet now says "Reports are public".
5. Optional: Supabase pauses free projects after about a week without activity, which can happen in the dry season. [`.github/workflows/supabase-keepalive.yml`](.github/workflows/supabase-keepalive.yml) reads one row every three days to prevent that. Add `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` as repository secrets to turn it on.

| Command | What it does |
|---|---|
| `npm test` | Unit tests for the risk engine and data parsing (Node's built-in test runner) |
| `npm run typecheck` | TypeScript check |
| `npm run lint` | ESLint |

## How it works

```
Open-Meteo forecast API ──► open-meteo.ts ──► risk.ts ───┐
 (one request, 21 points)    parse + find "now"  score     ├──► reports.ts ──► FloodProvider ──► Map / Alerts / Simulate
Supabase (or AsyncStorage) ─► report-store.ts ───────────┘    combine        shared state,
 community reports            list / add (+ photo upload)     rain + reports  15-min / 1-min refresh
```

| Path | Purpose |
|---|---|
| `src/lib/risk.ts` | The risk engine. Pure TypeScript with no React Native imports, so it is unit-tested in plain Node. |
| `src/lib/open-meteo.ts` | Builds one batched request for every spot, validates the response and finds the current hour (IST). |
| `src/lib/reports.ts` | Report model: 4-hour expiry, "nearby" matching, and how a report raises a spot's risk. Pure, tested. |
| `src/lib/route.ts` | OSRM request/response, point-to-route distance, items along a route, verdict text. Pure, tested. |
| `src/lib/search.ts`, `src/lib/share.ts` | Spot matching, geocoder query biasing, and share-sheet text. Pure, tested. |
| `src/lib/map-geometry.ts` | Ground-true circles as GeoJSON polygons, route bounds, region-to-zoom conversion for the vector map. Pure, tested. |
| `src/components/flood-map.tsx` | The MapLibre map: risk circles and pins as GeoJSON layers, report clusters and the searched place as markers, route line. |
| `src/lib/questions.ts` | The one-tap questionnaire: questions, validation, human summaries. Pure, tested. |
| `src/lib/report-store.ts` | Two interchangeable stores: Supabase (shared) and AsyncStorage (device only). Content-hashed photo uploads. |
| `src/lib/device.ts` | Anonymous per-install id and local marks (my reports, my confirmations). |
| `supabase/schema.sql` | Table, storage bucket and row-level-security policies. Reports are insert-only from the app. |
| `src/data/flood-spots.ts` | Curated list of flood-prone spots with a vulnerability rating (1–3). |
| `src/lib/watch.ts` | Saved-place risk, when to alert (threshold, 6-hour cooldown, escalation), alert text. Pure, tested. |
| `src/lib/flood-watch.ts` | The background check: storage, notification channel and permission, WorkManager task registration. |
| `index.ts`, `src/background/` | Custom entry point that defines the background task before Expo Router loads, so headless launches can run it. |
| `src/state/flood-context.tsx` | App state: live vs simulation mode, data loading, user location, sorted results. |
| `src/app/` | Screens (Expo Router): `index` (map), `alerts`, `route`, `simulate`. |

### The risk model

A deliberately simple, explainable rule of thumb, **not** a hydrological model:

```
score = (rain in last 3 h + rain forecast for next 3 h) × vulnerability factor
```

| Vulnerability | Factor | | Score (mm) | Level |
|---|---|---|---|---|
| 1 – occasional | ×0.7 | | < 10 | Low |
| 2 – recurring | ×1.0 | | 10–25 | Moderate |
| 3 – chronic | ×1.4 | | 25–50 | High |
| | | | ≥ 50 | Severe |

An intense burst (≥ 25 mm in one hour, after adjusting for vulnerability) raises the level by one step. Drains cope with steady rain far better than with a short cloudburst.

**Reports set a floor.** An active report within 800 m of a spot means the level cannot drop below: ankle-deep → Moderate, knee-deep → High, impassable → Severe. Rainfall can raise the level further but never lowers it below the floor while the report is live. An eyewitness beats a weather model; see the next section for why that matters here.

## A data problem I found (and why the app has a simulator)

I first planned a "replay past floods" mode using Open-Meteo's historical data. Before building it, I checked whether the data actually captured those floods:

| Event | Location | Model total (best of 5 models) | Model peak hour (best of 5) | What happened |
|---|---|---|---|---|
| 4–5 Sep 2022 | Bellandur | 27.5 mm | 8.5 mm | Severe flooding, boats deployed |
| 21–22 Oct 2024 | Yelahanka | 38.9 mm | 7.5 mm | Apartment complexes marooned |
| 18–19 May 2025 | Horamavu | 61.4 mm | 12.2 mm | Severe flooding |

Local rain-gauge readings reported for these events were around 100 mm or more (verify exact figures against KSNDMC/IMD reports before citing them). Global weather models run on grids several kilometres wide, and they **smooth out the small, intense convective storms** that cause Bengaluru's flash floods. A replay built on this data would show "Low" or "Moderate" during the city's worst floods. That would be misleading, so I didn't build it.

What this means:
1. **Live mode will tend to under-warn** during sudden cloudbursts. The app says so, and treats its output as guidance, not an official forecast.
2. **The simulator** replaced replay, so the app can be demonstrated with honest "what if" inputs.
3. **Crowdsourced reports** matter: people on the ground see flooding before any model does. That is why a report overrides the forecast rather than merely adding to it.

## Limitations

- Spot coordinates are approximate (hand-compiled from news coverage) and the list is not exhaustive. Cross-check against the city corporation's official list of vulnerable spots.
- Risk thresholds are heuristic and not calibrated against observed flooding.
- Reports are anonymous and unmoderated. Abuse limits live in the database, not the app: one report per device per 10 minutes, 10 per day, 30 confirmations per day, no confirming your own report, and clients cannot set ids or timestamps. Device ids are random UUIDs that are never served to other clients. Photos are stored under their content hash, so a re-uploaded image costs nothing. There is still no human moderation.
- Background alerts run when the operating system allows. Android runs the check at most every 15–30 minutes and only with a network connection; battery savers on some phones (see [dontkillmyapp.com](https://dontkillmyapp.com)) delay it further or stop it when the app is swiped away. A server-side push would be more reliable, at the cost of storing users' places.
- Not an official warning service. Always follow advice from the authorities.

## Roadmap

- [x] Crowdsourced "waterlogged here" reports with photo and depth, expiring after 4 hours
- [x] Rate limiting, confirmations and duplicate handling on reports
- [ ] A "this is wrong" flag and crowd-sourced promotion of new flood-prone spots from "flooded here before" answers
- [x] Route check: "does my commute pass a flooded spot?"
- [x] Notifications when a saved place reaches High risk (on-device background check, no push server)
- [ ] Calibrate thresholds against observed rain-gauge data
- [x] Key-free map (MapLibre + OpenFreeMap) so release builds need no Google Maps billing account
- [x] Downloadable Android APK built with EAS ([v1.0.0](https://github.com/hamsadwajd52-prog/floodalert-blr/releases/tag/v1.0.0))

## Credits

- Rainfall data: [Open-Meteo.com](https://open-meteo.com/) (CC BY 4.0)
- Routing: [OSRM](https://project-osrm.org/) demo server on OpenStreetMap data (fine for a demo; a public release should self-host or use a paid provider)
- Maps: [MapLibre React Native](https://github.com/maplibre/maplibre-react-native) rendering [OpenFreeMap](https://openfreemap.org/) tiles (© [OpenMapTiles](https://openmaptiles.org/), data © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors)
- Backend: [Supabase](https://supabase.com/)
