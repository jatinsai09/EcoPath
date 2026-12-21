"""Rebuild the study summary and capture manifest from archived app exports."""
from __future__ import annotations

import csv
from pathlib import Path

ROOT = Path(__file__).resolve().parent
EXPORTS = ROOT / "source-exports"
SUMMARY = ROOT / "experiment-results.csv"
MANIFEST = ROOT / "run-capture-manifest.csv"
CHECKLIST = ROOT / "missing-exports-checklist.csv"
CAPTURE_DATE = "2026-12-03"

# Snap distances were read from the app status immediately after each export.
SNAPS = {
    1: {"Walking": (33, 100), "Cycling": (33, 100), "Bike": (33, 100), "Car": (33, 100)},
    2: {"Walking": (201, 4), "Cycling": (201, 4), "Bike": (24, 17), "Car": (24, 17)},
    3: {"Walking": (37, 35), "Cycling": (37, 35), "Bike": (53, 35), "Car": (53, 35)},
    4: {"Walking": (9, 10), "Cycling": (9, 10), "Bike": (9, 10), "Car": (9, 10)},
    5: {"Walking": (73, 8), "Cycling": (73, 8), "Bike": (73, 35), "Car": (73, 35)},
    6: {"Walking": (8, 36), "Cycling": (8, 36), "Bike": (14, 38), "Car": (14, 38)},
}

FILES = {
    (1, "Walking"): "pair1-walking.csv",
    (1, "Cycling"): "pair1-cycling.csv",
    (1, "Bike"): "pair1-bike.csv",
    (1, "Car"): "pair1-car.csv",
    (2, "Walking"): "pair2-walking.csv",
    (2, "Cycling"): "pair2-cycling.csv",
    (2, "Bike"): "pair2-bike.csv",
    (2, "Car"): "pair2-car.csv",
    (3, "Walking"): "pair3-walking.csv",
    (3, "Cycling"): "pair3-cycling.csv",
    (3, "Bike"): "pair3-bike.csv",
    (3, "Car"): "pair3-car.csv",
    (4, "Walking"): "pair4-walking.csv",
    (4, "Cycling"): "pair4-cycling.csv",
    (4, "Bike"): "pair4-bike.csv",
    (4, "Car"): "pair4-car.csv",
    (5, "Walking"): "pair5-walking.csv",
    (5, "Cycling"): "pair5-cycling.csv",
    (5, "Bike"): "pair5-bike.csv",
    (5, "Car"): "pair5-car.csv",
    (6, "Walking"): "pair6-walking.csv",
    (6, "Cycling"): "pair6-cycling.csv",
    (6, "Bike"): "pair6-bike.csv",
    (6, "Car"): "pair6-car.csv",
}

PAIR_LABELS = {
    1: ("SVLN ZP High School", "ACA-VDCA Cricket Stadium"),
    2: ("Vignan, Duvvada", "RK Beach"),
    3: ("CMR Central", "APSRTC Simhachalam Bus Depot"),
    4: ("Fairfield by Marriott", "Jagadamba Junction"),
    5: ("Inorbit Mall", "Tenneti Park"),
    6: ("Sampath Vinayaka Temple", "INS Kursura Museum"),
}


def as_float(row: dict[str, str], key: str) -> float | None:
    value = (row.get(key) or "").strip()
    return float(value) if value else None


def fmt(value: float | int | None) -> str:
    return "" if value is None else str(value)


def read_export(path: Path) -> list[dict[str, str]]:
    with path.open(newline="", encoding="utf-8-sig") as stream:
        return list(csv.DictReader(stream))


def by_algorithm(rows: list[dict[str, str]], label: str) -> dict[str, str]:
    return next(row for row in rows if row["algorithm"] == label)


