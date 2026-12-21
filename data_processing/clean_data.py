import json
import math
from pathlib import Path


data = json.loads(Path("data/osm-roads.json").read_text())
graph = {}
coordinates = {}
for way in data["elements"]:
    points = way["geometry"]
    for first, second in zip(points, points[1:]):
        u = (first["lat"], first["lon"])
        v = (second["lat"], second["lon"])
        coordinates[u] = first
        coordinates[v] = second
        graph.setdefault(u, []).append(v)
        graph.setdefault(v, []).append(u)

unseen = set(graph)
largest_component = []
while unseen:
    start = unseen.pop()
    queue = [start]
    component = [start]
    for node in queue:
        for neighbor in graph[node]:
            if neighbor in unseen:
                unseen.remove(neighbor)
                queue.append(neighbor)
                component.append(neighbor)
    if len(component) > len(largest_component):
        largest_component = component

main_component = set(largest_component)


def snap(name, latitude, longitude):
    best = min(
        main_component,
        key=lambda point: math.hypot(
            (point[1] - longitude) * 111320 * math.cos(math.radians(latitude)),
            (point[0] - latitude) * 111320,
        ),
    )
    distance = math.hypot(
        (best[1] - longitude) * 111320 * math.cos(math.radians(latitude)),
        (best[0] - latitude) * 111320,
    )
    return {"place": name, "snap_m": round(distance), "road": best}


places = [
    ("Airport", 17.721178, 83.224717),
    ("Simhachalam Railway Station", 17.7452, 83.2208),
    ("RK Beach", 17.7113339, 83.3182993),
    ("Gajuwaka", 17.7004155, 83.216769),
    ("Pendurthi Railway Station", 17.814079, 83.195277),
    ("Rushikonda Beach", 17.78, 83.38),
    ("Steel Plant area", 17.63, 83.17),
    ("Dwaraka Bus Station", 17.7238524, 83.3069688),
]
print(
    json.dumps(
        {
            "wayCount": len(data["elements"]),
            "nodes": len(graph),
            "largestComponentNodes": len(main_component),
            "componentPct": round(100 * len(main_component) / len(graph), 1),
            "bounds": [
                min(point[0] for point in coordinates),
                min(point[1] for point in coordinates),
                max(point[0] for point in coordinates),
                max(point[1] for point in coordinates),
            ],
            "snaps": [snap(*place) for place in places],
        },
        separators=(",", ":"),
    )
)
