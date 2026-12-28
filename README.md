# FumAlert

*The truth is up in the air.*

An open map of fires detected by satellite in Romania, with air quality and wind. It focuses on Bucharest, Ilfov, Sintești and Vidra.

**Site:** <https://fumalert.github.io/>, in Romanian and [English](https://fumalert.github.io/?lang=en)

- Satellite fire detections, with place search and filters for time, area and confidence
- Air quality measured at stations and, separately, estimated by a model
- Wind, and an estimate of where smoke could have gone
- News reports that match a detection in place and time

It is a static site: HTML, CSS and JavaScript, with data collected by Python scripts. There is no server, database, account or tracking.

## Try it on your computer

You need Python 3.11 or newer.

```sh
python3 serve.py
```

This opens the site in your browser and keeps its data up to date while it runs. Stop it with Ctrl+C.

## What it can't tell you

- A marker is a **satellite thermal anomaly**, not a confirmed fire. The satellite can't tell what was burning or why.
- An empty map doesn't prove that nothing burned. Clouds, small fires and gaps between satellite passes all hide fires.
- Modelled air quality, wind and smoke direction are estimates, not measurements.
- This is not an emergency service. In Romania, call 112.

## Documentation

[MANUAL.md](MANUAL.md) covers installation, publishing, maintenance, data sources, architecture and privacy.

## Credits and licence

The code is under the [GNU GPL 3.0](LICENSE). The data and the bundled libraries keep their own licences: NASA FIRMS and GIBS, European Environment Agency, Copernicus CAMS and Deutscher Wetterdienst through Open-Meteo (CC BY 4.0), OpenStreetMap contributors (ODbL), GeoNames (CC BY 4.0), Global Energy Monitor. Leaflet (BSD-2-Clause), Chart.js (MIT), IBM Plex Sans (OFL 1.1). [Details](MANUAL.md#data-sources).
