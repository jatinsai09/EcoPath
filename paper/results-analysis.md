# Experiment results — Visakhapatnam route comparisons

## Evaluation set

Six origin–destination pairs were evaluated in walking, cycling, bike, and car modes (24 pair–mode runs). Each whole-minute time budget was floor(1.2 × the fastest-route time displayed to one decimal place). All runs were freshly captured in the app on 3 December 2026; full CSV exports are archived in source-exports/. The table reports exported modeled metrics, and the UI-recorded snaps are listed in run-capture-manifest.csv.

Pair 2 is the initially proposed Vignan, Duvvada → RK Beach trip, which was rerun after mode-specific road snapping became available. Walking and cycling snapped 201 m from Vignan and 4 m from RK Beach; bike and car snapped 24 m and 17 m. The displayed connectors make these offsets visible.

## Results table

| Pair | Mode | Budget (min) | Fastest time (min) | Weighted time (min) | Weighted cost reduction (%) | Pareto time (min) | Pareto cost reduction (%) | Frontier |
|---|---|---:|---:|---:|---:|---:|---:|---|
| 1. SVLN ZP High School → ACA-VDCA Cricket Stadium | Walking | 323 | 269.6 | 292.6 | 20.5 | 296.6 | 20.5 | 4 (Partial (label cap reached)) |
| 1. SVLN ZP High School → ACA-VDCA Cricket Stadium | Cycling | 87 | 73.1 | 75.2 | 2.8 | 86.9 | 3.4 | 72 (Exact) |
| 1. SVLN ZP High School → ACA-VDCA Cricket Stadium | Bike | 51 | 43.2 | 46.6 | 2.4 | 51.0 | 3.2 | 88 (Exact) |
| 1. SVLN ZP High School → ACA-VDCA Cricket Stadium | Car | 63 | 52.8 | 56.9 | 2.4 | 62.8 | 3.4 | 93 (Exact) |
| 2. Vignan, Duvvada → RK Beach | Walking | 307 | 256.5 | 266.5 | 11.1 | 292.3 | 12.5 | 3 (Partial (label cap reached)) |
| 2. Vignan, Duvvada → RK Beach | Cycling | 100 | 83.4 | 87.9 | 6.5 | 96.6 | 6.8 | 71 (Exact) |
| 2. Vignan, Duvvada → RK Beach | Bike | 60 | 50.5 | 53.5 | 5.4 | 58.3 | 5.7 | 36 (Exact) |
| 2. Vignan, Duvvada → RK Beach | Car | 74 | 61.7 | 65.3 | 5.4 | 71.3 | 5.7 | 36 (Exact) |
| 3. CMR Central → APSRTC Simhachalam Bus Depot | Walking | 197 | 164.4 | 169.2 | 21.3 | 170.7 | 21.5 | 3 (Partial (label cap reached)) |
| 3. CMR Central → APSRTC Simhachalam Bus Depot | Cycling | 54 | 45.2 | 54.3 | 5.5 | 54.0 | 5.3 | 129 (Exact) |
| 3. CMR Central → APSRTC Simhachalam Bus Depot | Bike | 32 | 27.4 | 32.6 | 7.3 | 31.9 | 6.7 | 83 (Exact) |
| 3. CMR Central → APSRTC Simhachalam Bus Depot | Car | 40 | 33.5 | 38.5 | 6.5 | 39.7 | 6.8 | 82 (Exact) |
| 4. Fairfield by Marriott → Jagadamba Junction | Walking | 126 | 105.4 | 119.5 | 18.0 | 121.3 | 18.3 | 3 (Partial (label cap reached)) |
| 4. Fairfield by Marriott → Jagadamba Junction | Cycling | 36 | 30.8 | 31.8 | 1.8 | 36.0 | 2.6 | 56 (Exact) |
| 4. Fairfield by Marriott → Jagadamba Junction | Bike | 22 | 18.4 | 19.0 | 1.8 | 21.3 | 2.4 | 32 (Exact) |
| 4. Fairfield by Marriott → Jagadamba Junction | Car | 27 | 22.5 | 23.2 | 1.8 | 26.1 | 2.4 | 32 (Exact) |
| 5. Inorbit Mall → Tenneti Park | Walking | 108 | 90.6 | 96.6 | 12.8 | — | — | 2 (Partial (label cap reached; no distinct route confirmed)) |
| 5. Inorbit Mall → Tenneti Park | Cycling | 34 | 28.1 | 31.8 | 13.1 | 33.5 | 14.0 | 33 (Exact) |
| 5. Inorbit Mall → Tenneti Park | Bike | 20 | 17.3 | 19.5 | 12.6 | 19.4 | 12.4 | 28 (Exact) |
| 5. Inorbit Mall → Tenneti Park | Car | 24 | 21.1 | 23.8 | 12.4 | 23.7 | 12.3 | 28 (Exact) |
| 6. Sampath Vinayaka Temple → INS Kursura Museum | Walking | 41 | 34.8 | 36.5 | 15.3 | 36.7 | 15.4 | 26 (Exact) |
| 6. Sampath Vinayaka Temple → INS Kursura Museum | Cycling | 15 | 13.0 | 13.2 | 16.3 | 13.8 | 16.5 | 5 (Exact) |
| 6. Sampath Vinayaka Temple → INS Kursura Museum | Bike | 8 | 7.3 | 8.2 | 10.2 | 8.0 | 9.4 | 9 (Exact) |
| 6. Sampath Vinayaka Temple → INS Kursura Museum | Car | 10 | 9.0 | 10.1 | 10.2 | 10.0 | 9.8 | 10 (Exact) |