summary_fields = [
    "pair_id", "origin", "destination", "selected_origin_osm", "selected_destination_osm",
    "mode", "budget_min", "snap_start_m", "snap_end_m",
    "fastest_distance_km", "fastest_time_min", "fastest_exposure", "fastest_runtime_ms",
    "astar_distance_km", "astar_time_min", "astar_exposure", "astar_runtime_ms",
    "weighted_distance_km", "weighted_time_min", "weighted_exposure",
    "weighted_exposure_reduction_pct", "weighted_time_overhead_pct", "weighted_runtime_ms",
    "pareto_distance_km", "pareto_time_min", "pareto_exposure",
    "pareto_exposure_reduction_pct", "pareto_time_overhead_pct", "pareto_runtime_ms",
    "pareto_frontier_size", "pareto_search_status", "pareto_search_label_cap",
    "pareto_labels_expanded", "pareto_max_labels_at_node", "pareto_selected_route_nodes",
    "source_export", "capture_date", "notes",
]
manifest_fields = [
    "capture_date", "pair_id", "origin", "destination", "mode", "budget_min",
    "snap_start_m", "snap_end_m", "pareto_search_status", "pareto_frontier_size",
    "labels_expanded", "source_export", "crea_pm25_period_start", "crea_pm25_period_end",
    "crea_pm25_grid_resolution_km", "osm_extract_date", "notes",
]

