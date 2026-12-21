const d = require("../data/osm-roads.json"),
  graph = new Map(),
  coords = new Map(),
  key = (p) => p.lat.toFixed(6) + "," + p.lon.toFixed(6);
for (const w of d.elements)
  for (let i = 1; i < (w.geometry || []).length; i++) {
    const a = w.geometry[i - 1],
      b = w.geometry[i],
      u = key(a),
      v = key(b);
    coords.set(u, a);
    coords.set(v, b);
    const dx = (b.lon - a.lon) * 111.32 * Math.cos((a.lat * Math.PI) / 180),
      dy = (b.lat - a.lat) * 111.32,
      km = Math.hypot(dx, dy),
      one = w.tags?.oneway === "yes" ? 1 : w.tags?.oneway === "-1" ? -1 : 0,
      hw = w.tags?.highway || "road",
      e = { to: v, km, one, hw };
    if (!graph.has(u)) graph.set(u, []);
    if (!graph.has(v)) graph.set(v, []);
    graph.get(u).push(e);
    graph
      .get(v)
      .push({ ...e, to: u, one: one === 1 ? -1 : one === -1 ? 1 : 0 });
  }
let largest = [];
const unseen = new Set(graph.keys());
while (unseen.size) {
  const seed = unseen.values().next().value,
    part = [seed];
  unseen.delete(seed);
  for (let i = 0; i < part.length; i++)
    for (const e of graph.get(part[i]) || [])
      if (unseen.delete(e.to)) part.push(e.to);
  if (part.length > largest.length) largest = part;
}
const main = new Set(largest);
function snap(t) {
  let best = null,
    dist = Infinity;
  for (const [k, p] of coords)
    if (main.has(k)) {
      const dx = (p.lon - t[1]) * 111320 * Math.cos((t[0] * Math.PI) / 180),
        dy = (p.lat - t[0]) * 111320,
        z = Math.hypot(dx, dy);
      if (z < dist) {
        dist = z;
        best = k;
      }
    }
  return { node: best, meters: dist };
}
function push(h, x) {
  h.push(x);
  let i = h.length - 1;
  while (i) {
    const p = (i - 1) >> 1;
    if (h[p].cost <= x.cost) break;
    h[i] = h[p];
    i = p;
  }
  h[i] = x;
}
function pop(h) {
  const r = h[0],
    x = h.pop();
  if (h.length) {
    let i = 0;
    while (true) {
      let c = i * 2 + 1;
      if (c >= h.length) break;
      if (c + 1 < h.length && h[c + 1].cost < h[c].cost) c++;
      if (h[c].cost >= x.cost) break;
      h[i] = h[c];
      i = c;
    }
    h[i] = x;
  }
  return r;
}
const mode = "Car",
  base = 18,
  sf = {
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
  };
const w = (e) => {
  const time = (e.km / (base * (sf[e.hw] || 0.9))) * 60;
  return { time, exp: time * (pf[e.hw] || 1) * 41 };
};
function run(s, t, budget, type) {
  const dist = new Map([[s, 0]]),
    prev = new Map(),
    heap = [],
    labels = new Map(),
    start = { node: s, time: 0, exp: 0, cost: 0, prev: null, via: null };
  if (type === "pareto") {
    labels.set(s, [start]);
    push(heap, start);
    let n = 0;
    while (heap.length && n < 100000) {
      const c = pop(heap);
      if (!(labels.get(c.node) || []).includes(c)) continue;
      if (c.node === t) {
        const path = [],
          edges = [];
        for (let z = c; z; z = z.prev) {
          path.unshift(z.node);
          if (z.via) edges.unshift(z.via);
        }
        return { path, edges, time: c.time, exp: c.exp, capped: false };
      }
      n++;
      for (const e of graph.get(c.node) || []) {
        if (e.one === -1) continue;
        const z = w(e),
          time = c.time + z.time;
        if (time > budget) continue;
        const exp = c.exp + z.exp,
          old = labels.get(e.to) || [];
        if (old.some((x) => x.time <= time && x.exp <= exp)) continue;
        const cand = { node: e.to, time, exp, cost: exp, prev: c, via: e };
        labels.set(
          e.to,
          old.filter((x) => !(time <= x.time && exp <= x.exp)).concat(cand),
        );
        push(heap, cand);
      }
    }
    return { capped: heap.length > 0 };
  }
  const score = (e) => {
    const z = w(e);
    return type === "fast" ? z.time : z.time + (3 * z.exp) / 41;
  };
  push(heap, { node: s, cost: 0 });
  while (heap.length) {
    const c = pop(heap);
    if (c.cost !== dist.get(c.node)) continue;
    if (c.node === t) break;
    for (const e of graph.get(c.node) || []) {
      if (e.one === -1) continue;
      const n = c.cost + score(e);
      if (n < (dist.get(e.to) ?? Infinity)) {
        dist.set(e.to, n);
        prev.set(e.to, { node: c.node, e });
        push(heap, { node: e.to, cost: n });
      }
    }
  }
  if (!dist.has(t)) return null;
  const path = [t],
    edges = [];
  for (let n = t; n !== s; ) {
    const p = prev.get(n);
    edges.unshift(p.e);
    n = p.node;
    path.unshift(n);
  }
  return {
    path,
    edges,
    time: edges.reduce((a, e) => a + w(e).time, 0),
    exp: edges.reduce((a, e) => a + w(e).exp, 0),
  };
}
const spots = {
  Airport: [17.7322604, 83.2232088],
  Beach: [17.7113339, 83.3182993],
  MVP: [17.744, 83.321],
  Gajuwaka: [17.686, 83.208],
  Simhachalam: [17.768, 83.204],
  NAD: [17.746, 83.245],
  Pendurthi: [17.8, 83.2],
  Dwaraka: [17.725, 83.302],
};
const entries = Object.entries(spots).map(([n, p]) => [n, snap(p)]);
let found = 0;
for (const [a, as] of entries)
  for (const [b, bs] of entries) {
    if (a === b || a !== "Airport" || b !== "Beach") continue;
    const fast = run(as.node, bs.node, Infinity, "fast");
    if (!fast || fast.time < 5) continue;
    const weighted = run(as.node, bs.node, Infinity, "weighted");
    if (!weighted) continue;
    for (const factor of [1.05, 1.1, 1.2, 1.3, 1.5, 1.8, 2.2, 3, 4]) {
      const budget = fast.time * factor,
        pareto = run(as.node, bs.node, budget, "pareto");
      if (a === "Airport" && b === "Beach" && factor === 1.5)
        console.log(
          "debug",
          Math.round(fast.time),
          Math.round(weighted.time),
          pareto?.capped,
          pareto?.time,
        );
      if (!pareto || pareto.capped) continue;
      const sig = (x) => x.path.join(">");
      if (
        sig(fast) !== sig(weighted) &&
        sig(weighted) !== sig(pareto) &&
        sig(fast) !== sig(pareto)
      ) {
        console.log(
          JSON.stringify({
            start: a,
            startSnap: Math.round(as.meters),
            end: b,
            endSnap: Math.round(bs.meters),
            budget: Math.round(budget),
            fastMin: Math.round(fast.time),
            weightedMin: Math.round(weighted.time),
            paretoMin: Math.round(pareto.time),
            exposureReduction: Math.round((1 - pareto.exp / fast.exp) * 100),
            pathLengths: [
              fast.path.length,
              weighted.path.length,
              pareto.path.length,
            ],
          }),
        );
        if (++found >= 5) process.exit(0);
      }
    }
  }
console.log("examples found", found);
