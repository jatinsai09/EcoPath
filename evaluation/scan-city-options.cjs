const d = require("../data/osm-roads.json"),
  g = new Map(),
  coords = new Map(),
  key = (p) => p.lat.toFixed(6) + "," + p.lon.toFixed(6);
for (const w of d.elements)
  for (let i = 1; i < (w.geometry || []).length; i++) {
    const a = w.geometry[i - 1],
      b = w.geometry[i],
      u = key(a),
      v = key(b),
      km = Math.hypot(
        (b.lon - a.lon) * 111.32 * Math.cos((a.lat * Math.PI) / 180),
        (b.lat - a.lat) * 111.32,
      ),
      one = w.tags?.oneway === "yes" ? 1 : w.tags?.oneway === "-1" ? -1 : 0,
      hw = w.tags?.highway || "road",
      e = { to: v, km, hw, one };
    coords.set(u, a);
    coords.set(v, b);
    if (!g.has(u)) g.set(u, []);
    if (!g.has(v)) g.set(v, []);
    g.get(u).push(e);
    g.get(v).push({ ...e, to: u, one: one === 1 ? -1 : one === -1 ? 1 : 0 });
  }
let largest = [];
const unseen = new Set(g.keys());
while (unseen.size) {
  const s = unseen.values().next().value,
    q = [s];
  unseen.delete(s);
  for (let i = 0; i < q.length; i++)
    for (const e of g.get(q[i]) || []) if (unseen.delete(e.to)) q.push(e.to);
  if (q.length > largest.length) largest = q;
}
const main = new Set(largest);
function snap(lat, lon) {
  let z = null,
    md = Infinity;
  for (const [k, p] of coords)
    if (main.has(k)) {
      const z0 = Math.hypot(
        (p.lon - lon) * 111320 * Math.cos((lat * Math.PI) / 180),
        (p.lat - lat) * 111320,
      );
      if (z0 < md) {
        md = z0;
        z = k;
      }
    }
  return [z, md];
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
    const time = (e.km / (18 * (sf[e.hw] || 0.9))) * 60;
    return { time, exposure: time * (pf[e.hw] || 1) * 41 };
  };
function run(s, t, weight) {
  const dist = new Map([[s, 0]]),
    prev = new Map(),
    h = [];
  const push = (x) => {
      h.push(x);
      let i = h.length - 1;
      while (i) {
        let p = (i - 1) >> 1;
        if (h[p].cost <= x.cost) break;
        h[i] = h[p];
        i = p;
      }
      h[i] = x;
    },
    pop = () => {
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
    };
  push({ node: s, cost: 0 });
  while (h.length) {
    const c = pop();
    if (c.cost !== dist.get(c.node)) continue;
    if (c.node === t) break;
    for (const e of g.get(c.node) || []) {
      if (e.one === -1) continue;
      const w = cost(e),
        n = c.cost + w.time + (weight * w.exposure) / 41;
      if (n < (dist.get(e.to) ?? Infinity)) {
        dist.set(e.to, n);
        prev.set(e.to, { node: c.node, e });
        push({ node: e.to, cost: n });
      }
    }
  }
  if (!dist.has(t)) return null;
  let n = t,
    nodes = [n],
    edges = [];
  while (n !== s) {
    const p = prev.get(n);
    edges.unshift(p.e);
    n = p.node;
    nodes.unshift(n);
  }
  return {
    nodes,
    edges,
    time: edges.reduce((a, e) => a + cost(e).time, 0),
    ex: edges.reduce((a, e) => a + cost(e).exposure, 0),
  };
}
const spots = {
  Airport: [17.721178, 83.224717],
  Simhachalam: [17.7452, 83.2208],
  RKBeach: [17.7113339, 83.3182993],
  Dwaraka: [17.7238524, 83.3069688],
  MVP: [17.741413, 83.3387],
  Gajuwaka: [17.7004155, 83.216769],
  NAD: [17.746, 83.245],
  Kailasagiri: [17.75, 83.34],
  Pendurthi: [17.814079, 83.195277],
};
const pairs = [
  ["Airport", "RKBeach"],
  ["Simhachalam", "RKBeach"],
  ["Gajuwaka", "MVP"],
  ["Gajuwaka", "Dwaraka"],
  ["NAD", "RKBeach"],
  ["Airport", "MVP"],
  ["NAD", "MVP"],
  ["Simhachalam", "MVP"],
  ["Pendurthi", "Dwaraka"],
  ["Gajuwaka", "RKBeach"],
  ["Dwaraka", "RKBeach"],
  ["Airport", "Gajuwaka"],
  ["Airport", "Dwaraka"],
  ["MVP", "Gajuwaka"],
  ["NAD", "Gajuwaka"],
  ["NAD", "Airport"],
  ["Simhachalam", "Gajuwaka"],
  ["Simhachalam", "Dwaraka"],
  ["RKBeach", "MVP"],
  ["Kailasagiri", "Gajuwaka"],
  ["Kailasagiri", "Dwaraka"],
];
for (const [a, b] of pairs) {
  const [s, sm] = snap(...spots[a]),
    [t, tm] = snap(...spots[b]);
  if (sm > 250 || tm > 250) continue;
  const fast = run(s, t, 0),
    weighted = run(s, t, 1);
  if (!fast) continue;
  const sig = (x) => x.nodes.join("|");
  let best = null;
  for (const factor of [1.05, 1.1, 1.2, 1.35, 1.5, 1.75, 2]) {
    const budget = fast.time * factor,
      candidates = [0.25, 0.5, 1, 2, 4, 8, 16, 32, 64]
        .map((w) => run(s, t, w))
        .filter((x) => x && x.time <= budget)
        .sort((x, y) => x.ex - y.ex || x.time - y.time),
      clean = candidates[0];
    if (
      clean &&
      sig(fast) !== sig(weighted) &&
      sig(weighted) !== sig(clean) &&
      sig(fast) !== sig(clean)
    ) {
      const reduction = Math.round((1 - clean.ex / fast.ex) * 100);
      if (!best || reduction > best.reduction)
        best = {
          start: a,
          end: b,
          snapM: [Math.round(sm), Math.round(tm)],
          budget: +budget.toFixed(1),
          fast: +fast.time.toFixed(1),
          weighted: +weighted.time.toFixed(1),
          lowExposure: +clean.time.toFixed(1),
          reduction,
        };
    }
  }
  if (best) console.log(JSON.stringify(best));
}