summary_rows: list[dict[str, str]] = []
manifest_rows: list[dict[str, str]] = []
for (pair_id, mode), filename in FILES.items():
    source = EXPORTS / filename
    rows = read_export(source)
    fastest = by_algorithm(rows, "Fastest Dijkstra")
    astar = by_algorithm(rows, "A* (fastest objective)")
    weighted = by_algorithm(rows, "Pollution-weighted Dijkstra")
    pareto_primary = next(row for row in rows if row["algorithm"].startswith("Pareto label-setting"))
    pareto_paths = [row for row in rows if row["algorithm"].startswith("Pareto frontier ")]

    fastest_nodes = fastest.get("route_node_sequence", "")
    weighted_nodes = weighted.get("route_node_sequence", "")
    fast_exposure = as_float(fastest, "modeled_exposure_cost_relative_units")
    candidates = []
    for path in pareto_paths:
        exposure = as_float(path, "modeled_exposure_cost_relative_units")
        time = as_float(path, "estimated_travel_time_min")
        nodes = path.get("route_node_sequence", "")
        if exposure is not None and time is not None and exposure < (fast_exposure or 0) and nodes not in {fastest_nodes, weighted_nodes}:
            candidates.append((exposure, time, path))
    selected = min(candidates, default=(None, None, None), key=lambda item: (item[0], item[1]))[2]
    snap_start, snap_end = SNAPS[pair_id][mode]
    selected_origin = rows[0]["start"]
    selected_destination = rows[0]["destination"]
    origin, destination = PAIR_LABELS[pair_id]
    status = "Exact" if pareto_primary.get("pareto_search_complete", "").lower() == "true" else "Partial (label cap reached)"
    if selected is None and status != "Exact":
        status = "Partial (label cap reached; no distinct route confirmed)"

    summary = {
        "pair_id": str(pair_id), "origin": origin, "destination": destination, "mode": mode,
        "budget_min": rows[0]["time_budget_min"], "snap_start_m": str(snap_start), "snap_end_m": str(snap_end),
        "fastest_distance_km": fastest.get("distance_km", ""),
        "fastest_time_min": fastest.get("estimated_travel_time_min", ""),
        "fastest_exposure": fastest.get("modeled_exposure_cost_relative_units", ""),
        "fastest_runtime_ms": fastest.get("execution_ms", ""),
        "astar_distance_km": astar.get("distance_km", ""),
        "astar_time_min": astar.get("estimated_travel_time_min", ""),
        "astar_exposure": astar.get("modeled_exposure_cost_relative_units", ""),
        "astar_runtime_ms": astar.get("execution_ms", ""),
        "weighted_distance_km": weighted.get("distance_km", ""),
        "weighted_time_min": weighted.get("estimated_travel_time_min", ""),
        "weighted_exposure": weighted.get("modeled_exposure_cost_relative_units", ""),
        "weighted_exposure_reduction_pct": weighted.get("exposure_reduction_vs_fastest_percent", ""),
        "weighted_time_overhead_pct": weighted.get("time_overhead_percent", ""),
        "weighted_runtime_ms": weighted.get("execution_ms", ""),
        "pareto_distance_km": selected.get("distance_km", "") if selected else "",
        "pareto_time_min": selected.get("estimated_travel_time_min", "") if selected else "",
        "pareto_exposure": selected.get("modeled_exposure_cost_relative_units", "") if selected else "",
        "pareto_exposure_reduction_pct": selected.get("exposure_reduction_vs_fastest_percent", "") if selected else "",
        "pareto_time_overhead_pct": selected.get("time_overhead_percent", "") if selected else "",
        "pareto_runtime_ms": pareto_primary.get("execution_ms", ""),
        "pareto_frontier_size": pareto_primary.get("pareto_frontier_size", ""),
        "pareto_search_status": status,
        "pareto_search_label_cap": pareto_primary.get("pareto_search_label_cap", ""),
        "pareto_labels_expanded": pareto_primary.get("pareto_labels_expanded", ""),
        "pareto_max_labels_at_node": pareto_primary.get("pareto_max_labels_at_node", ""),
        "pareto_selected_route_nodes": selected.get("route_node_sequence", "") if selected else "",
        "selected_origin_osm": selected_origin, "selected_destination_osm": selected_destination,
        "source_export": filename, "capture_date": CAPTURE_DATE,
        "notes": "Fresh browser export; scores are modeled relative costs, not measured dose.",
    }
    summary_rows.append(summary)
    metadata = rows[0]
    manifest_rows.append({
        "capture_date": CAPTURE_DATE, "pair_id": str(pair_id), "origin": selected_origin, "destination": selected_destination,
        "mode": mode, "budget_min": rows[0]["time_budget_min"], "snap_start_m": str(snap_start),
        "snap_end_m": str(snap_end), "pareto_search_status": status,
        "pareto_frontier_size": pareto_primary.get("pareto_frontier_size", ""),
        "labels_expanded": pareto_primary.get("pareto_labels_expanded", ""), "source_export": filename,
        "crea_pm25_period_start": metadata.get("crea_pm25_period_start", ""),
        "crea_pm25_period_end": metadata.get("crea_pm25_period_end", ""),
        "crea_pm25_grid_resolution_km": metadata.get("crea_pm25_grid_resolution_km", ""),
        "osm_extract_date": metadata.get("osm_extract_date", ""),
        "notes": "Selected place labels and snap distances recorded from app; Pareto completion is recorded per run.",
    })

for target, fields, records in (
    (SUMMARY, summary_fields, summary_rows),
    (MANIFEST, manifest_fields, manifest_rows),
):
    with target.open("w", newline="", encoding="utf-8") as stream:
        writer = csv.DictWriter(stream, fieldnames=fields)
        writer.writeheader()
        writer.writerows(records)

print(f"Rebuilt {len(summary_rows)} pair–mode rows from {len(FILES)} raw exports.")
print(f"Wrote {SUMMARY.name} and {MANIFEST.name}.")

with CHECKLIST.open("w", newline="", encoding="utf-8") as stream:
    fields = ["pair_id", "origin", "destination", "mode", "budget_min", "expected_export", "status"]
    writer = csv.DictWriter(stream, fieldnames=fields)
    writer.writeheader()
    for row in manifest_rows:
        writer.writerow({
            "pair_id": row["pair_id"],
            "origin": row["origin"],
            "destination": row["destination"],
            "mode": row["mode"],
            "budget_min": row["budget_min"],
            "expected_export": row["source_export"],
            "status": "Captured",
        })
print(f"Wrote {CHECKLIST.name} with {len(manifest_rows)} captured exports.")
