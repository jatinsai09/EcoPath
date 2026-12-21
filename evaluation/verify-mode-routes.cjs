const fs = require("fs");
const html = fs.readFileSync("public/index.html", "utf8");
function extract(name) {
  const i = html.lastIndexOf("function " + name + "(");
  if (i < 0) throw Error("missing " + name);
  let depth = 0,
    b = html.indexOf("{", i);
  for (let j = b; j < html.length; j++) {
    if (html[j] === "{") depth++;
    else if (html[j] === "}" && --depth === 0) return html.slice(i, j + 1);
  }
  throw Error("unclosed " + name);
}
const helperStart = html.indexOf("const oneWayCode="),
  helperEnd = html.indexOf("function nearest(", helperStart);
  accessSource = html.slice(helperStart, helperEnd);
const isMotor = extract("isMotorMode");
const isMotorModeFn = new Function(isMotor + "\nreturn isMotorMode;")();
const accessFactory = new Function(
  "currentMode",
  isMotor +
    "\n" +
    accessSource +
    "\nreturn {oneWayCode,reversedDirection,edgeAllowed};",
);
const d = require("../data/osm-roads.json"),
  graph = new Map(),
  coordinates = new Map(),
  key = (p) => p.lat.toFixed(6) + "," + p.lon.toFixed(6),
  access = accessFactory("Car");
for (const w of d.elements) {
  const tags = w.tags || {},
    pts = w.geometry || [],
    highway = tags.highway || "road",
    roundabout = tags.junction === "roundabout" || tags.junction === "circular",
    oneway = access.oneWayCode(tags.oneway, roundabout),
    onewayBicycle =
      tags["oneway:bicycle"] === undefined
        ? oneway
        : access.oneWayCode(tags["oneway:bicycle"]),
    onewayFoot =
      tags["oneway:foot"] === undefined
        ? 0
        : access.oneWayCode(tags["oneway:foot"]);
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1],
      b = pts[i],
      u = key(a),
      v = key(b),
      km = Math.hypot(
        (b.lon - a.lon) * 111.32 * Math.cos((a.lat * Math.PI) / 180),
        (b.lat - a.lat) * 111.32,
      ),
      e = {
        to: v,
        km,
        highway,
        oneway,
        onewayBicycle,
        onewayFoot,
        access: tags.access,
        motorVehicle: tags.motor_vehicle,
        motorCar: tags.motorcar,
        motorcycle: tags.motorcycle,
        vehicle: tags.vehicle,
        bicycle: tags.bicycle,
        foot: tags.foot,
      };
    coordinates.set(u, { lat: a.lat, lon: a.lon });
    coordinates.set(v, { lat: b.lat, lon: b.lon });
    if (!graph.has(u)) graph.set(u, []);
    if (!graph.has(v)) graph.set(v, []);
    graph.get(u).push(e);
    graph
      .get(v)
      .push({
        ...e,
        to: u,
        oneway: access.reversedDirection(oneway),
        onewayBicycle: access.reversedDirection(onewayBicycle),
        onewayFoot: access.reversedDirection(onewayFoot),
      });
  }
}
let largest = [];
const unseen = new Set(graph.keys());
while (unseen.size) {
  const q = [unseen.values().next().value];
  unseen.delete(q[0]);
  for (let i = 0; i < q.length; i++)
    for (const e of graph.get(q[i]) || [])
      if (unseen.delete(e.to)) q.push(e.to);
  if (q.length > largest.length) largest = q;
}
const main = new Set(largest);
function snap(lat, lon, mode) {
  let best = null,
    md = Infinity;
  for (const [k, p] of coordinates) {
    if (
      !main.has(k) ||
      !(graph.get(k) || []).some((e) => access.edgeAllowed(e, mode))
    )
      continue;
    const z = Math.hypot(
      (p.lon - lon) * 111320 * Math.cos((lat * Math.PI) / 180),
      (p.lat - lat) * 111320,
    );
    if (z < md) {
      md = z;
      best = k;
    }
  }
  return { node: best, meters: md };
}
const getRuntime = new Function(
  "graph",
  "coordinates",
  "currentMode",
  "cost",
  "edgeAllowed",
  "isMotorMode",
  [
    "heapPush",
    "heapPop",
    "weights",
    "fastest",
    "aStar",
    "lowerBoundToTarget",
    "timeToTarget",
    "exposureToTarget",
    "weightedDijkstra",
    "paretoLabelSearch",
  ]
    .map(extract)
    .join("\n") +
    "\nreturn {fastest,aStar,weightedDijkstra,paretoLabelSearch};",
);
const makeCost = new Function(
  "airReading",
  extract("weights") + "\nreturn weights;",
)(41);
const spots = {
  Simha: [17.7452, 83.2208],
  RK: [17.7113339, 83.3182993],
  Dwaraka: [17.7238524, 83.3069688],
  Gaju: [17.7004155, 83.216769],
};
for (const mode of ["Car", "Bike", "Cycling", "Walking"])
  for (const [a, b, budget] of [
    ["Simha", "RK", 60],
    ["Simha", "Gaju", 60],
  ]) {
    const s = snap(...spots[a], mode),
      t = snap(...spots[b], mode);
    if (!s.node || !t.node) {
      console.log(JSON.stringify({ mode, pair: a + "-" + b, noSnap: true }));
      continue;
    }
    const cost = makeCost(mode),
      runtime = getRuntime(
        graph,
        coordinates,
        mode,
        cost,
        access.edgeAllowed,
        isMotorModeFn,
      ),
      f = runtime.fastest(s.node, t.node, cost);
    if (!f) {
      console.log(
        JSON.stringify({
          mode,
          pair: a + "-" + b,
          noRoute: true,
          snap: [Math.round(s.meters), Math.round(t.meters)],
        }),
      );
      continue;
    }
    const astar = runtime.aStar(s.node, t.node, cost),
      w = runtime.weightedDijkstra(s.node, t.node, cost, (e) => {
        const x = cost(e);
        return x.time + (4 * x.exposure) / 41;
      }),
      ex = runtime.weightedDijkstra(
        s.node,
        t.node,
        cost,
        (e) => cost(e).exposure,
      ),
      c = runtime.weightedDijkstra(s.node, t.node, cost, (e) => {
        const x = cost(e);
        return x.time + (64 * x.exposure) / 41;
      }),
      p = runtime.paretoLabelSearch(s.node, t.node, budget, cost, [
        f,
        w,
        ex,
        c,
      ]),
      sig = (x) => x?.nodes?.join(">"),
      fex = f.edges.reduce((sum, e) => sum + cost(e).exposure, 0),
      clean = p.frontier
        .filter(
          (x) => x.exposure < fex && sig(x) !== sig(f) && sig(x) !== sig(w),
        )
        .sort((x, y) => x.exposure - y.exposure || x.time - y.time)[0];
    console.log(
      JSON.stringify({
        mode,
        pair: a + "-" + b,
        snap: [Math.round(s.meters), Math.round(t.meters)],
        fast: +f.time.toFixed(1),
        astar: +astar.time.toFixed(1),
        astarSame: astar.nodes.join(">") === f.nodes.join(">"),
        paretoRoutes: p.frontier.length,
        paretoMinExposureTime: clean && +clean.time.toFixed(1),
        reduction: clean && Math.round((1 - clean.exposure / fex) * 100),
        expanded: p.labelsExpanded,
      }),
    );
  }
