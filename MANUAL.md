# FumAlert manual

1. [Run it on your computer](#run-it-on-your-computer)
2. [Publish it on GitHub Pages](#publish-it-on-github-pages)
3. [Start the updates from Google](#start-the-updates-from-google)
4. [Keep it running](#keep-it-running)
5. [Change the content](#change-the-content)
6. [Read the map correctly](#read-the-map-correctly)
7. [Data sources](#data-sources)
8. [How it works](#how-it-works)
9. [Privacy and GDPR](#privacy-and-gdpr)
10. [Limits and next steps](#limits-and-next-steps)

## Run it on your computer

You need Python 3.11 or newer. Run this in the project folder:

```sh
python3 serve.py
```

It opens the site and collects new data every 15 minutes until you press Ctrl+C. Opening `index.html` as a file does not work, because browsers block data loading from `file://`.

`--no-browser` doesn't open the browser, `--no-collect` shows only the stored data, and `--port 8080` uses another port.

### Station measurements

They arrive in the Parquet format, which needs `pyarrow`. Without it, everything else works and the stored measurements stay as they are.

```sh
python3 -m venv .venv
.venv/bin/pip install pyarrow
.venv/bin/python serve.py
```

### Collect by hand

| Command | Collects | At most |
|---|---|---|
| `python3 -m pipeline.collect_fires` | Fire detections | Every run |
| `python3 -m pipeline.collect_measurements` | Station measurements, needs `pyarrow` | Hourly |
| `python3 -m pipeline.collect_model` | Modelled air quality | Every 6 hours |
| `python3 -m pipeline.collect_weather` | Wind, and wind at new detections | Every 3 hours |
| `python3 -m pipeline.collect_smoke_air` | Modelled air downwind and upwind of detections | Once per detection |
| `python3 -m pipeline.collect_places` | Localities of the last week's detections | Once per detection |
| `python3 -m pipeline.collect_geostationary` | Meteosat detections, needs an [account](#meteosat) | Each 10-minute file once |

### Older fire detections

Without a key, FIRMS gives the last 7 days. For history, request a free [FIRMS MAP_KEY](https://firms.modaps.eosdis.nasa.gov/api/map_key/):

```sh
export FIRMS_MAP_KEY=your_key
python3 -m pipeline.collect_fires --start 2026-11-01 --end 2026-11-30
```

Never write the key in a project file.

### Test

```sh
python3 -m unittest
node --test tests/*.test.mjs     # Node 20 or newer
```

Test rows are invented and never reach `data/`.

## Publish it on GitHub Pages

1. **Say who runs the site.** Fill in `name` and `email` under `OPERATOR` in `js/config.js`. Both are public. [Privacy and GDPR](#privacy-and-gdpr) explains why they are needed. To check:

   ```sh
   python3 -m pipeline.check_publish
   ```
2. **Push the project** to a public repository. The hidden `.github/workflows` folder must be included. Commits show the email address from your git settings, and GitHub offers a private `noreply` address for this.
3. **Set the Pages source.** In **Settings > Pages**, set **Source** to **GitHub Actions**. With "Deploy from a branch", GitHub publishes the files as they are: the data does not update and the operator check is skipped.
4. **Start the first run.** Open **Actions > Update and publish > Run workflow**. When it is green, the run's page shows the site address. A run started by a push fails until steps 1 and 3 are done, and its "Check the setup" step says what is missing.
5. **Add history (optional).** Save a FIRMS key as `FIRMS_MAP_KEY` under **Settings > Secrets and variables > Actions**. Then use **Run workflow** with a first and last day.
6. **Add Meteosat detections (optional).** They need a free account, described under [Meteosat](#meteosat).

From then on, GitHub should collect data and publish about every 30 minutes. It can delay or skip runs, and in December 2026 it started none for this repository. If the [list of scheduled runs](https://github.com/FumAlert/FumAlert.github.io/actions?query=event%3Aschedule) stays empty, [start the updates from Google](#start-the-updates-from-google). Satellites pass only a few times a day, so new detections do not appear at every run.

## Start the updates from Google

A free Google Apps Script asks GitHub to run **Update and publish** every 30 minutes, also while your computer is off.

1. [Create a GitHub token](https://github.com/settings/personal-access-tokens/new?name=FumAlert+updates&target_name=FumAlert&expires_in=366&actions=write). Under **Repository access**, choose only this repository. The one permission it needs is **Actions: Read and write**.
2. Open [script.google.com](https://script.google.com), create a project and paste this in place of what is there:

   ```js
   // Asks GitHub to update FumAlert every 30 minutes. The token is in the script properties.
   function start() {
     ScriptApp.getProjectTriggers().forEach((trigger) => ScriptApp.deleteTrigger(trigger));
     updateFumAlert();
     ScriptApp.newTrigger('updateFumAlert').timeBased().everyMinutes(30).create();
   }

   function updateFumAlert() {
     const token = PropertiesService.getScriptProperties().getProperty('GITHUB_TOKEN').trim();
     UrlFetchApp.fetch('https://api.github.com/repos/FumAlert/FumAlert.github.io/actions/workflows/update.yml/dispatches', {
       method: 'post',
       contentType: 'application/json',
       headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json' },
       payload: JSON.stringify({ ref: 'main' }),
     });
   }
   ```
3. In **Project Settings > Script Properties**, add `GITHUB_TOKEN` with the token as its value.
4. Back in the editor, choose the function `start`, press **Run** and allow access.

To stop, delete the trigger under **Triggers**. The token lets its holder start, cancel and delete runs of this repository, and nothing else, so keep it only there. It expires after a year at most, and Google emails you when the script fails.

## Keep it running

| Sign | What to do |
|---|---|
| The map says its data is old | Open **Actions** and read the latest run |
| The **Data health** workflow fails | No fire data has arrived for 24 hours. Check that FIRMS is up, then run **Update and publish** |
| Runs have stopped | GitHub turns off schedules in public repositories after 60 days without activity. Open **Actions**, choose the workflow and select **Enable workflow** |
| One source is marked as failed on the Data Sources page | The others keep working, and the collector tries again by itself |
| Meteosat shows "LSA SAF refused the account" | Check both secrets, and that the account's email address was confirmed |
| Open-Meteo answers HTTP 429 | The daily limit is counted per internet address, and GitHub's machines share theirs. The map keeps the last values until a later run succeeds |

Online, collected data lives on the `fire-data` branch, which GitHub Actions manages. Once that branch exists, the site uses it and ignores `data/fires/`, `data/air/`, `data/weather/`, `data/places/` and `data/geostationary/` on the main branch.

## Change the content

| To change | Edit |
|---|---|
| Operator, areas, colours, refresh times | `js/config.js` |
| Page text | `index.html`: Romanian as content, English in `data-en`. Longer pages have one `<article>` per language |
| Text made by JavaScript | `js/i18n.js`, as `[Romanian, English]` pairs |
| News reports | `data/reference/news.json` |
| News about a watched place, without a detection | `data/reference/area_news.json` |
| Industrial sites that normally run hot | `data/reference/heat_sites.json` |

Romanian is the main language, and `?lang=en` opens the site in English. Every text needs both. Romanian plurals need three forms: `one`, `few` and `other` (1 detecție, 2 detecții, 20 de detecții). Use ș and ț with a comma below.

### Add a news report

1. Add the report to `news.json` with its place, time and links. The map matches it to detections by itself.
2. Write `what`, `summary` and `cause` in both languages. Fill in `cause` only when the report states one, and name who said it in `cause_source`.
3. Add the ids of the detections you checked to `searched_detections`. The map then tells "nothing found" from "not searched yet".

Follow the [rules for news](#rules-for-news-and-places).

## Read the map correctly

**Detections.** Every marker is a satellite thermal anomaly. It can be a fire, an industrial site, a gas flare or a false detection. FumAlert never labels one as waste or tyre burning, and no code may assign a cause from fire power or repetition.

**Watched places.** Sintești and Vidra always have a status in the panel, also when nothing was detected there. Zero detections does not mean that nothing burned: satellites pass a few times a day and can miss small, short, smouldering or clouded fires. Each circle in `AREAS` (`js/config.js`) gets one.

**Localities.** The name is the locality that OpenStreetMap gives for the pixel centre, and the distance is measured to its centre. For detections older than a week when first collected, it is the nearest one in our own list, which lacks some small villages. A detection near a locality is not necessarily inside it.

**Meteosat.** Purple diamonds are detections from a satellite that sees Romania every 10 minutes. Each one joins the repeated detections of one pixel, at most an hour apart. They have their own count and layer, because one fire can appear both here and in NASA's data, and they get no smoke area, because the position is too coarse. The dashed circle of 1.5 km is our own estimate. The layer stays hidden until the source is connected.

**News.** A strong match is within 2 km and 2 hours of the reported fire, a possible one within 5 km and 12 hours. A match shows that the two fit together. It does not prove a cause.

**Measured and modelled.** Squares are stations. Shaded areas and arrows come from models. A model value never fills a gap in a measurement, and a high value near a detection does not prove that the fire caused it. A reading over 24 hours old becomes a hollow square.

**Areas possibly affected by smoke.** Each yellow area starts at a detection and shows how far air near the ground travels in one hour, 30° to each side of the modelled wind. The 30° is a chosen margin. The estimate ignores terrain, rain, the height of the smoke and changes in the wind. It does not show that there was smoke or that it reached a place. A detection gets no area when the wind was under 6 km/h, because light wind has no dependable direction, or when it lies at a known hot site such as a cement plant.

Selecting an area shows:

- **Localities** whose centre is inside it, from our own list, which lacks some small villages.
- **Measured air** at the nearest station inside the area and at the nearest one upwind, up to 50 km away: the mean of the 3 hours before and of the 3 hours after the detection. Any missing hour leaves the value out.
- **Modelled air** for the same hours, one hour of travel downwind and upwind. Model cells are about 11 km wide, so this shows the air of the region and not the smoke of a local fire.

A difference between before and after, or between inside and outside, does not prove that the fire caused it.

## Data sources

State of the sources in December 2026.

| Source | Kind | Access | Used for |
|---|---|---|---|
| [NASA FIRMS](https://firms.modaps.eosdis.nasa.gov/) | Observed | None. Free key for history | Fire detections |
| [EUMETSAT LSA SAF](https://lsa-saf.eumetsat.int/en/data/products/fire-products/mtfrp/) | Observed | Free account | Meteosat fire detections |
| [European Environment Agency](https://eeadmz1-downloads-webapp.azurewebsites.net/) | Measured | None | Station air quality |
| [Open-Meteo air quality](https://open-meteo.com/en/docs/air-quality-api), Copernicus CAMS | Modelled | None, non-commercial use | Air quality layer |
| [Open-Meteo weather](https://open-meteo.com/en/docs/dwd-api), DWD ICON-EU | Modelled | None, non-commercial use | Wind, temperature, humidity |
| [OpenStreetMap](https://www.openstreetmap.org/copyright), [NASA GIBS](https://www.earthdata.nasa.gov/gibs), [GeoNames](https://www.geonames.org/) | Reference | None | Map, satellite image, place names |
| [Global Energy Monitor](https://www.gem.wiki/) | Reference | None | Cement plant locations |

### NASA FIRMS

- **Satellites:** VIIRS on NOAA-20 and NOAA-21 (375 m pixels) and MODIS on Aqua (1 km). Suomi NPP [ended on 2 November 2026](https://www.earthdata.nasa.gov/news/blog/transitioning-from-suomi-npp-noaa-20-noaa-21-what-lance-users-need-know). Terra ended on 1 December 2026, and Aqua is expected to end in 2027, according to a [press report](https://techmeasured.com/science/nasa-terra-new-data-ends-december-1-modis-aster-users-what-to-switch-to) citing NASA.
- **Access:** public 7-day files for Europe without a key. The [Area API](https://firms.modaps.eosdis.nasa.gov/api/area/) with a key allows 5 days per request and 5,000 transactions per 10 minutes. Both are cut to Romania's borders.
- **Position:** the centre of the pixel, not of the fire.
- **Confidence:** low, nominal or high for VIIRS. MODIS gives 0 to 100%, shown as low under 30, nominal from 30 and high from 80. [Field descriptions](https://earthdata.nasa.gov/data/tools/firms/active-fire-data-attributes-modis-viirs).
- **Fire radiative power:** VIIRS often saturates, so its values are most reliable for small or weak fires.

### Meteosat

To connect it:

1. [Create a free account](https://mokey.lsasvcs.ipma.pt/auth/signup) and confirm the email address.
2. On GitHub, under **Settings > Secrets and variables > Actions**, save the username as `LSASAF_USERNAME` and the password as `LSASAF_PASSWORD`. Use a password you use nowhere else.
3. Run **Update and publish**. The Data Sources page then shows the state of the source.

On your own computer, set the same two names as environment variables before `python3 serve.py`.

- **Product:** [MTFRPPixel, LSA-509](https://lsa-saf.eumetsat.int/en/data/products/fire-products/mtfrp/), from Meteosat-12. It is a demonstration product, so it can change or stop. NASA FIRMS does not offer Meteosat data through its API.
- **Files:** one small CSV file every 10 minutes, published about 15 minutes later. Each run reads all files since the previous one, up to 24 hours back, and asks again for missing ones for 6 hours.
- **Format:** the column names come from two public programs that read this product ([1](https://github.com/janosbali/ha-lsa-saf), [2](https://github.com/vostpt/mtg-frp-processor)), and matched the first real files on 28 December 2026. If they change, the collector reports it and adds nothing.
- **Position:** pixels are 1 km below the satellite and about 1 × 2 km in Romania, by our estimate. High ground shifts the position further.
- **Terms:** CC BY 4.0, with credit to EUMETSAT LSA SAF. [Data access](https://lsa-saf.eumetsat.int/en/data/data-access/).
- **Password:** it is sent only to `datalsasaf.lsasvcs.ipma.pt`, and never written to a file or an error message.

### Station measurements

- **Kind:** hourly, up to date and not verified. Only `Validity` 1 and 2 are kept. Units are µg/m³, and mg/m³ for CO.
- **Gaps:** Romania's data can stop for weeks. In December 2026 the newest values were from 23 November 2026, while neighbouring countries were current. The collector keeps asking, and the map marks old values as old.
- **Time:** Romanian times are read as UTC+01, although the station list says UTC+02. The daily ozone cycle and the [euroaq package](https://github.com/openair-project/euroaq) both support this.
- **Station list:** coordinates and types as reported to the EEA for 2024, taken from the [EEAaq package](https://github.com/PaoloMaranzano/EEAaq_R). Stations RO0275A and RO0280A are not in it and do not appear on the map.
- **Colours:** the hourly bands of the [European Air Quality Index](https://airindex.eea.europa.eu/), which has none for CO.
- **Current official values:** the national network (RNMCA) has an [API for approved accounts](https://www.calitateaer.ro/public/webservice-page/), described [here](https://calitateaer.ro:8443/swagger-ui/index.html?configUrl=/api-docs/swagger-config). It is not connected, because every call needs a username and password. The account is free and is requested through the contact form on that site. Its terms allow republishing with a visible note: source RNMCA, obtained free of charge through the API, informative and unofficial, with the time of measurement and the scale used. Keep the credentials in GitHub Secrets, never in the page.

### Models

- **Terms:** CC BY 4.0, non-commercial, under 10,000 calls a day. [Terms](https://open-meteo.com/en/terms). The collectors use about 2,800 calls a day: 460 points every 6 hours for air quality and 116 points every 3 hours for wind, plus one to three calls per new detection.
- **Air quality:** cells of about 11 km, so a local fire does not appear as a local peak.
- **Wind:** cells of about 6.5 km, at 10 m above ground. Direction is where the wind comes **from**. Gusts are the highest of the preceding hour. The address used goes back 92 days, so older detections get no wind.

### Map services

- [OpenStreetMap tiles](https://operations.osmfoundation.org/policies/tiles/) need visible credit and forbid bulk download. Move to another provider if traffic becomes heavy.
- [Nominatim](https://operations.osmfoundation.org/policies/nominatim/) allows 1 request per second, no autocomplete and no bulk use. Visitors use it from the search box. The collector asks it for the locality of each new detection.

## How it works

```
NASA FIRMS ──> collect_fires.py ────────> data/fires/   ┐
EEA ─────────> collect_measurements.py ─> data/air/     ├─> GitHub Pages ──> browser (Leaflet, Chart.js)
Open-Meteo ──> collect_model.py ────────> data/air/     │
Open-Meteo ──> collect_weather.py ──────> data/weather/ │
Open-Meteo ──> collect_smoke_air.py ────> data/air/     │
Nominatim ───> collect_places.py ───────> data/places/  │
LSA SAF ─────> collect_geostationary.py > data/geostationary/ ┘
```

The browser reads static files only and never contacts FIRMS, LSA SAF, the EEA or Open-Meteo.

### Files

| Path | Contents |
|---|---|
| `index.html`, `css/`, `js/` | The site: plain ES modules, no build step |
| `js/filters.js`, `air.js`, `wind.js`, `smoke.js`, `context.js` | The rules, without page code |
| `js/consent.js` | The visitor's choice about the street map |
| `js/places.js`, `js/watch.js` | The locality of each detection, and the status of the watched places |
| `js/map.js`, `airmap.js`, `windmap.js`, `smokemap.js`, `meteosat.js` | The map layers |
| `pipeline/` | Collection and checks. Python standard library, plus `pyarrow` for measurements |
| `.github/workflows/` | `update.yml` collects and publishes, `health.yml` watches the data |
| `data/fires/` | One GeoJSON file per UTC month, and `index.json` with the state of each source |
| `data/air/` | `stations.json`, 30 days of `history/` per station, `model.json`, and the modelled air near detections per month |
| `data/weather/` | `wind.json`, and the wind at each detection per month |
| `data/places/` | The locality of each detection, per month |
| `data/geostationary/` | Meteosat detections per month, and `index.json` with the state of the source |
| `data/reference/` | County borders, place and station lists, news and hot sites |
| `vendor/`, `assets/` | Leaflet, Chart.js, fonts and icon, served locally |

### Rules the code keeps

- **Nothing is invented.** A row without a valid position, time or satellite is rejected. A missing value stays empty.
- **An error is not "no fires".** An answer in an unexpected format counts as a failure.
- **A failure never deletes data.** Stored values stay, and the error is recorded for that source.
- **Sources are independent.** One can fail without stopping the others or the site.
- **Keys and passwords stay secret.** They come from environment variables, and error messages leave them out.
- **Better data replaces provisional data.** Standard rows replace near real-time ones.
- **Border pixels are kept and flagged.** A pixel centre up to 1 km outside Romania gets `near_border`.
- **Every file states its kind:** `observed`, `measured` or `modelled`.

### Detection fields

| Field | Meaning |
|---|---|
| `id` | Hash of satellite, position and time |
| `acquired_at`, `retrieved_at` | Observation time and first collection time, UTC |
| `sensor`, `satellite` | For example `VIIRS`, `NOAA-20` |
| `confidence`, `confidence_pct` | `low`, `nominal`, `high` or `unknown`. The percentage exists for MODIS only |
| `frp_mw`, `brightness_k` | Fire radiative power in MW, brightness temperature in K |
| `scan_km`, `track_km` | Pixel size on the ground |
| `daynight`, `version`, `processing` | Pass type, FIRMS version, and `NRT`, `RT`, `URT` or `SP` |
| `county`, `near_border` | Added by FumAlert |

### Automation

`update.yml` is scheduled every 30 minutes, and also runs on each push to the default branch and by hand. It checks the setup, restores the collected data, runs each collector, saves, and deploys. Tests run on a push or manual run. Data is kept as a single commit on `fire-data`, so the main branch stays free of automatic commits. If that branch can't be read, the run stops, so older data never replaces newer data.

## Privacy and GDPR

Guidance for whoever runs the site, not legal advice. The public notice is the privacy page in `index.html`.

### Before publishing

1. Fill in the operator's name and a public email address. A separate mailbox is best.
2. Decide about a postal address. [Law 365/2002, art. 5](https://legeaz.net/legea-365-2002-comertului-electronic/articolul-5-furnizarea-serviciilor-societatii-informationale) asks online service providers for one. Whether it covers a free, non-commercial site is unclear. An organisation should show its registered office. A private person should ask a lawyer before publishing a home address.
3. Make sure you can keep the promises on the privacy page: answers within one month, and messages deleted 12 months after a conversation ends.

### What happens to personal data

| Data | Who receives it | When | Legal basis | Kept |
|---|---|---|---|---|
| IP address, browser data | GitHub (Pages) | Every visit | Legitimate interest, art. 6(1)(f) | By GitHub, period not stated |
| The same, site address, map area | OpenStreetMap Foundation and its CDN | Visitor chose the street map | Consent, art. 6(1)(a) | By OSMF: detailed usage 180 days, other logs "temporary" |
| The same, and the search text | OpenStreetMap Foundation (Nominatim) | Enter pressed with no local match | Legitimate interest, art. 6(1)(f) | By OSMF, as above |
| IP address, browser data, site address, map area | NASA (GIBS) | Satellite image layer chosen | Same | By NASA |
| Language and street map choices (`lang`, `streetMap`) | Nobody, they stay in the browser | Visitor makes the choice | Needed for a requested function, Law 506/2004 art. 4(6) | Until the visitor changes or clears them |
| Email address and message | The operator and its email provider | Someone writes | Legitimate interest, or legal duty for GDPR requests | 12 months after the conversation ends |

The site sets no cookies and has no server, so the operator holds no visitor data. The operator still chose to connect visitors to these services, so it must inform them and have a legal basis. With the operator's name and contact added, this table can serve as the record of processing (art. 30).

**Consent.** On the first visit, a prompt asks whether to show the street map. Nothing is requested from OpenStreetMap before a yes or after a no, and the rest of the site works either way. Both buttons look the same, and no answer counts as no. The choice can be changed on the privacy page or in the map's layer list. It stays in the visitor's browser, so the operator can show how the prompt works but holds no list of who agreed. The code is in `js/consent.js`.

**Legitimate interest.** The public can see satellite-detected fires on a working site, and Pages is the free host. Fonts, libraries, place search and data come from the site itself. NASA and Nominatim are contacted only after an action by the visitor, and the search box says so first. There is no profiling, advertising or tracking.

**No cookie banner** is needed: the site sets no cookies, and the two stored choices are needed for functions the visitor asked for. The prompt is about the street map only. **No impact assessment** (art. 35) or data protection officer is needed for the current functions. Look again before adding accounts, uploads, saved areas or notifications.

**Transfers outside the EU.**

- GitHub [states](https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement) that it is certified under the EU-US Data Privacy Framework. An [appeal against the framework](https://iapp.org/news/a/european-general-court-dismisses-latombe-challenge-upholds-eu-us-data-privacy-framework) is reported as pending, so check once a year.
- The UK is covered by an EU adequacy decision [until 27 December 2031](https://www.freeths.co.uk/insights-events/legal-articles/2026/european-commission-renews-uk-adequacy-decisions-until-27-december-2031/). Map tiles may come from servers elsewhere.
- NASA is outside the framework, which is the weakest point. Its layer loads only when chosen, and nothing depends on it if it has to be removed.

### Rules for news and places

- No names, street addresses, photos, phone numbers or health details of private individuals, even if the article has them.
- Place reports at the settlement, never at a house.
- Never write that a person or a community caused a fire. A stated cause needs a named source.
- Remove a link if the article has been withdrawn.

A detection in a small village can still point to a few homes. Treat a complaint about one seriously.

### When someone writes

1. Note the date. The answer is free and due within one month (art. 12).
2. Ask for proof of identity only if you truly need it.
3. For an objection or removal, hide the item first if harm is plausible, then decide. Record the decision and the reason.
4. For visitor logs, explain that you hold none, and point to GitHub, OSMF and NASA.
5. Removed items stay in the git history of a public repository. If one contained personal data, clean the history too.

If personal data is leaked or published by mistake, write down what happened. If people are at risk, report it to [ANSPDCP](https://www.dataprotection.ro/) within 72 hours (art. 33), and tell them if the risk is high (art. 34).

### When to update the privacy page

Before adding any outside host, stored item, form, statistic or notification, update the page in both languages and this section. A test fails when the list of allowed hosts changes, as a reminder.

## Limits and next steps

- Scheduled runs can be late, and satellites pass a few times a day. This is not a real-time service.
- Small waste fires are often too weak or too short to be detected.
- Models can't show the plume of a single small fire.
- Open-Meteo is free for non-commercial use only, so the site can't carry adverts or subscriptions.

| Planned | Needs |
|---|---|
| CAMS aerosol layer | Nothing |
| Dashboard, investigation by radius, repeated detections, PDF and CSV reports | Nothing |
| Areas of interest and notifications | A new privacy review. Alerts while the site is closed need a push service |
