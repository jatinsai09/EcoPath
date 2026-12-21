import gzip
import json
import xml.etree.ElementTree as ET
from pathlib import Path

source_path = Path("datasets/vizag.osm.gz")
output_path = Path("data/osm-roads.json")
ways = []
needed_nodes = set()

with gzip.open(source_path, "rb") as stream:
    for _, element in ET.iterparse(stream, events=("end",)):
        if element.tag == "way":
            tags = {tag.attrib["k"]: tag.attrib["v"] for tag in element.findall("tag")}
            if "highway" in tags:
                refs = [node.attrib["ref"] for node in element.findall("nd")]
                if len(refs) > 1:
                    ways.append((element.attrib["id"], tags, refs))
                    needed_nodes.update(refs)
        element.clear()

coordinates = {}
with gzip.open(source_path, "rb") as stream:
    for _, element in ET.iterparse(stream, events=("end",)):
        if element.tag == "node" and element.attrib["id"] in needed_nodes:
            coordinates[element.attrib["id"]] = {
                "lat": float(element.attrib["lat"]),
                "lon": float(element.attrib["lon"]),
            }
        element.clear()

elements = []
missing_ways = 0
for identifier, tags, refs in ways:
    geometry = [coordinates.get(ref) for ref in refs]
    if any(point is None for point in geometry):
        missing_ways += 1
        continue
    elements.append(
        {
            "type": "way",
            "id": int(identifier),
            "tags": tags,
            "geometry": geometry,
        }
    )

result = {
    "version": 0.6,
    "generator": "BBBike OSM extract converted for CleanRoute",
    "elements": elements,
}
output_path.write_text(json.dumps(result, separators=(",", ":")), encoding="utf-8")
print(
    json.dumps(
        {
            "ways": len(elements),
            "missingWays": missing_ways,
            "referencedNodes": len(needed_nodes),
            "jsonBytes": output_path.stat().st_size,
            "latRange": [
                min(point["lat"] for point in coordinates.values()),
                max(point["lat"] for point in coordinates.values()),
            ],
            "lonRange": [
                min(point["lon"] for point in coordinates.values()),
                max(point["lon"] for point in coordinates.values()),
            ],
        }
    )
)
