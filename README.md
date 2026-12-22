<<<<<<< HEAD
# FumAlert

*The truth is up in the air.*

A static web map of satellite-detected thermal anomalies in Romania, focused on Bucharest, Ilfov, Sintești and Vidra. It uses real NASA FIRMS data, station measurements from the European Environment Agency, the Copernicus CAMS air model and the DWD ICON-EU weather model. It needs no server.

**Status:** Phases 1 to 3 of 6, and the wind part of Phase 4: the map, automatic updates, air quality, wind and an estimated smoke direction. A second fire source (LSA SAF), investigation tools and alerts are not built yet. See [DEVELOPMENT_PLAN.md](DEVELOPMENT_PLAN.md).

## Run it

You need Python 3.11 or newer. There is nothing to install, except for one optional package described below.

```sh
python3 serve.py
```

This opens the site in your browser and collects new fire data every 15 minutes while it runs. Stop it with Ctrl+C. Opening `index.html` as a file does not work, because browsers block data loading from `file://`.

## Update the fire data

`serve.py` does this on your computer and GitHub Actions does it online. To collect by hand:

```sh
python3 -m pipeline.collect_fires
```

Without a key this reads the 7-day files FIRMS publishes. With a free key it uses the FIRMS API, which also gives you history:

```sh
export FIRMS_MAP_KEY=your_key    # from https://firms.modaps.eosdis.nasa.gov/api/map_key/
python3 -m pipeline.collect_fires --start 2026-11-01 --end 2026-12-21
```

Never put the key in a file in this folder.

## Update the air quality and wind data

`serve.py` and GitHub Actions do this too. By hand:

```sh
python3 -m pipeline.collect_model          # model estimates, at most every 6 hours
python3 -m pipeline.collect_weather        # wind, at most every 3 hours, and wind at new detections
python3 -m pipeline.collect_measurements   # station measurements, at most once an hour
```

Measurements arrive in the Parquet format, which needs `pyarrow`. Without it, your computer keeps the measurements that are already stored. To collect them, run both `serve.py` and the collectors from an environment that has it:

```sh
python3 -m venv .venv
.venv/bin/pip install pyarrow
.venv/bin/python serve.py
```

On 22 December 2026 the newest Romanian measurements were from 23 November 2026. The map shows them as old. [DATA_SOURCES.md](DATA_SOURCES.md) explains this and the way to current values.

## Languages

Romanian is the main language and English is the second. `?lang=en` in the address opens the site in English. Texts are in two places:

- `index.html`: Romanian text, with the English next to it in `data-en` attributes. The longer pages have one `<article>` per language.
- `js/i18n.js`: texts made by JavaScript, as `[Romanian, English]` pairs. Romanian plurals need three forms: `one`, `few` and `other` (1 detecție, 2 detecții, 20 de detecții).

Area names in `js/config.js` and news notes in `data/reference/` hold both languages as `ro` and `en`.

## Add news reports

News matching is manual for now. Add a report to `data/reference/news.json` with its place, time and links, and the map matches it to detections by itself. Never include names, street addresses or other details of private individuals. Write `what`, `summary` and `cause` in both languages. Fill in `cause` only when the report states one, and name who said it in `cause_source`. Add the ids of the detections you checked to `searched_detections`, so the map can tell "nothing found" from "not searched yet".

Industrial sites that normally run hot go in `data/reference/heat_sites.json`.

## Publish on GitHub Pages

Steps 1 to 5 are needed. Step 6 is optional.

1. **Say who runs the site.** Fill in `name` and `email` under `OPERATOR` in `js/config.js`. Everyone will see them. `python3 -m pipeline.check_publish` tells you if something is missing. Nothing is published until this is done. [GDPR.md](GDPR.md) explains why.
2. **Check that `.github/workflows/` holds `update.yml` and `health.yml`.** If they are in a folder named `move-to-github-workflows` instead, move them:

   ```sh
   mkdir -p .github && mv move-to-github-workflows .github/workflows
   ```
3. **Push this folder** to a public repository whose default branch is `main`:

   ```sh
   git init -b main
   git add .
   git commit -m "FumAlert"
   git remote add origin https://github.com/<user>/<repository>.git
   git push -u origin main
   ```

   Use git, not drag and drop on the GitHub website, which can leave out the hidden `.github` folder. Commits show the email address from your git settings.
4. **Turn on Pages.** In the repository, open **Settings, Pages** and set **Source** to **GitHub Actions**, not "Deploy from a branch".
5. **Start the first run.** Open **Actions, Update and publish, Run workflow**. The run from step 3 fails if Pages was still off, and that is expected. When the run is green, the site is at `https://<user>.github.io/<repository>/`.
6. **Add history (optional).** Request a free [FIRMS MAP_KEY](https://firms.modaps.eosdis.nasa.gov/api/map_key/). Save it under **Settings, Secrets and variables, Actions** as `FIRMS_MAP_KEY`. Then use **Run workflow** with a first and last day.

After that, GitHub collects new data and publishes the site about every 15 minutes. GitHub may delay or skip runs. Satellites pass only a few times a day, so new detections do not appear every 15 minutes.

## If updates stop

- The map itself says when its data is old.
- The **Data health** workflow fails once a day when no data has arrived for 24 hours, and GitHub can email you about it.
- GitHub turns off schedules in public repositories after 60 days without activity. Open **Actions**, choose the workflow and select **Enable workflow**.

Collected data is kept on the `fire-data` branch, which GitHub Actions manages. Once that branch exists, the online site uses it and ignores `data/fires/`, `data/air/` and `data/weather/` on `main`.

## Privacy and GDPR

The public notice is the privacy page in `index.html`, in both languages. [GDPR.md](GDPR.md) holds the operator's tasks, the record of processing and the rules for news. Update both before adding any outside service, stored item or form.

## Test

```sh
python3 -m unittest              # parsing, geography, storage, collection, automation
node --test tests/*.test.mjs     # time, area and search filters (Node 20 or newer)
```

## Where things are

| Path | Contents |
|---|---|
| `index.html`, `css/`, `js/` | The site. Areas, colours and refresh times are in `js/config.js` |
| `serve.py` | Runs the site on your computer |
| `pipeline/` | Data collection and checks, Python standard library only |
| `.github/workflows/` | Automatic updates and the daily health check |
| `data/fires/` | Collected detections, one file per UTC month, and `index.json` |
| `data/air/` | Station measurements for 30 days, and model estimates |
| `data/weather/` | Modelled wind over Romania and at each detection |
| `data/reference/` | County boundaries, settlement and station lists, news reports and known hot sites |
| `vendor/`, `assets/` | Leaflet, Chart.js, fonts and icon, served locally |
| `tests/` | Tests. Their invented rows never reach `data/` |

More: [ARCHITECTURE.md](ARCHITECTURE.md), [DATA_SOURCES.md](DATA_SOURCES.md).

## Credits

NASA FIRMS and GIBS. European Environment Agency. Copernicus CAMS and Deutscher Wetterdienst through Open-Meteo (CC BY 4.0). OpenStreetMap contributors (ODbL). GeoNames (CC BY 4.0). Leaflet (BSD-2-Clause). Chart.js (MIT). IBM Plex Sans (OFL 1.1).
=======
# FumAlert.github.io
Storage  for the app
>>>>>>> 95bc1d8cb30a61f24ca3f45990b0f4d5cc76cfb6
