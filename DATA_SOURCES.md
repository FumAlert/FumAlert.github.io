# Data sources

Checked on 22 December 2026. "Tested" means FumAlert downloaded and parsed the data. "Documented" means only the provider's or another project's description was read, so test it before building on it.

| Source | Kind | Used now | Access | State |
|---|---|---|---|---|
| NASA FIRMS public files | Observed | Yes | None | Tested, 7-day files for all four streams |
| NASA FIRMS Area API | Observed | Optional | Free MAP_KEY | Documented |
| LSA SAF FRP-PIXEL | Observed | Phase 4 | Free account | Documented |
| EEA download service | Measured | Yes | None | Tested. No data for Romania after 23 November 2026 |
| RNMCA, calitateaer.ro | Measured | When approved | Account, manual approval | Documented. The only official source for current values |
| Open-Meteo air quality | Modelled | Yes | None, non-commercial | Tested, 460 points in Romania |
| Open-Meteo weather, DWD ICON-EU | Modelled | Yes | None, non-commercial | Tested, 116 points and all stored detections |
| CAMS Atmosphere Data Store | Modelled | Phase 4 | Account | Documented |

## NASA FIRMS

- **API:** `/api/area/csv/[MAP_KEY]/[SOURCE]/[west,south,east,north]/[DAY_RANGE]/[DATE]`. [Documentation](https://firms.modaps.eosdis.nasa.gov/api/area/).
- **Limits:** 1 to 5 days per request and 5,000 transactions per 10 minutes. Older examples that ask for 10 days are out of date.
- **Country endpoint:** NASA marks it as unavailable. FumAlert requests a rectangle and cuts it to Romania's borders.
- **Public files:** regional CSV files for 24 hours, 48 hours and 7 days, without a key. FumAlert uses the Europe 7-day files. The Suomi NPP file is now empty, which confirms that satellite's end.
- **Confidence:** VIIRS gives low, nominal or high. MODIS gives 0 to 100%. [Field descriptions](https://earthdata.nasa.gov/data/tools/firms/active-fire-data-attributes-modis-viirs).
- **Position:** the centre of the pixel, not of the fire.
- **FRP:** VIIRS often saturates, so its FRP is most reliable for small or weak fires.

### Satellites that stopped in 2026

| Satellite | Instrument | State |
|---|---|---|
| NOAA-20, NOAA-21 | VIIRS | Active, collected |
| Aqua | MODIS | Active, collected. A [press report](https://techmeasured.com/science/nasa-terra-new-data-ends-december-1-modis-aster-users-what-to-switch-to) citing NASA expects it to end in September 2027 |
| Suomi NPP | VIIRS | [Ended 2 November 2026](https://www.earthdata.nasa.gov/news/blog/transitioning-from-suomi-npp-noaa-20-noaa-21-what-lance-users-need-know). Used for history only |
| Terra | MODIS | Ended 1 December 2026, according to the same press report |

## EUMETSAT LSA SAF

[Fire products](https://lsa-saf.eumetsat.int/en/data/products/fire-products/), [data access](https://lsa-saf.eumetsat.int/en/data/data-access/).

| Product | Pixel | Frequency | State |
|---|---|---|---|
| MTG FRP-PIXEL (LSA-509) | 1 km | 10 minutes | Demonstration, may change |
| MSG FRP-PIXEL (LSA-502) | 3 km | 15 minutes | Operational |
| MSG FRP-GRID (LSA-503) | 5° | Hourly | Suspended |

- **Licence:** CC BY 4.0 with attribution, according to the data access page.
- **Access:** HTTP from `datalsasaf.lsasvcs.ipma.pt`. An existing [open-source integration](https://github.com/janosbali/ha-lsa-saf) reports that a free account is needed and that MTG detections come as a compressed CSV list.
- **Can it be used?** Yes. A GitHub Actions job can sign in with credentials from GitHub Secrets. The browser cannot.
- **Limits:** pixel sizes are given for the point below the satellite. Over Romania pixels are larger, so small waste fires will often be missed. The gain is frequency, not detail.

## Measured air quality

**EEA.** The [download service](https://eeadmz1-downloads-webapp.azurewebsites.net/content/documentation/How_To_Downloads.pdf) returns hourly station data as Parquet. `collect_measurements.py` posts to `/ParquetFile/dynamic` at `https://eeadmz1-downloads-api-appservice.azurewebsites.net/`, which needs no key.

- **Romania's data stopped on 23 November 2026.** On 22 December 2026 the newest hour for all six pollutants ended at 07:00 UTC that day, while Hungary, Bulgaria and Germany had data from the same day. We don't know why. The collector asks again every hour, and new data appears by itself.
- **Coverage:** in November about 50 sampling points for PM2.5, 165 for PM10, 148 for NO₂, 135 for SO₂, 125 for CO and 87 for O₃. Station B-25 stands in Sintești and measures PM2.5 and PM10.
- **Kind:** dataset 1, up to date and not verified. Only `Validity` 1 and 2 are kept. Faults have negative validity, often with the value -9900.
- **Time:** hourly times are read as UTC+01. The station list says UTC+02. We compared the daily ozone cycle with the CAMS model in June and October 2026, and Romania ran one hour ahead of countries that report in UTC. The [euroaq package](https://github.com/openair-project/euroaq) also documents UTC+01.
- **Units:** µg/m³, and mg/m³ for CO.
- **Station list:** coordinates and station types are the EEA's, as reported for 2024. The EEA's own server refused our request (HTTP 403), so the list was taken from the [EEAaq package](https://github.com/PaoloMaranzano/EEAaq_R). It is stored in `data/reference/air_stations.json`. Two stations that report data, RO0275A and RO0280A, are not in it and don't appear on the map.
- **Colours:** the [European Air Quality Index](https://airindex.eea.europa.eu/) bands for hourly values. The index has none for CO.

**RNMCA.** The national network has an API for [approved accounts](https://www.calitateaer.ro/public/webservice-page/). The request asks for a name, a CNP or company code, and a reason.
- An [English summary of the terms](https://github.com/HomeRiz/CalitateAer/blob/main/TERMS_AND_CONDITIONS.md) says the data may be republished, must be marked as RNMCA data that is informational and unofficial, and that credentials are personal. Read the official Romanian terms before accepting them.
- The public website could not be read by our tools, so we did not look for undocumented endpoints and will not use any.

## Open-Meteo

[Air quality](https://open-meteo.com/en/docs/air-quality-api), [terms](https://open-meteo.com/en/terms). CC BY 4.0, free for non-commercial use, under 10,000 calls a day.

- PM2.5, PM10, NO₂, SO₂, CO, ozone and aerosol optical depth come from CAMS **models**, never from stations. Cells are about 11 km for Europe and 45 km for the global model.
- `collect_model.py` asks for 460 points every 6 hours, about 1,840 calls a day, for 24 hours back and 24 ahead. CO is converted to mg/m³.
- One cell covers Sintești, Vidra and much more, so a local fire will not appear as a local peak.

**Wind, temperature and humidity.** `collect_weather.py` asks for the [DWD ICON-EU model](https://open-meteo.com/en/docs/dwd-api) by name, so the source is always the same one. Cells are about 6.5 km, with a new run every 3 hours.

- 116 points every 3 hours, about 930 calls a day, plus one call per new detection.
- Wind is for 10 m above ground, and a gust is the highest of the preceding hour.
- Open-Meteo's page does not say which way its wind direction points. We compared it with air pressure at six places in Europe on 21 December 2026, and it is the direction the wind comes **from**, as usual in meteorology.
- **Shared addresses:** the daily limit is counted per internet address. From our cloud machine, which shares one with others, many requests were refused with HTTP 429. GitHub's machines are shared as well, so this may happen there. The map then keeps the last values, and the collector tries again on the next run.

## Copernicus CAMS

[European forecasts](https://ads.atmosphere.copernicus.eu/datasets/cams-europe-air-quality-forecasts): hourly, 0.1° cells, 4 days ahead, updated daily, CC BY. It includes a separate "PM10, wildfires" variable, the closest product to a smoke forecast. It describes regional smoke, not a single small fire.

**Estimating smoke direction.** Wind at the time of a detection gives a likely direction and distance. It ignores plume height, terrain, rain and changing wind. The map shows it as "Estimated", as a widening sector and not a line. [ARCHITECTURE.md](ARCHITECTURE.md) has the rules.

## News reports and industrial sites

- **News:** searched by hand on 22 December 2026 for all 19 detections of 15 to 21 December. One had a matching report. News coverage is uneven, so no report does not mean no fire.
- **Cement plants:** exact plant coordinates from [Global Energy Monitor](https://www.gem.wiki/). 11 of the 19 detections are within 400 m of the Fieni, Medgidia or Chișcădaga plants.

## Map services

Tiles, NASA imagery and Nominatim were all tested.

| Service | Rule that matters |
|---|---|
| [OpenStreetMap tiles](https://operations.osmfoundation.org/policies/tiles/) | Visible credit, no bulk download. Move to another provider if traffic becomes heavy |
| [Nominatim](https://operations.osmfoundation.org/policies/nominatim/) | 1 request per second, no autocomplete |
| NASA GIBS | Daily VIIRS image, sharp to about zoom 9. Clouds are visible, which helps explain missing detections |
| GeoNames, through the npm package `cities.json` | CC BY 4.0 |

## GitHub

- [Scheduled workflows](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows): every 5 minutes at most. Runs can be delayed or dropped, and public repositories lose their schedule after 60 days without activity.
- [Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits): sites up to 1 GB, 100 GB of traffic a month as a soft limit.
