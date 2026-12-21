# Data processing

This package holds reproducible scripts that prepare the data consumed by the
current Node.js prototype:

- `process_roads.py` converts a downloaded OSM extract into the compact road
  graph JSON used by the app.
- `pollution_mapping.py` extracts the Visakhapatnam subset from the CREA PM2.5
  NetCDF dataset into the grid JSON used by the app.
- `clean_data.py` validates the prepared road graph and reports basic quality
  checks.

Run scripts from the project root so their relative input/output paths resolve.
