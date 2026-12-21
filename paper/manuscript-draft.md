# Time-Budget-Constrained PM₂.₅-Aware Route Planning in Visakhapatnam: An Implementation and Evaluation Study

**Working manuscript — results freshly exported and reconciled; manuscript still needs guide and venue review**  
**Author(s):** [Insert author list as agreed with the guide]  
**Affiliation:** [Department, institution, city, country]  
**Corresponding author:** [Name and email]

## Abstract

Urban route planners commonly prioritize travel time or distance, while commuters may also wish to avoid routes with greater potential air-pollution exposure. This paper presents EcoPath, a web-based route-planning prototype for Visakhapatnam that compares travel-time and modeled PM₂.₅-related route costs under a user-selected time budget. The road graph is derived from OpenStreetMap, and a city-area subset of the Centre for Research on Energy and Clean Air (CREA) daily PM₂.₅ dataset supplies a 10 km background concentration field. Edge travel time is estimated from road length, travel mode, road class, and available OSM speed or surface tags. A segment cost combines the nearest grid-cell PM₂.₅ estimate, modeled segment time, and a heuristic road-class multiplier. The implementation compares time-based Dijkstra, A* for the same time objective, scalarized pollution-weighted Dijkstra, and a Pareto label-setting search. It supports walking, cycling, bike, and car modes. The evaluation covers six Visakhapatnam origin–destination pairs in four modes (24 pair–mode runs), with whole-minute budgets set to floor(1.2 times the fastest estimated time displayed to one decimal place). Across runs, median modeled-cost reduction versus the fastest route was 8.7% for pollution-weighted Dijkstra and 6.8% for the selected Pareto route in the 23 runs where a distinct route was confirmed. Five of six walking searches reached the 20,000-label cap. All 24 app CSV exports are archived and the analysis table is rebuilt from those exports. The route score is a modeled relative cost, not roadside concentration or personal inhaled dose.

**Keywords:** air-pollution-aware routing; PM₂.₅; multi-objective shortest path; Pareto label-setting; OpenStreetMap; Visakhapatnam

## 1. Introduction

Route choice can change the pollution encountered during a journey because concentration varies across locations and travel time varies across routes. Research on active travel has documented measurable route-related differences in pollutants, and reviews describe route choice as a relevant factor in commuter exposure [1, 2]. These results motivate route-planning systems that expose the trade-off between journey duration and pollution-related costs.

Finding a low-cost route is a graph-search problem. Dijkstra's algorithm finds shortest paths for nonnegative additive edge costs [3], while A* can guide search with an admissible lower-bound heuristic [4]. A pollution-weighted shortest path combines objectives into a scalar cost, but its result depends on the chosen weight. A multi-objective label-setting method can retain nondominated time–cost alternatives, following the established multicriteria shortest-path formulation [5].

This study presents an implementation and case-study evaluation of EcoPath in Visakhapatnam. The project uses OpenStreetMap (OSM) for road geometry and a CREA India PM₂.₅ grid for background concentrations. The contribution is an integrated prototype and a transparent comparison of route-search methods under a user-defined travel-time budget. The study does not claim a new general-purpose Pareto algorithm. Its modeled route costs are constrained by the spatial resolution of the pollution input and by heuristic edge parameters.

The study addresses three questions:

1. How do the route distance, estimated time, and modeled exposure cost differ among the implemented routing methods across fixed Visakhapatnam trips?
2. For which trips and modes does the Pareto search find a distinct lower-cost route within the selected time budget?
3. What runtime and search-completeness trade-offs result from the interactive walking-mode label cap?

## 2. Related work

Route-planning studies have considered pollutant exposure alongside conventional travel costs. Alam, Perugu, and McNabola compared route choice using air-pollution exposure, CO₂ emissions, and traditional travel costs, illustrating how route recommendations depend on the selected objective [1]. A systematic review of active-commuter studies found route-dependent exposure differences across pollutants and highlighted variation in monitoring and study design [2]. Wang et al. formulated cyclists’ route choice as a bi-objective shortest-path problem that retains efficient travel-time–pollutant-dose alternatives [6]. This is directly relevant to EcoPath’s Pareto approach: Pareto routing itself is established prior work, while this prototype applies time–mode cost modeling to a Visakhapatnam road graph and filters the resulting alternatives against a user-selected time budget. The quantities in those studies should not be conflated with EcoPath’s relative modeled score.

