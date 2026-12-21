# Evaluation workflow

Start with the existing Visakhapatnam road graph and record a fixed set of
origin/destination pairs covering short, medium, and long trips. Include each
travel mode and a small set of exposure budgets. Save the inputs and outputs as
CSV/JSON with a run date and dataset versions before tuning parameters.

## Available commands

Run from the project root:

```powershell
npm run check:routes
npm run check:modes
```

These scripts are inherited prototype verifiers. They provide useful smoke
checks, not a complete peer-reviewed evaluation. The legacy mode/Pareto
verifiers currently need updating to match the page's closures before being
treated as valid checks. Other remaining scripts are exploratory and may
edit/read prototype files; review them before running.

The interactive app caps walking-mode Pareto search at 20,000 expanded labels
to keep long requests responsive. A capped result is explicitly marked partial
in the UI and CSV. For research claims requiring the complete Pareto frontier,
use an uncapped offline experiment and report its runtime and search settings.

## Metrics to report

- Route distance and estimated travel time.
- Modelled exposure cost and percentage change relative to fastest route.
- Percentage of travel-time budget used; mark infeasible alternatives clearly.
- Runtime, expanded labels/nodes where available, and repeatability across
  origin/destination pairs.
- Pareto validity: no returned route is dominated in both objectives, and
  each reported route satisfies the stated budget.

## Interpretation

The CREA grid is a 10 km background PM2.5 field. The road-class multipliers and
travel speeds are heuristic; no road-level pollution or traffic observations
are integrated. Therefore the current exposure values are relative model costs,
not measured personal dose, and the current app cannot support claims that a
route is empirically safer. Add calibration/validation data before making that
claim. Keep traffic, weather, and land-cover factors separate until there are
defensible observations and a documented model for combining them.
