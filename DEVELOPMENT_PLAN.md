# Development plan

Checked on 22 December 2026. The project started with no repository, so there was no earlier work to preserve.

## What can be built for free

| Feature | Verdict | Condition |
|---|---|---|
| VIIRS and MODIS detections, map, filters | Yes, built | None. A free FIRMS key adds history |
| Update every 15 minutes | Mostly | GitHub can delay or skip scheduled runs. Satellites still pass only a few times a day |
| Geostationary fires (LSA SAF) | Yes | Needs a free LSA SAF account. The better product is a demonstration product |
| Measured air quality, EEA | Yes, built | Public and unverified. Romania's data stopped on 23 November 2026 |
| Measured air quality, RNMCA (calitateaer.ro) | Yes, after approval | Personal account request with CNP or company code, up to 10 days |
| Modelled air quality (built) and wind, Open-Meteo | Yes | Non-commercial use only. No adverts or subscriptions on the site |
| Smoke forecast, CAMS | Partly | About 10 km cells. It cannot show the plume of one tyre fire |
| Smoke direction from a fire | Yes, as an estimate | Simple wind-based path, not a dispersion model |
| Reports as PDF and CSV | Yes | Made in the browser |
| Alerts while the site is open | Yes | None |
| Push alerts when the site is closed | Not on static hosting alone | Needs a push service. FIRMS offers its own free e-mail alerts |

## Phases

**Phase 1, working map (done).** Collector, real detections, place search, time and area filters, marker details, tests, documentation.

**Phase 2, automated collection (built, not yet run on GitHub).** Scheduled GitHub Actions workflow, optional `FIRMS_MAP_KEY` in GitHub Secrets, `fire-data` branch and Pages deployment that checks the operator's details first, history download on request, a daily warning when collection stops.
*Done when* the site updates for 48 hours without help and a broken source does not stop it.

**Phase 3, air quality (built).** EEA station measurements, Open-Meteo CAMS as a separate layer marked "Modelled", station details and charts. Current station values still need RNMCA access, because the EEA has had no Romanian data since 23 November 2026.
*Done when* every value shows its source, time, unit and whether it was measured or modelled.

**Phase 4, weather and smoke.** Built: wind layer, CAMS layers up to 12 hours ahead marked "Forecast", wind and estimated smoke direction at each detection. Still to do: LSA SAF detections as their own layer, which needs an account, and a CAMS aerosol layer.
*Done when* no forecast can be mistaken for an observation.

**Phase 5, investigation.** Dashboard, Sintești and Vidra view, radius tool, repeated detections, before and after comparison with stations, PDF and CSV reports.
*Done when* a report separates observations, estimates and interpretation, and nothing claims a cause.

**Phase 6, alerts and polish.** Areas of interest, in-app and browser notifications, performance, accessibility review, maintenance guide.

## Risks

| Risk | Response |
|---|---|
| Fewer satellites: Suomi NPP stopped on 2 November 2026, Terra on 1 December 2026, Aqua is expected to stop in 2027 | Rely on VIIRS on NOAA-20 and NOAA-21. Add geostationary data |
| Small waste fires are missed by satellites | Say so clearly. Add measured PM data |
| A public tool points at a community | Neutral wording, no automatic blame, no private individuals or addresses |
| GitHub disables schedules after 60 days without repository activity | Show the data age. README explains how to turn the schedule back on |
| A data source changes its format | Header checks, separate collectors, tests |

## What the owner needs to provide

Before publication: the operator's name and a public contact address, see [GDPR.md](GDPR.md).

1. A GitHub repository, public so that Pages and Actions are free.
2. A free [FIRMS MAP_KEY](https://firms.modaps.eosdis.nasa.gov/api/map_key/), optional, for history.
3. An [RNMCA API request](https://www.calitateaer.ro/public/webservice-page/), best sent early because approval takes days.
4. A free [LSA SAF account](https://mokey.lsasvcs.ipma.pt/signup), for the rest of Phase 4.