Recent implementations also demonstrate the importance of the pollution input and the evaluation design. Donaldson et al. compared pollution-weighted and shortest routes for walking and cycling in Leicester using 10 m modeled PM₂.₅ and NO₂ surfaces, with concentration surfaces checked against two regulatory monitors. Across their tested routes, PM₂.₅ changes were small while NO₂ reductions were more pronounced; the study also reports estimated inhaled dose using mode-specific ventilation assumptions [7]. This provides a useful comparison for interpreting EcoPath: its 10 km background PM₂.₅ field and uncalibrated road-class factors cannot resolve street-level gradients or support an inhaled-dose claim. A multimodal framework for Delhi and Bengaluru has also combined air quality and congestion to offer fastest, shortest, least-exposure, and balanced route options [8]. Its city and mode coverage is relevant, though EcoPath’s comparison must remain limited to its documented inputs and evaluation rather than imply a live-traffic capability.

Indian exposure measurements help motivate the local context but are not algorithm benchmarks. Manojkumar et al. measured PM₂.₅ and PM₁ exposure on 312 one-way trips in Vellore across active and motorized modes and estimated inhaled dose using travel time and ventilation rates [9]. Their observations show why mode and route context matter, but they do not validate EcoPath’s assumed speeds, road-class multipliers, or concentration field. Taken together, the reviewed work supports a careful case-study contribution: a transparent comparison of implemented routing methods under a time budget, with modeled relative costs clearly distinguished from measured exposure and dose.

The availability and resolution of the pollution surface are important to exposure-aware routing. Kawano et al. provide daily India-wide PM₂.₅ estimates at 10 km resolution, generated with a two-stage model and evaluated against held-out monitor data [10, 11]. This is useful background data for a city-scale prototype, but 10 km cells do not describe street-to-street concentration variation. A recent preprint also studies bi-objective travel-time and PM₂.₅ route trade-offs using a high-resolution dispersion surface [12]. Its data and modeling resolution differ substantially from the present case study; its reported results are not used as benchmarks for EcoPath.

## 3. Study area and data

### 3.1 Study area and road network

The study area is Visakhapatnam, Andhra Pradesh, India. The OSM road extract was retrieved on 26 November 2026 from a custom BBBike extract. The requested bounding box was 83.10–83.40° E and 17.60–17.87° N. The resulting complete way geometries extend beyond those requested bounds; the prepared graph bounds are 82.9743266–83.4124933° E and 17.575564–17.943763° N. The extract contains **28,857 road ways** and references **170,227 nodes** [13]. These are source way and referenced-node counts, not counts of the final directed graph's vertices or arcs.

OSM tags used by the implementation include highway class, one-way and access restrictions, maximum speed where present, surface where present, and lanes where present. Coverage is incomplete: project metadata report lane tags on approximately 2.4% of ways, maximum-speed tags on approximately 1.0%, and surface tags on approximately 4.5%. These tags do not constitute observed traffic volume or live speed.

### 3.2 PM₂.₅ background field

The route model uses a Visakhapatnam-area subset of the CREA South Asia PM₂.₅ map for India, dataset release `2026-10-r1_s-1.0_mb-1.5.1`. The subset contains 46 grid-cell values representing the mean of daily estimates from 1–30 September 2026. The source dataset has a native 10 km resolution and is distributed under CC BY 4.0 according to the project data record [11, 14].

For each road segment, the implementation assigns the value of the nearest grid cell to the segment midpoint. This is a nearest-cell assignment; it does not create street-level pollution information or increase the source resolution. An OpenAQ GVM Corporation station reading is displayed separately in the interface and is not used for route weighting when the CREA grid is loaded.

### 3.3 Data exclusions

The current study does not integrate citywide road-level traffic counts, live traffic speeds, calibrated roadside PM₂.₅, weather, or land-use features. It therefore evaluates routing against a background PM₂.₅ surface and heuristic road-class adjustments, not a validated street-level exposure model.

## 4. Methods

### 4.1 Road graph

The road network is represented as a directed graph \(G=(V,E)\). OSM way geometries are split into consecutive road segments. Direction and access rules are encoded from OSM tags and applied according to travel mode. The interface snaps user-selected places to nearby usable graph nodes and reports the connector distance.

### 4.2 Estimated travel time

