const fs = require("fs");
const html = fs.readFileSync("public/index.html", "utf8");
const extract = (name) => {
  const start = html.indexOf("function " + name + "(");
  if (start < 0) throw Error("missing " + name);
  const brace = html.indexOf("{", start);
  let depth = 0;
  for (let i = brace; i < html.length; i++) {
    if (html[i] === "{") depth++;
    else if (html[i] === "}" && --depth === 0) return html.slice(start, i + 1);
  }
  throw Error("unclosed " + name);
};
const helper = [
  "heapPush",
  "heapPop",
  "isMotorMode",
  "lowerBoundToTarget",
  "timeToTarget",
  "exposureToTarget",
  "fastest",
  "weightedDijkstra",
  "paretoLabelSearch",
]
  .map(extract)
  .join("\n");
const d = require("../data/osm-roads.json"),
  graph = new Map(),
  coordinates = new Map(),
  key = (p) => p.lat.toFixed(6) + "," + p.lon.toFixed(6);
for (const w of d.elements)
  for (let i = 1; i < w.geometry.length; i++) {
    const a = w.geometry[i - 1],
      b = w.geometry[i],
      u = key(a),
      v = key(b),
      km = Math.hypot(
        (b.lon - a.lon) * 111.32 * Math.cos((a.lat * Math.PI) / 180),
        (b.lat - a.lat) * 111.32,
      ),
      oneway = w.tags?.oneway === "yes" ? 1 : w.tags?.oneway === "-1" ? -1 : 0,
      e = { to: v, km, highway: w.tags?.highway || "road", oneway };
    coordinates.set(u, { lat: a.lat, lon: a.lon });
    coordinates.set(v, { lat: b.lat, lon: b.lon });
    if (!graph.has(u)) graph.set(u, []);
    if (!graph.has(v)) graph.set(v, []);
    graph.get(u).push(e);
    graph
      .get(v)
      .push({ ...e, to: u, oneway: oneway === 1 ? -1 : oneway === -1 ? 1 : 0 });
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
function snap(lat, lon) {
  let best = null,
    md = Infinity;
  for (const [k, p] of coordinates) {
    if (!main.has(k)) continue;
    const z = Math.hypot(
      (p.lon - lon) * 111320 * Math.cos((lat * Math.PI) / 180),
      (p.lat - lat) * 111320,
    );
    if (z < md) {
      md = z;
      best = k;
    }
  }
  return best;
}
const sf = {
    primary: 1.35,
    secondary: 1.1,
    tertiary: 1,
    unclassified: 0.9,
    residential: 0.8,
    service: 0.65,
  },
  pf = {
    primary: 1.45,
    secondary: 1.25,
    tertiary: 1.05,
    unclassified: 0.9,
    residential: 0.75,
    service: 0.7,
  },
  cost = (e) => {
    const time = (e.km / (18 * (sf[e.highway] || 0.9))) * 60;
    return { time, exposure: time * (pf[e.highway] || 1) * 41 };
  };
const run = new Function(
  "graph",
  "coordinates",
  "currentMode",
  "cost",
  "start",
  "end",
  "budget",
  "seedRoutes",
  helper + "\nreturn paretoLabelSearch(start,end,budget,cost,seedRoutes)",
);
for (const [name, from, to, budget] of [
  ["Simha-Dwaraka", [17.7452, 83.2208], [17.7238524, 83.3069688], 34.2],
  ["Simha-RK", [17.7452, 83.2208], [17.7113339, 83.3182993], 39.7],
  ["Simha-Gajuwaka", [17.7452, 83.2208], [17.7004155, 83.216769], 42.5],
]) {
  const start = snap(...from),
    end = snap(...to),
    seeds = new Function(
      "graph",
      "coordinates",
      "currentMode",
      "cost",
      "start",
      "end",
      helper +
        "\nconst f=fastest(start,end,cost),w=weightedDijkstra(start,end,cost,e=>{const z=cost(e);return z.time+4*z.exposure/41}),x=weightedDijkstra(start,end,cost,e=>cost(e).exposure),c=weightedDijkstra(start,end,cost,e=>{const z=cost(e);return z.time+64*z.exposure/41});return [f,w,x,c]",
    )(graph, coordinates, "Car", cost, start, end),
    res = run(graph, coordinates, "Car", cost, start, end, budget, seeds),
    sig = (x) => x?.nodes?.join(">"),
    fastExp = seeds[0].edges.reduce((a, e) => a + cost(e).exposure, 0),
    selected = res.frontier
      .filter(
        (x) =>
          x.exposure < fastExp &&
          sig(x) !== sig(seeds[0]) &&
          sig(x) !== sig(seeds[1]),
      )
      .sort((a, b) => a.exposure - b.exposure || a.time - b.time)[0];
  console.log(
    JSON.stringify({
      pair: name,
      budget,
      frontier: res.frontier.length,
      expanded: res.labelsExpanded,
      paretoTime: selected && +selected.time.toFixed(1),
      reduction:
        selected && Math.round((1 - selected.exposure / fastExp) * 100),
      distinctFast: !!selected && sig(selected) !== sig(seeds[0]),
      distinctWeighted: !!selected && sig(selected) !== sig(seeds[1]),
    }),
  );
}
