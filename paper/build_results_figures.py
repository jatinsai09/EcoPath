"""Build paper tables and lightweight SVG charts from experiment-results.csv."""
from __future__ import annotations

import csv
import html
import math
import statistics
from pathlib import Path

ROOT = Path(__file__).resolve().parent
SOURCE = ROOT / "experiment-results.csv"
OUT = ROOT / "figures"
OUT.mkdir(exist_ok=True)

with SOURCE.open(newline="", encoding="utf-8-sig") as f:
    rows = list(csv.DictReader(f))

def num(row, key):
    value = row.get(key, "").strip()
    return float(value) if value else None

def esc(value):
    return html.escape(str(value))

def fmt(value, digits=1):
    return "—" if value is None else f"{value:.{digits}f}"

def chart(title, ylabel, left_key, right_key, filename, y_max=None, log=False, single_label="Weighted Dijkstra"):
    width, height = 1120, 730
    panel_w, panel_h = 510, 285
    panels = [(70, 105), (600, 105), (70, 425), (600, 425)]
    modes = ["Walking", "Cycling", "Bike", "Car"]
    colors = {"Weighted Dijkstra": "#2673a6", "Pareto label-setting": "#d66b28", "Pareto runtime": "#2673a6"}
    series = [(single_label, left_key)]
    if right_key:
        series.append(("Pareto label-setting", right_key))
    parts = [f'<svg xmlns="http://www.w3.org/2000/svg" width="{width}" height="{height}" viewBox="0 0 {width} {height}">']
    parts.append('<rect width="100%" height="100%" fill="white"/>')
    parts.append(f'<text x="{width/2}" y="34" text-anchor="middle" font-family="Arial" font-size="22" font-weight="bold">{esc(title)}</text>')
    for mi, mode in enumerate(modes):
        x0, y0 = panels[mi]
        plot_l, plot_r, plot_t, plot_b = x0 + 62, x0 + panel_w - 18, y0 + 38, y0 + panel_h - 48
        vals = [num(r, key) for r in rows if r["mode"] == mode for _, key in series]
        vals = [v for v in vals if v is not None]
        ymax = y_max or (max(vals) * 1.18 if vals else 1)
        ymin = 0
        if log:
            ymin = max(1, min(vals) * 0.75) if vals else 1
            ymax = y_max or max(vals) * 1.25
            tr = lambda v: (math.log10(v) - math.log10(ymin)) / (math.log10(ymax) - math.log10(ymin))
            ticks = [v for v in (1, 10, 100, 1000, 10000) if ymin <= v <= ymax]
        else:
            tr = lambda v: v / ymax if ymax else 0
            step = max(1, round(ymax / 4))
            ticks = list(range(0, int(ymax) + 1, step))
        parts.append(f'<text x="{x0+panel_w/2}" y="{y0+17}" text-anchor="middle" font-family="Arial" font-size="17" font-weight="bold">{esc(mode)}</text>')
        for tick in ticks:
            py = plot_b - tr(tick) * (plot_b - plot_t)
            parts.append(f'<line x1="{plot_l}" y1="{py:.1f}" x2="{plot_r}" y2="{py:.1f}" stroke="#d9dee5" stroke-width="1"/>')
            parts.append(f'<text x="{plot_l-8}" y="{py+4:.1f}" text-anchor="end" font-family="Arial" font-size="11" fill="#4b5563">{tick:g}</text>')
        parts.append(f'<line x1="{plot_l}" y1="{plot_t}" x2="{plot_l}" y2="{plot_b}" stroke="#344054"/>')
        parts.append(f'<line x1="{plot_l}" y1="{plot_b}" x2="{plot_r}" y2="{plot_b}" stroke="#344054"/>')
        pair_ids = sorted({int(r["pair_id"]) for r in rows})
        px = {pid: plot_l + (i + 0.5) * (plot_r - plot_l) / len(pair_ids) for i, pid in enumerate(pair_ids)}
        for pid in pair_ids:
            parts.append(f'<text x="{px[pid]:.1f}" y="{plot_b+19}" text-anchor="middle" font-family="Arial" font-size="11">{pid}</text>')
        for label, key in series:
            points = []
            for pid in pair_ids:
                match = next((r for r in rows if r["mode"] == mode and int(r["pair_id"]) == pid), None)
                val = num(match, key) if match else None
                if val is not None:
                    py = plot_b - tr(val) * (plot_b - plot_t)
                    points.append((px[pid], py, val))
            if len(points) >= 2:
                poly = " ".join(f"{x:.1f},{y:.1f}" for x,y,_ in points)
                parts.append(f'<polyline points="{poly}" fill="none" stroke="{colors[label]}" stroke-width="2.5"/>')
            for x,y,val in points:
                parts.append(f'<circle cx="{x:.1f}" cy="{y:.1f}" r="4.5" fill="{colors[label]}"/>')
                parts.append(f'<title>{esc(mode)}; pair {round((x-plot_l)/(plot_r-plot_l)*len(pair_ids)+0.5)}: {val:g}</title>')
        parts.append(f'<text transform="translate({x0+14},{y0+panel_h/2}) rotate(-90)" text-anchor="middle" font-family="Arial" font-size="12">{esc(ylabel)}</text>')
    # Shared legend.
    for i, (label, _) in enumerate(series):
        lx = 380 + i * 250
        parts.append(f'<line x1="{lx}" y1="700" x2="{lx+28}" y2="700" stroke="{colors[label]}" stroke-width="3"/>')
        parts.append(f'<text x="{lx+36}" y="705" font-family="Arial" font-size="13">{esc(label)}</text>')
    parts.append('</svg>')
    (OUT / filename).write_text("\n".join(parts), encoding="utf-8")