For segment \(e\), length \(d_e\) in kilometres, and assumed mode-specific speed \(v_{e,m}\) in km/h, the estimated travel time is:

\[
T_{e,m}=60\frac{d_e}{v_{e,m}}\quad\text{minutes}.
\]

The current base speeds are 4.5 km/h for walking, 13 km/h for cycling, 22 km/h for bike, and 18 km/h for car. Non-walking speeds are adjusted by road-class factors in the implementation. Mapped maximum speed caps the motorized-mode estimate; mapped unpaved or rough surface tags reduce cycling speed. Missing tags use the implementation's default assumptions. These are modeled speeds, not observed segment travel times.

For a route \(P\), estimated travel time is additive:

\[
T(P)=\sum_{e\in P}T_{e,m}.
\]

### 4.3 Modeled exposure cost

Let \(C_e\) be the nearest-cell CREA PM₂.₅ estimate in \(\mu g/m^3\) for segment \(e\), and let \(r_e\) be the heuristic road-class multiplier. The implemented segment score is:

\[
X_{e,m}=C_e\,T_{e,m}\,r_e,
\qquad
X(P)=\sum_{e\in P}X_{e,m}.
\]

The implementation uses relative multipliers, including 1.45 for primary, 1.25 for secondary, 1.05 for tertiary, 0.90 for unclassified, 0.75 for residential, and 0.70 for service roads; unlisted classes use a default multiplier of 1. These multipliers are assumptions, not estimates calibrated with Visakhapatnam measurements. The resulting quantity is reported as a **modeled relative exposure cost**. Although its factors include PM₂.₅ concentration and time, it is not inhaled dose because ventilation rate, breathing-zone concentration, activity, and personal exposure were not measured.

Because the background grid is spatially coarse, nearby roads can receive the same or similar concentration. Route differences may therefore be driven primarily by route duration and the road-class multiplier. This limitation is central to interpreting results.

### 4.4 Routing methods

The following methods are implemented in client-side JavaScript in `public/app.js`:

1. **Fastest-path Dijkstra:** minimizes \(T(P)\), providing the time baseline.
2. **A* for travel time:** minimizes the same time objective using a straight-line distance heuristic scaled by 0.95 and divided by the assumed maximum speed for the mode. It is an alternative search strategy for the same objective, not a separate exposure objective.
3. **Pollution-weighted Dijkstra:** the displayed route minimizes (T_e+4X_e/\max(\bar{C},1)) per edge, where \(\bar{C}\) is the study-grid mean. A stronger scalar weighting and an exposure-only shortest path are also calculated as seed routes for the Pareto search. Scalarization does not guarantee recovery of every nondominated route.
4. **Pareto label-setting:** tracks nondominated labels in travel time and modeled exposure, prunes labels with lower bounds, and returns routes satisfying the selected budget \(T(P)\leq B\), where \(B\) is the user's time budget.

For two labels at the same node, label \(a\) dominates label \(b\) when \(T_a\leq T_b\) and \(X_a\leq X_b\), with at least one strict inequality. Dominated labels can be discarded for the two-objective additive search. A path on the Pareto frontier is nondominated; it is not necessarily the route with the lowest modeled cost under every time budget.

The interactive application caps walking-mode Pareto search at 20,000 expanded labels to limit latency. When this cap is reached, the UI and exported CSV mark the result as incomplete. Such results are partial frontiers and must not be reported as exact. Other modes are not capped in the current interactive implementation. Any paper experiment must record completion status, label cap, labels expanded, and elapsed time. The present project does **not** implement a separate Yen K-shortest-path baseline; it must not be reported as evaluated.

### 4.5 Experimental protocol

**Protocol to execute and freeze before finalizing results:**

1. Select and record a fixed set of Visakhapatnam origin–destination pairs spanning short, medium, and long network trips. Store the selected place names and coordinates; do not substitute endpoints after seeing outcomes without logging the change.
2. Evaluate each pair in walking, cycling, bike, and car modes where the route network permits. After obtaining the fastest-route baseline, set the whole-minute budget to ⌊1.2 × the baseline time shown to one decimal place in the app comparison table⌋. Record the selected budget and the snapped road nodes and connector distances.
3. Run each method with the same graph, mode, edge-cost model, origin–destination pair, and budget. Repeat runtime measurements under the same machine and browser conditions; record whether elapsed times include browser-yield intervals.
4. Save one row per method and one row per reported Pareto route using `paper/experiment-log-template.csv`. Retain capped and infeasible cases in the log rather than silently dropping them.
5. Summarize route distance, estimated travel time, modeled relative exposure cost, exposure reduction against the fastest route, travel-time overhead, runtime, and Pareto completion. Report medians and spread across pairs, alongside per-pair results.

