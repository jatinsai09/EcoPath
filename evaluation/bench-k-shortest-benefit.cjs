const d = require("../data/osm-roads.json"),
  g = new Map(),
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
      one = w.tags?.oneway === "yes" ? 1 : w.tags?.oneway === "-1" ? -1 : 0,
      e = { to: v, km, hw: w.tags?.highway || "road", one };
    coordinates.set(u, a);
    coordinates.set(v, b);
    if (!g.has(u)) g.set(u, []);
    if (!g.has(v)) g.set(v, []);
    g.get(u).push(e);
    g.get(v).push({ ...e, to: u, one: one === 1 ? -1 : one === -1 ? 1 : 0 });
  }
let largest = [];
const unseen = new Set(g.keys());
while (unseen.size) {
  const q = [unseen.values().next().value];
  unseen.delete(q[0]);
  for (let i = 0; i < q.length; i++)
    for (const e of g.get(q[i]) || []) if (unseen.delete(e.to)) q.push(e.to);
  if (q.length > largest.length) largest = q;
}
const main = new Set(largest),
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
  },
  base = 18;
const cost = (e) => {
  const time = (e.km / (base * (sf[e.hw] || 0.9))) * 60;
  return { time, ex: time * (pf[e.hw] || 1) * 41 };
};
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
  return [best, md];
}
function push(h, x) {
  h.push(x);
  let i = h.length - 1;
  while (i) {
    const p = (i - 1) >> 1;
    if (h[p].priority <= x.priority) break;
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
    while (1) {
      let c = i * 2 + 1;
      if (c >= h.length) break;
      if (c + 1 < h.length && h[c + 1].priority < h[c].priority) c++;
      if (h[c].priority >= x.priority) break;
      h[i] = h[c];
      i = c;
    }
    h[i] = x;
  }
  return r;
}
function dist(a, b) {
  const p = coordinates.get(a),
    q = coordinates.get(b),
    dx = (p.lon - q.lon) * 111.32 * Math.cos((q.lat * Math.PI) / 180),
    dy = (p.lat - q.lat) * 111.32;
  return Math.hypot(dx, dy);
}
function search(
  s,
  t,
  {
    astar = false,
    bannedNodes = new Set(),
    bannedEdges = new Set(),
    weight = 0,
  } = {},
) {
  const goal = coordinates.get(t),
    vmax = base * 1.35,
    heur = (n) => {
      if (!astar) return 0;
      const p = coordinates.get(n),
        dx = (p.lon - goal.lon) * 111.32 * Math.cos((goal.lat * Math.PI) / 180),
        dy = (p.lat - goal.lat) * 111.32;
      return (Math.hypot(dx, dy) / vmax) * 60 * 0.95;
    },
    gScore = new Map([[s, 0]]),
    prev = new Map(),
    h = [];
  push(h, { node: s, cost: 0, priority: heur(s) });
  while (h.length) {
    const c = pop(h);
    if (c.cost !== gScore.get(c.node)) continue;
    if (c.node === t) break;
    for (const e of g.get(c.node) || []) {
      if (
        e.one === -1 ||
        bannedNodes.has(e.to) ||
        bannedEdges.has(c.node + ">" + e.to)
      )
        continue;
      const w = cost(e),
        next = c.cost + w.time + (weight * w.ex) / 41;
      if (next < (gScore.get(e.to) ?? Infinity)) {
        gScore.set(e.to, next);
        prev.set(e.to, { node: c.node, edge: e });
        push(h, { node: e.to, cost: next, priority: next + heur(e.to) });
      }
    }
  }
  if (!gScore.has(t)) return null;
  const nodes = [t],
    edges = [];
  for (let n = t; n !== s; ) {
    const p = prev.get(n);
    if (!p) return null;
    edges.unshift(p.edge);
    n = p.node;
    nodes.unshift(n);
  }
  return {
    nodes,
    edges,
    time: edges.reduce((a, e) => a + cost(e).time, 0),
    ex: edges.reduce((a, e) => a + cost(e).ex, 0),
  };
}
function yen(s, t, K) {
  const started = Date.now(),
    A = [search(s, t, { astar: true })],
    B = [],
    seen = new Set([A[0].nodes.join("|")]);
  let spurRuns = 0;
  if (!A[0]) return null;
  while (A.length < K) {
    const prev = A[A.length - 1];
    for (let i = 0; i < prev.nodes.length - 1; i++) {
      if ((g.get(prev.nodes[i]) || []).length <= 2) continue;
      const rootNodes = prev.nodes.slice(0, i + 1),
        rootEdges = prev.edges.slice(0, i),
        bannedNodes = new Set(rootNodes.slice(0, -1)),
        bannedEdges = new Set();
      for (const p of A)
        if (
          p.nodes.length > i + 1 &&
          rootNodes.every((n, j) => p.nodes[j] === n)
        )
          bannedEdges.add(p.nodes[i] + ">" + p.nodes[i + 1]);
      const spur = search(rootNodes[rootNodes.length - 1], t, {
        astar: true,
        bannedNodes,
        bannedEdges,
      });
      spurRuns++;
      if (!spur) continue;
      const nodes = rootNodes.slice(0, -1).concat(spur.nodes),
        edges = rootEdges.concat(spur.edges),
        sig = nodes.join("|");
      if (seen.has(sig)) continue;
      seen.add(sig);
      const time = edges.reduce((a, e) => a + cost(e).time, 0),
        ex = edges.reduce((a, e) => a + cost(e).ex, 0);
      B.push({ nodes, edges, time, ex });
    }
    if (!B.length) break;
    B.sort((a, b) => a.time - b.time);
    A.push(B.shift());
  }
  return { paths: A, spurRuns, ms: Date.now() - started };
}
const spots = {
  Dwaraka: [17.7238524, 83.3069688],
  RK: [17.7113339, 83.3182993],
  Simha: [17.7452, 83.2208],
  Gaju: [17.7004155, 83.216769],
};
for (const [a, b] of [
  ["Simha", "Dwaraka"],
  ["Simha", "RK"],
  ["Simha", "Gaju"],
]) {
  const [s, sm] = snap(...spots[a]),
    [t, tm] = snap(...spots[b]),
    f0 = Date.now(),
    fast = search(s, t),
    fastMs = Date.now() - f0,
    astar0 = Date.now(),
    astar = search(s, t, { astar: true }),
    astarMs = Date.now() - astar0;
  const budget = fast.time * (b === "Gaju" ? 1.15 : 1.2),
    weighted = search(s, t, { weight: 4 }),
    ks = yen(s, t, 5),
    feasible = ks.paths
      .filter(
        (p) =>
          p.time <= budget &&
          p.ex < fast.ex &&
          p.nodes.join("|") !== fast.nodes.join("|") &&
          p.nodes.join("|") !== weighted.nodes.join("|"),
      )
      .sort((x, y) => x.ex - y.ex || x.time - y.time)[0];
  console.log(
    JSON.stringify({
      pair: a + "->" + b,
      fastMin: +fast.time.toFixed(1),
      aStarMin: +astar.time.toFixed(1),
      astarSame: fast.nodes.join("|") === astar.nodes.join("|"),
      ms: { dijkstra: fastMs, aStar: astarMs, yen: ks.ms },
      K: ks.paths.length,
      spurRuns: ks.spurRuns,
      edgeLengths: ks.paths.map((x) => x.nodes.length),
      budget: +budget.toFixed(1),
      kFeasible: feasible
        ? {
            min: +feasible.time.toFixed(1),
            distinctWeighted:
              feasible.nodes.join("|") !== weighted.nodes.join("|"),
            reduction: Math.round((1 - feasible.ex / fast.ex) * 100),
            distinctFast: feasible.nodes.join("|") !== fast.nodes.join("|"),
          }
        : null,
    }),
  );
}