chart("Exposure reduction relative to fastest route", "Reduction (%)", "weighted_exposure_reduction_pct", "pareto_exposure_reduction_pct", "exposure-reduction.svg", y_max=25)
chart("Estimated time overhead relative to fastest route", "Overhead (%)", "weighted_time_overhead_pct", "pareto_time_overhead_pct", "time-overhead.svg", y_max=25)
chart("Pareto search compute time", "Compute time (ms, log scale)", "pareto_runtime_ms", None, "pareto-runtime.svg", log=True, single_label="Pareto runtime")

runtime_methods = [
    ("Fastest Dijkstra", "fastest_runtime_ms", "#2673a6"),
    ("A*", "astar_runtime_ms", "#48a078"),
    ("Weighted Dijkstra", "weighted_runtime_ms", "#d18b2c"),
    ("Pareto search", "pareto_runtime_ms", "#d66b28"),
]
runtime_medians = [
    (label, statistics.median(v for r in rows if (v := num(r, key)) is not None), color)
    for label, key, color in runtime_methods
]
width, height = 900, 365
left, right, top = 240, 855, 72
max_runtime = max(value for _, value, _ in runtime_medians) * 1.15
parts = [f'<svg xmlns="http://www.w3.org/2000/svg" width="{width}" height="{height}" viewBox="0 0 {width} {height}">', '<rect width="100%" height="100%" fill="white"/>', f'<text x="{width/2}" y="34" text-anchor="middle" font-family="Arial" font-size="22" font-weight="bold">Median runtime across 24 pair–mode runs</text>']
for i, (label, value, color) in enumerate(runtime_medians):
    y = top + i * 61
    bar_width = value / max_runtime * (right-left)
    parts.append(f'<text x="{left-12}" y="{y+18}" text-anchor="end" font-family="Arial" font-size="13">{esc(label)}</text>')
    parts.append(f'<rect x="{left}" y="{y}" width="{bar_width:.1f}" height="28" fill="{color}"/>')
    parts.append(f'<text x="{left+bar_width+8:.1f}" y="{y+19}" font-family="Arial" font-size="12">{value:.1f} ms</text>')
parts.extend(['<text x="550" y="330" text-anchor="middle" font-family="Arial" font-size="12">Median elapsed compute time (ms)</text>', '</svg>'])
(OUT / "algorithm-runtime-median.svg").write_text("\n".join(parts), encoding="utf-8")

lines = [
    "# Experiment results — Visakhapatnam route comparisons",
    "",
    "## Evaluation set",
    "",
    "Six origin–destination pairs were evaluated in walking, cycling, bike, and car modes (24 pair–mode runs). Each whole-minute time budget was floor(1.2 × the fastest-route time displayed to one decimal place). All runs were freshly captured in the app on 3 December 2026; full CSV exports are archived in source-exports/. The table reports exported modeled metrics, and the UI-recorded snaps are listed in run-capture-manifest.csv.",
    "",
    "Pair 2 is the initially proposed Vignan, Duvvada → RK Beach trip, which was rerun after mode-specific road snapping became available. Walking and cycling snapped 201 m from Vignan and 4 m from RK Beach; bike and car snapped 24 m and 17 m. The displayed connectors make these offsets visible.",
    "",
    "## Results table",
    "",
    "| Pair | Mode | Budget (min) | Fastest time (min) | Weighted time (min) | Weighted cost reduction (%) | Pareto time (min) | Pareto cost reduction (%) | Frontier |",
    "|---|---|---:|---:|---:|---:|---:|---:|---|",
]
for r in rows:
    frontier = f'{r["pareto_frontier_size"]} ({r["pareto_search_status"]})' if r["pareto_frontier_size"].strip() else r["pareto_search_status"]
    lines.append("| {pid}. {origin} → {destination} | {mode} | {budget} | {fast} | {weighted} | {wred} | {pareto} | {pred} | {frontier} |".format(
        pid=r["pair_id"], origin=r["origin"], destination=r["destination"], mode=r["mode"], budget=r["budget_min"], fast=fmt(num(r,"fastest_time_min")), weighted=fmt(num(r,"weighted_time_min")), wred=fmt(num(r,"weighted_exposure_reduction_pct")), pareto=fmt(num(r,"pareto_time_min")), pred=fmt(num(r,"pareto_exposure_reduction_pct")), frontier=frontier))