Exposure change relative to fastest route is computed as:

\[
R_X(P)=100\left(1-\frac{X(P)}{X(P_{fast})}\right)\%.
\]

Travel-time overhead is:

\[
O_T(P)=100\left(\frac{T(P)-T(P_{fast})}{T(P_{fast})}\right)\%.
\]

Positive \(R_X\) denotes a lower modeled score than the fastest route; negative values denote a higher modeled score. These are relative model comparisons, not health-benefit estimates.

## 5. Implementation

The prototype uses a Node.js HTTP server on port 3000, a browser-side JavaScript client, and Leaflet for map display. The server provides road and PM₂.₅ JSON data, geocoding, and an OpenAQ station endpoint. The route algorithms currently reside in `public/app.js`; this paper describes the implementation as it exists, not the planned Python or React scaffolds. The OSM source extract and processing scripts are documented in the project data files.

The public interface shows the route overlay, selected mode, route metrics, a method-comparison table, and CSV export. The table uses the terms “modeled exposure cost (relative units)” and “exposure reduction vs fastest” to distinguish the score from measured pollutant dose.

## 6. Results

The results below come from 24 app exports captured on 3 December 2026 and reconciled into `paper/experiment-results.csv`. Exact selected OSM labels, budgets, snap distances, and source-export names are in `paper/run-capture-manifest.csv`; each row-level export is archived under `paper/source-exports/`. Pair 2 is the originally proposed Vignan, Duvvada–RK Beach trip, now captured in all four modes after restoring mode-specific road snapping. Walking and Cycling connect 201 m from Vignan and 4 m from RK Beach; Bike and Car connect 24 m and 17 m away, respectively. Dashed connectors show the snap offsets.

### 6.1 Dataset and query set

| Item | Value |
|---|---:|
| OSM road ways | 28,857 |
| OSM referenced nodes | 170,227 |
| CREA grid cells in study subset | 46 |
| CREA aggregation window | 1–30 September 2026 |
| Native PM₂.₅ resolution | 10 km |
| Origin–destination pairs | 6 |
| Pair–mode comparisons with raw exports | 24 / 24 |
| Origin–destination pairs with results in all four modes | 6 / 6 |

Budgets use floor(1.2 × the fastest-route baseline displayed to one decimal place), in whole minutes. The SVLN ZP High School and Vignan–RK Beach walking runs used budgets of 323 and 307 minutes; the page's number field advertises 240 as its maximum, although the comparison handler accepted both entered values. Retain this implementation detail in the evaluation protocol.

### 6.2 Across-method comparison

| Method | Cases | Median estimated time (min) | Median modeled-cost reduction vs fastest (%) | Median runtime (ms) |
|---|---:|---:|---:|---:|
| Fastest Dijkstra | 24 | 39.0 | 0.0 | 123.8 |
| A* (same fastest-time objective) | 24 | 39.0 | 0.0 | 63.2 |
| Pollution-weighted Dijkstra | 24 | 42.5 | 8.7 | 151.4 |
| Pareto-selected route | 23 | 39.7 | 6.8 | 2,141.8 |

These pooled medians are descriptive because the trips and modes differ. A* and fastest Dijkstra optimize the same estimated-time objective; their route time and modeled cost match in these runs, while their runtimes differ. The Pareto-selected route is not uniformly better than the scalarized weighted route; for the CMR Central–Simhachalam cycling and bike runs, it produced a smaller relative cost reduction.

### 6.3 Constraint and completeness outcomes

| Outcome | Count |
|---|---:|
| Fastest route within selected budget | 24 / 24 |
| Pollution-weighted route returned | 24 / 24 |
| Walking Pareto searches that reached the 20,000-label cap | 5 / 6 |
| Exact Pareto searches completed | 19 / 24 |
| Pareto search with no distinct route confirmed before the cap | 1 / 24 |
| Distinct Pareto route selected | 23 / 24 |

