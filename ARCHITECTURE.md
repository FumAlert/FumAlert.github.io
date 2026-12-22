# Architecture

```
NASA FIRMS ──> collect_fires.py ────────> data/fires/   ┐
EEA ─────────> collect_measurements.py ─> data/air/     ├─> GitHub Pages ──> browser (Leaflet, Chart.js)
Open-Meteo ──> collect_model.py ────────> data/air/     │
Open-Meteo ──> collect_weather.py ──────> data/weather/ ┘
```

The browser reads static files only. Collection runs in GitHub Actions, or in `serve.py` on your own computer.

## Pipeline

| Module | Job |
|---|---|
| `firms.py` | Build FIRMS URLs, download with retries, parse and validate CSV |
| `geo.py` | Point in polygon, distances, county lookup |
| `store.py` | Merge detections and write files |
| `collect_fires.py` | Run each source separately and record its result |
| `collect_measurements.py` | Hourly station measurements from the EEA |
| `collect_model.py` | Modelled air quality for a grid of points |
| `collect_weather.py` | Modelled wind for a grid of points and for each detection |
| `open_meteo.py` | Requests, grid and stored state shared by both model collectors |
| `build_reference.py` | Rebuild county boundaries and settlement names (rarely needed) |
| `data_branch.sh` | Restore and save collected data on the `fire-data` branch |
| `check_fresh.py` | Fail when no data has arrived for 24 hours |
| `check_publish.py` | Stop publication while the operator's details are missing |

Rules the code enforces:

- **Nothing is invented.** A row without a valid position, time or satellite is rejected and counted. A missing FRP stays `null`.
- **An error is not "no fires".** FIRMS reports a bad key as plain text. Any answer without the expected CSV header is a failure.
- **A failure never deletes data.** Stored detections stay, and `index.json` records the error for that source.
- **The key never leaks.** Error messages leave out the request URL, which contains the key. A test checks the stored files.
- **Better data replaces provisional data.** Real-time rows go when near real-time rows cover them. Standard rows replace near real-time rows.
- **Border pixels are kept and flagged.** A pixel centre up to 1 km outside Romania gets `near_border: true`, because its footprint may reach inside.

## Data format

Each `data/fires/YYYY-MM.geojson` is a FeatureCollection. `metadata` holds the source, attribution, units and the evidence type, `observed`. Each feature has:

| Property | Meaning |
|---|---|
| `id` | Hash of satellite, position and time |
| `acquired_at`, `retrieved_at` | Observation time and first collection time, UTC |
| `sensor`, `satellite` | For example `VIIRS`, `NOAA-20` |
| `confidence`, `confidence_pct` | `low`, `nominal`, `high` or `unknown`. The percentage exists for MODIS only |
| `frp_mw`, `brightness_k` | Fire radiative power in MW, brightness temperature in K |
| `scan_km`, `track_km` | Actual pixel size on the ground |
| `daynight`, `version`, `processing` | Pass type, FIRMS version, and `NRT`, `RT`, `URT` or `SP` |
| `county`, `near_border` | Added by FumAlert |

`index.json` lists the monthly files and, for each source, its last attempt, last success, error and the periods it has covered. The map uses those periods to warn about gaps.

## Frontend

Plain ES modules, no build step. `filters.js` holds the pure, tested logic. `map.js`, `airmap.js` and `windmap.js` are the only modules that use Leaflet. `air.js` and `wind.js` hold the tested air quality and wind rules. `app.js` connects controls, data and map.

- Dates chosen by the user are Romanian calendar days. Stored times are UTC.
- Only the months a period needs are downloaded.
- Leaflet and fonts are local, and a content security policy limits outside requests to map tiles, NASA imagery and address search.
- Air quality files and Chart.js load only when someone turns on a layer or opens a chart. The browser never contacts the EEA or Open-Meteo.
- Suggestions come from the local settlement list. Nominatim is asked only when the user presses Enter and no settlement matches, because its policy forbids autocomplete.

## Air quality

| File | Contents |
|---|---|
| `data/air/stations.json` | `evidence: "measured"`, units, source state, and the latest value and time of each pollutant per station |
| `data/air/history/<station>.json` | Hourly series: `first_hour_end` in UTC, then one value per hour or `null`, for 30 days up to the newest measurement |
| `data/air/model.json` | `evidence: "modelled"`, hours, points and `values[pollutant][point][hour]`, 24 hours back and 24 ahead |

- **Measured and modelled never mix.** They have separate collectors, files, layers, shapes and labels. A model value never fills a gap in a measurement.
- **Old is shown as old.** A reading over 24 hours old becomes a hollow square, and its popup says that it does not show the air now. A model without the current hour is not drawn.
- **Empty answers change nothing.** When the EEA has no new data, the last values and their times stay.
- **Fewer requests.** The collectors skip a run when the last one was recent: an hour for the EEA, 6 hours for the model.

## Wind and smoke direction

| File | Contents |
|---|---|
| `data/weather/wind.json` | `evidence: "modelled"`, 116 points, 24 hours back and 24 ahead: speed, direction, gusts, temperature, humidity |
| `data/weather/detections-YYYY-MM.json` | The same five values for each detection id, at the full hour nearest to the detection |

- **Direction:** `from` is where the wind comes from. Arrows and smoke point the other way. A test covers this.
- **The smoke area** starts at the pixel centre and reaches as far as the air moves in one hour at the modelled speed, 30° to each side. The 30° is our choice and the constant is in `js/wind.js`. Below 6 km/h (Beaufort 1) nothing is drawn, because the direction is not dependable.
- **It is labelled "Estimated"** and the text says "if there was smoke". It never says that smoke reached a place.
- **Forecasts say so.** The hour selector covers the modelled layers only: now, or 3, 6 or 12 hours ahead. Stations always show measurements.
- **Once per detection.** The wind at a detection is asked for once and kept. Detections older than 90 days get none, because this Open-Meteo address goes back 92 days.

## News and known hot sites

`js/context.js` compares each detection with the reports in `news.json` and the sites in `heat_sites.json`. Its distance and time limits are constants at the top of the file. The map keeps four things apart: what the satellite observed, what a news report says, our interpretation, and an unknown cause. A match never changes the classification of a detection.

## Classification

Every record is a `satellite_thermal_anomaly`. The other classes in the brief (possible active fire, repeated thermal detection, suspected waste-burning location, ground-verified fire) arrive in Phase 5. The last two will need a person to supply evidence. No code may assign them from FRP or repetition.

## Automation

`.github/workflows/update.yml` runs about every 15 minutes, on each push to the default branch, and by hand. It checks the setup, restores the collected data, runs each collector separately, saves, and deploys the site as a Pages artifact. Tests run on a push or manual run, not on the schedule.

- **Data has its own branch.** Committing on `main` would add about 96 commits a day. `data_branch.sh` keeps one commit on `fire-data` and replaces it each time. If the branch can't be read, the run stops, so older data never overwrites newer data.
- **A FIRMS failure doesn't stop publication.** The site goes out with the stored data and says how old it is.
- **Unfinished setup is loud once.** A push or manual run fails and says what is missing. Scheduled runs only leave a note.
- **`health.yml` watches the data.** It fails once a day when the last successful collection is over 24 hours old.
- **The key** is given only to the collection step, as an environment variable from GitHub Secrets.

On your own computer, `serve.py` serves the files and runs the same collector every 15 minutes.