method_specs = [
    ("Fastest Dijkstra", "fastest_time_min", "fastest_exposure", "fastest_runtime_ms"),
    ("A* (same fastest-time objective)", "astar_time_min", "astar_exposure", "astar_runtime_ms"),
    ("Pollution-weighted Dijkstra", "weighted_time_min", "weighted_exposure", "weighted_runtime_ms"),
    ("Pareto-selected route", "pareto_time_min", "pareto_exposure", "pareto_runtime_ms"),
]
method_lines = [
    "",
    "## Across-method summary",
    "",
    "These medians pool trips and modes and are descriptive. Pareto values include only runs where the app confirmed a distinct candidate.",
    "",
    "| Method | Cases | Median estimated time (min) | Median modeled-cost reduction vs fastest (%) | Median runtime (ms) |",
    "|---|---:|---:|---:|---:|",
]
for label, time_key, exposure_key, runtime_key in method_specs:
    valid = [r for r in rows if num(r, time_key) is not None]
    reductions = [
        (num(r, "fastest_exposure") - num(r, exposure_key)) / num(r, "fastest_exposure") * 100
        for r in valid
    ]
    method_lines.append(
        f"| {label} | {len(valid)} | {statistics.median(num(r, time_key) for r in valid):.1f} | "
        f"{statistics.median(reductions):.1f} | {statistics.median(num(r, runtime_key) for r in valid):.1f} |"
    )
method_lines += [
    "",
    "A* and fastest Dijkstra optimize the same estimated-time objective. Their route quality is expected to match; runtime compares the implementations rather than different optimization goals.",
    "",
]

lines += [
    *method_lines,
    "",
    "## Figures",
    "",
    "![Exposure reduction by method, mode, and pair](figures/exposure-reduction.svg)",
    "",
    "**Figure 1.** UI-reported relative modeled exposure-cost reduction versus the fastest route. These scores are not measured concentrations or inhaled dose.",
    "",
    "![Estimated travel-time overhead by method, mode, and pair](figures/time-overhead.svg)",
    "",
    "**Figure 2.** Estimated travel-time overhead relative to the fastest route. Pareto points are absent where the capped search did not confirm a distinct route.",
    "",
    "![Pareto search runtime by mode and pair](figures/pareto-runtime.svg)",
    "",
    "**Figure 3.** UI-reported Pareto-search runtime in milliseconds (log scale). Walking runs marked partial reached the 20,000-label cap; their runtime and frontier are not directly comparable to completed exact searches.",
    "",
    "![Median runtime by method](figures/algorithm-runtime-median.svg)",
    "",
    "**Figure 4.** Median measured compute time by method across the 24 runs. Browser timings come from one session and can vary with machine load.",
    "",
    "## Interpretation and limitations",
    "",
    "The pollution-weighted route and the Pareto-selected route often reduce modeled exposure cost compared with the fastest route, with varying time overhead. The Pareto selection does not always improve on the scalarized weighted route: for example, the CMR Central → Simhachalam cycling and bike cases have higher recorded exposure cost on the selected Pareto route than on the weighted route. These differences should be reported as observed implementation outcomes, not as proof of algorithm superiority.",
    "",
    "The route-cost values are relative model scores using a 10 km CREA PM₂.₅ background grid and heuristic OSM road-class factors. They are not roadside measurements, personal exposure, or inhaled dose. Travel times are modeled rather than observed. No live traffic feed was used. Walking Pareto runs that hit the label cap are incomplete, so they cannot establish the exact frontier or the absence of a better route.",
    "",
    "### Data capture status",
    "",
    "experiment-results.csv and run-capture-manifest.csv are rebuilt from all 24 archived app CSV exports by rebuild_results_from_exports.py. The exports retain method times, modeled costs, distances, route-node sequences, Pareto completion/cap data, and runtime. Snap distances were recorded from the UI and are listed in the manifest. Earlier duplicate exports are preserved in source-exports/earlier-exports/. Blank Pareto cells mean no distinct candidate was confirmed, not zero exposure.",
    "",
]
(ROOT / "results-analysis.md").write_text("\n".join(lines), encoding="utf-8")
print(f"Wrote {len(rows)} result rows, {len(lines)} report lines, and 4 SVG figures.")