Capped walking searches have partial frontiers and cannot establish an exact best trade-off or prove that no better route exists. Their results and runtimes are reported as observed app outputs, not exact-frontier results.

### 6.4 Tables and figures

The per-case table, exposure-reduction chart, time-overhead chart, Pareto runtime chart, and across-method runtime chart are in `paper/results-analysis.md`. Route distances, method times, and node sequences are available in the 24 raw exports. Snap distances and exact place labels are in the capture manifest.

## 7. Discussion

In this evaluation, the weighted route reduced modeled cost in all 24 pair–mode comparisons. A Pareto route was confirmed in 23 cases; its relative reduction varied by trip and mode. For the CMR Central–Simhachalam cycling and bike trips, the recorded Pareto-selected route had a higher modeled cost than the weighted route. The Pareto selection is therefore not uniformly better than the scalarized result. Five walking searches reached the label cap, so those partial frontiers cannot establish the exact best trade-off. A* and fastest Dijkstra optimize the same travel-time objective; their comparison concerns implementation runtime and tie-breaking rather than different optimization goals. Interpret these as modeled prototype outcomes; they do not establish measured health benefit or algorithm superiority.

The Pareto comparison should distinguish completed frontiers from walking runs stopped at the 20,000-label cap. If capped queries are common, report this as an interactive latency–completeness trade-off and conduct uncapped offline runs for any exact-frontier claim. Do not infer actual health-risk reduction from the modeled score.

## 8. Limitations and threats to validity

1. **Spatial resolution and snapping:** a 10 km PM₂.₅ background grid cannot resolve near-road gradients or differences between adjacent streets. The Vignan–RK Beach walking and cycling runs use a 201 m start connector; that offset is displayed and reported, but it may reduce how precisely those paths represent the selected place.
2. **Exposure construct:** the score multiplies concentration by modeled time and a road-class heuristic; it is not a dose or personal exposure measurement.
3. **Calibration:** road-class factors and mode speeds are not calibrated against local roadside measurements, traffic counts, GPS travel times, or travel surveys.
4. **Traffic:** OSM lane, speed, and surface tags are sparse and do not represent observed traffic flow; the app has no live traffic input.
5. **Temporal representativeness:** the CREA input is a September 2026 monthly mean; it is not a real-time or route-time forecast.
6. **Search truncation:** walking-mode results reaching 20,000 expanded labels have incomplete frontiers.
7. **External validity:** one city and a limited set of routes cannot establish results for other cities, seasons, populations, or modes.
8. **Evaluation instrumentation:** elapsed time is measured in a browser implementation and may include scheduling/yield overhead; specify hardware, browser version, and timing convention.

## 9. Conclusion

**Draft conclusion — complete after results:** This paper presents EcoPath, a Visakhapatnam route-planning prototype that compares travel-time and modeled PM₂.₅-related route costs under a time budget. The final conclusion should summarize only findings supported by the fixed route-pair evaluation, distinguish exact Pareto results from capped partial searches, and restate that the present score is not a measured personal dose or proof of a safer route. Future work should prioritize local calibration and validation data before adding more environmental factors or making health claims.

## Data and code availability

The current prototype and compact study datasets are maintained in the project workspace. OSM source data are licensed under ODbL and require attribution to OpenStreetMap contributors [13, 15]. The CREA dataset source record and license are documented in `data/README.md` [11, 14]. Before external release, confirm redistribution conditions for the derived OSM database and include complete attributions. OpenAQ reference-station readings are used only as a display reference in the current route model.

## References

