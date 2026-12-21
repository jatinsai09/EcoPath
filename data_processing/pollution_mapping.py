import json
from datetime import timedelta
from pathlib import Path

import numpy as np
from netCDF4 import Dataset, num2date
from pyproj import Transformer

SOURCE = Path("datasets/pm25-full_rel-2026-10-r1_s-1.0_mb-1.5.1.nc")
OUTPUT = Path("data/pm25-vizag-grid.json")
BOUNDS = {"west": 82.9743266, "south": 17.575564, "east": 83.4124933, "north": 17.943763}
PERIOD_DAYS = 30

transform = Transformer.from_crs("EPSG:4326", "EPSG:7755", always_xy=True)
with Dataset(SOURCE) as dataset:
    x = np.asarray(dataset["x"][:])
    y = np.asarray(dataset["y"][:])
    time = dataset["time"]
    dates = num2date(time[:], time.units, only_use_cftime_datetimes=False)
    end_date = dates[-1].date()
    start_date = end_date - timedelta(days=PERIOD_DAYS - 1)
    selected = np.array([start_date <= date.date() <= end_date for date in dates])

    corners = [
        transform.transform(lon, lat)
        for lon in (BOUNDS["west"], BOUNDS["east"])
        for lat in (BOUNDS["south"], BOUNDS["north"])
    ]
    min_x, max_x = min(p[0] for p in corners), max(p[0] for p in corners)
    min_y, max_y = min(p[1] for p in corners), max(p[1] for p in corners)
    cols = np.flatnonzero((x >= min_x - 15000) & (x <= max_x + 15000))
    rows = np.flatnonzero((y >= min_y - 15000) & (y <= max_y + 15000))
    pm = dataset["pm25"][selected, rows.min():rows.max()+1, cols.min():cols.max()+1]
    values = np.ma.mean(np.ma.masked_invalid(pm), axis=0)
    cells = []
    for row_offset, row in enumerate(range(rows.min(), rows.max()+1)):
        for col_offset, col in enumerate(range(cols.min(), cols.max()+1)):
            value = values[row_offset, col_offset]
            if np.ma.is_masked(value) or not np.isfinite(value):
                continue
            lon, lat = transform.transform(float(x[col]), float(y[row]), direction="INVERSE")
            if BOUNDS["west"] - 0.2 <= lon <= BOUNDS["east"] + 0.2 and BOUNDS["south"] - 0.2 <= lat <= BOUNDS["north"] + 0.2:
                cells.append({"lat": round(lat, 6), "lon": round(lon, 6), "pm25": round(float(value), 2)})

result = {
    "source": "CREA South Asia PM2.5 map: India",
    "sourceDoi": "10.5281/zenodo.23776532",
    "datasetFile": SOURCE.name,
    "datasetVersion": "2026-10-r1_s-1.0_mb-1.5.1",
    "pollutant": "PM2.5",
    "units": "µg/m³",
    "nativeResolutionKm": 10,
    "periodStart": start_date.isoformat(),
    "periodEnd": end_date.isoformat(),
    "aggregation": f"Mean of {int(selected.sum())} daily gridded estimates",
    "crs": "EPSG:7755",
    "bounds": BOUNDS,
    "cells": cells,
}
OUTPUT.write_text(json.dumps(result, separators=(",", ":")), encoding="utf-8")
print(json.dumps({"output": str(OUTPUT), "periodStart": result["periodStart"], "periodEnd": result["periodEnd"], "days": int(selected.sum()), "cells": len(cells), "pm25Range": [min(c["pm25"] for c in cells), max(c["pm25"] for c in cells)]}))
