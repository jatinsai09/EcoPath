# EcoPath experiment results

This directory contains the current export-backed evaluation: six Visakhapatnam origin–destination pairs, four travel modes, and 24 final-budget comparisons captured from the running app on 3 December 2026.

## Result files

- `experiment-results.csv`: one row per pair–mode with fastest Dijkstra, A*, pollution-weighted Dijkstra, and the selected distinct Pareto route when one was confirmed. Includes route distances, modeled costs, run times, frontier size/status, and route snaps.
- `run-capture-manifest.csv`: exact OSM place labels selected in the app, budgets, snap distances, dataset period/resolution, and the raw export filename for each run.
- `source-exports/`: the 24 current raw app exports. Each CSV retains method rows and Pareto frontier route-node sequences.
- `source-exports/earlier-exports/`: superseded exports retained for traceability; they are not used to build the current summary.
- `results-analysis.md` and `figures/`: regenerated comparison table, interpretation, and charts.

Rebuild the summary from raw exports and regenerate the report and figures from the project root:

```powershell
python paper/rebuild_results_from_exports.py
python paper/build_results_figures.py
```

## Study notes

- The time budget is floor(1.2 × fastest-route time shown to one decimal place), in whole minutes. Pair 1 and Pair 2 walking use 323- and 307-minute budgets; the HTML number field advertises 240 as its max, but the application accepted these entered values. Keep this protocol detail visible in any paper methods description.
- Five walking Pareto searches reached the 20,000-label cap; their frontiers are partial. One of those runs did not confirm a distinct Pareto route. Do not treat capped frontiers as exact.
- Pair 2 is the original Vignan, Duvvada–RK Beach trip. After restoring mode-specific road snaps, Walking and Cycling used a 201 m start connector and 4 m destination connector; Bike and Car used 24 m and 17 m. The connectors are visible in the app and snap distances are recorded in the manifest.
- Exposure values are modeled relative costs using a 10 km CREA background PM₂.₅ grid and heuristic road-class adjustments. They are not roadside observations, measured personal exposure, or inhaled dose. No live traffic data are used.
- A* and fastest Dijkstra share the same estimated-time objective. Runtime differences describe implementation behavior, not a difference in route objective.
- Browser timings were captured in one session and can vary with machine load. Record hardware and browser details before treating runtime as a portable benchmark.
