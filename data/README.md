# Environmental and road data

## PM2.5 background grid

`pm25-vizag-grid.json` is a city-area subset derived from the CREA South Asia
PM2.5 map: India NetCDF dataset, release
`pm25-full_rel-2026-10-r1_s-1.0_mb-1.5.1.nc`.

- Source record: <https://doi.org/10.5281/zenodo.23776532>
- Dataset license: Creative Commons Attribution 4.0 (CC BY 4.0)
- Pollutant and units: PM2.5, µg/m³
- Period used: 1–30 September 2026, daily values averaged by grid cell
- Native resolution: 10 km
- Native projection: EPSG:7755
- Study grid values are assigned to each road edge by nearest cell to its
  geographic midpoint. This does not increase the grid's spatial resolution.

The September 2026 window is used because it is the latest complete month in
this dataset release. For a reproducible rerun, download the NetCDF file from
the linked Zenodo record, install Python packages `numpy`, `netCDF4`, and
`pyproj`, then run `data_processing/pollution_mapping.py` from the project root. The
NetCDF source file is not required to run the app; the compact JSON subset is
sufficient.

## Road data and route costs

`osm-roads.json` contains OpenStreetMap road-way geometry and tags for
Visakhapatnam, retrieved 26 November 2026. See `osm-roads-metadata.json` for
the extract bounds and attribution. OpenStreetMap data are available under the
Open Database License (ODbL).

The route model estimates a segment's travel time from its OSM geometry and
mode-specific assumed speed. A mapped `maxspeed` caps motorized-mode speed;
mapped unpaved/rough surfaces reduce the cycling speed assumption. Missing tags
fall back to the existing mode and road-class assumptions.

The segment pollution cost is:

```text
nearest-cell CREA PM2.5 × estimated segment time × relative OSM road-class factor
```

Road-class factors are heuristic, relative adjustments; they are not calibrated
to Visakhapatnam roadside monitors. The PM2.5 grid is a background field at
10 km resolution and cannot resolve pollution differences between nearby
streets. The OpenAQ GVM Corporation station is shown separately and is not used
to weight routes while the CREA grid is loaded.

The OSM extract contains lane counts on about 2.4% of ways, maxspeed on about
1.0%, and surface on about 4.5%. These incomplete tags are included in the
comparison CSV as route-length coverage measures. They do not represent
observed traffic flow. No citywide per-road traffic-count or live traffic-speed
dataset is integrated.

To rebuild the road data, place the compressed OSM extract at
`datasets/vizag.osm.gz` and run `data_processing/process_roads.py` from the
project root. The prepared road JSON is written to this directory.

## Required citations

Kawano, A. et al. (2025). “Improved daily PM2.5 estimates in India reveal
inequalities in recent enhancement of air quality.” _Science Advances_, 11(4),
eadq1071. <https://doi.org/10.1126/sciadv.adq1071>

Kawano, A. et al. (2024). _High-Quality Daily PM2.5 Datasets for India at 10 km
Resolution (Version 2)_. <https://doi.org/10.5281/zenodo.13694585>

CREA (2026). _South Asia PM2.5 map: India | Data_, release
`2026-10-r1_s-1.0_mb-1.5.1`. <https://doi.org/10.5281/zenodo.23776532>