[1] M. Alam, H. Perugu, and A. McNabola, “A comparison of route-choice navigation across air pollution exposure, CO₂ emission and traditional travel cost factors,” *Transportation Research Part D: Transport and Environment*, vol. 65, pp. 82–100, 2018. doi: [10.1016/j.trd.2018.08.007](https://doi.org/10.1016/j.trd.2018.08.007).

[2] M. Rafiepourgatabi, A. Woodward, J. A. Salmond, and K. N. Dirks, “The Impact of Route Choice on Active Commuters’ Exposure to Air Pollution: A Systematic Review,” *Frontiers in Sustainable Cities*, vol. 2, article 565733, 2021. doi: [10.3389/frsc.2020.565733](https://doi.org/10.3389/frsc.2020.565733).

[3] E. W. Dijkstra, “A note on two problems in connexion with graphs,” *Numerische Mathematik*, vol. 1, pp. 269–271, 1959. doi: [10.1007/BF01386390](https://doi.org/10.1007/BF01386390).

[4] P. E. Hart, N. J. Nilsson, and B. Raphael, “A formal basis for the heuristic determination of minimum cost paths,” *IEEE Transactions on Systems Science and Cybernetics*, vol. 4, no. 2, pp. 100–107, 1968. doi: [10.1109/TSSC.1968.300136](https://doi.org/10.1109/TSSC.1968.300136).

[5] E. Q. V. Martins, “On a multicriteria shortest path problem,” *European Journal of Operational Research*, vol. 16, no. 2, pp. 236–245, 1984. doi: [10.1016/0377-2217(84)90077-8](https://doi.org/10.1016/0377-2217(84)90077-8).

[6] J. Y. T. Wang, K. N. Dirks, M. Ehrgott, J. Pearce, and A. K. L. Cheung, “Supporting healthy route choice for commuter cyclists: The trade-off between travel time and pollutant dose,” *Operations Research for Health Care*, vol. 19, pp. 156–164, 2018. doi: [10.1016/j.orhc.2018.04.001](https://doi.org/10.1016/j.orhc.2018.04.001).

[7] J. A. Donaldson, J. Vande Hey, S. Cai, A. Hansell, J. O’Driscoll, R. Panchal, S. Johnson, and A. Ng, “Personalised route guidance to reduce air pollution exposure during active commuting: a proof-of-concept study using graph-based network analysis in Leicester, UK,” *Frontiers in Sustainable Cities*, vol. 8, article 1869860, 2026. doi: [10.3389/frsc.2026.1869860](https://doi.org/10.3389/frsc.2026.1869860).

[8] R. Choudhary, S. Ratra, and A. Agarwal, “Multimodal routing framework for urban environments considering real-time air quality and congestion,” *Atmospheric Pollution Research*, vol. 13, no. 2, article 101525, 2022. doi: [10.1016/j.apr.2022.101525](https://doi.org/10.1016/j.apr.2022.101525).

[9] N. Manojkumar, M. Monishraj, and B. Srimuruganandam, “Commuter exposure concentrations and inhalation doses in traffic and residential routes of Vellore city, India,” *Atmospheric Pollution Research*, vol. 12, no. 1, pp. 219–230, 2021. doi: [10.1016/j.apr.2020.09.002](https://doi.org/10.1016/j.apr.2020.09.002).

[10] A. Kawano, M. Kelp, M. Qiu, K. Singh, E. Chaturvedi, S. Dahiya, I. Azevedo, and M. Burke, “Improved daily PM₂.₅ estimates in India reveal inequalities in recent enhancement of air quality,” *Science Advances*, vol. 11, no. 4, eadq1071, 2025. doi: [10.1126/sciadv.adq1071](https://doi.org/10.1126/sciadv.adq1071).

[11] A. Kawano et al., *High-Quality Daily PM₂.₅ Datasets for India at 10 km Resolution (Version 2)*, Zenodo, 2024. doi: [10.5281/zenodo.13694585](https://doi.org/10.5281/zenodo.13694585).

[12] C. Avci, Z. Bao, M. Dittgen, D. Lu, A. Yazdiani, M. Tayarani, and H. O. Gao, “Modeling the Travel Time–Pollution Exposure Trade-off in Urban Route Choice,” arXiv preprint arXiv:2611.15950, 2026. [https://arxiv.org/abs/2611.15950](https://arxiv.org/abs/2611.15950). **Preprint; not used as an empirical benchmark.**

[13] OpenStreetMap contributors, “Copyright and License.” [https://www.openstreetmap.org/copyright](https://www.openstreetmap.org/copyright). Accessed 3 December 2026.

[14] Centre for Research on Energy and Clean Air, *South Asia PM₂.₅ Map: India | Data*, release `2026-10-r1_s-1.0_mb-1.5.1`, 2026. doi: [10.5281/zenodo.23776532](https://doi.org/10.5281/zenodo.23776532).

[15] OpenStreetMap Foundation, “Licence/Attribution Guidelines.” [https://osmfoundation.org/wiki/Licence/Attribution_Guidelines](https://osmfoundation.org/wiki/Licence/Attribution_Guidelines). Accessed 3 December 2026.