## Across-method summary

These medians pool trips and modes and are descriptive. Pareto values include only runs where the app confirmed a distinct candidate.

| Method | Cases | Median estimated time (min) | Median modeled-cost reduction vs fastest (%) | Median runtime (ms) |
|---|---:|---:|---:|---:|
| Fastest Dijkstra | 24 | 39.0 | 0.0 | 123.8 |
| A* (same fastest-time objective) | 24 | 39.0 | 0.0 | 63.2 |
| Pollution-weighted Dijkstra | 24 | 42.5 | 8.7 | 151.4 |
| Pareto-selected route | 23 | 39.7 | 6.8 | 2141.8 |

A* and fastest Dijkstra optimize the same estimated-time objective. Their route quality is expected to match; runtime compares the implementations rather than different optimization goals.


## Figures

![Exposure reduction by method, mode, and pair](figures/exposure-reduction.svg)

**Figure 1.** UI-reported relative modeled exposure-cost reduction versus the fastest route. These scores are not measured concentrations or inhaled dose.

![Estimated travel-time overhead by method, mode, and pair](figures/time-overhead.svg)

**Figure 2.** Estimated travel-time overhead relative to the fastest route. Pareto points are absent where the capped search did not confirm a distinct route.

![Pareto search runtime by mode and pair](figures/pareto-runtime.svg)

**Figure 3.** UI-reported Pareto-search runtime in milliseconds (log scale). Walking runs marked partial reached the 20,000-label cap; their runtime and frontier are not directly comparable to completed exact searches.

![Median runtime by method](figures/algorithm-runtime-median.svg)

**Figure 4.** Median measured compute time by method across the 24 runs. Browser timings come from one session and can vary with machine load.

## Interpretation and limitations

The pollution-weighted route and the Pareto-selected route often reduce modeled exposure cost compared with the fastest route, with varying time overhead. The Pareto selection does not always improve on the scalarized weighted route: for example, the CMR Central → Simhachalam cycling and bike cases have higher recorded exposure cost on the selected Pareto route than on the weighted route. These differences should be reported as observed implementation outcomes, not as proof of algorithm superiority.

The route-cost values are relative model scores using a 10 km CREA PM₂.₅ background grid and heuristic OSM road-class factors. They are not roadside measurements, personal exposure, or inhaled dose. Travel times are modeled rather than observed. No live traffic feed was used. Walking Pareto runs that hit the label cap are incomplete, so they cannot establish the exact frontier or the absence of a better route.

### Data capture status

experiment-results.csv and run-capture-manifest.csv are rebuilt from all 24 archived app CSV exports by rebuild_results_from_exports.py. The exports retain method times, modeled costs, distances, route-node sequences, Pareto completion/cap data, and runtime. Snap distances were recorded from the UI and are listed in the manifest. Earlier duplicate exports are preserved in source-exports/earlier-exports/. Blank Pareto cells mean no distinct candidate was confirmed, not zero exposure.
