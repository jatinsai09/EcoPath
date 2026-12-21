const d = require("../data/osm-roads.json"),
  g = new Map(),
  coords = new Map(),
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
      e = {
        to: v,
        km,
        hw: w.tags?.highway || "road",
        one: w.tags?.oneway === "yes" ? 1 : w.tags?.oneway === "-1" ? -1 : 0,
      };
    coords.set(u, a);
    coords.set(v, b);
    if (!g.has(u)) g.set(u, []);
    if (!g.has(v)) g.set(v, []);
    g.get(u).push(e);
    g.get(v).push({
      ...e,
      to: u,
      one: e.one === 1 ? -1 : e.one === -1 ? 1 : 0,
    });
  }
let largest = [];
const un = new Set(g.keys());
while (un.size) {
  const q = [un.values().next().value];
  un.delete(q[0]);
  for (let i = 0; i < q.length; i++)
    for (const e of g.get(q[i]) || []) if (un.delete(e.to)) q.push(e.to);
  if (q.length > largest.length) largest = q;
}
const main = new Set(largest);
function snap(lat, lon) {
  let best = null,
    md = 1e9;
  for (const [k, p] of coords) {
    if (!main.has(k)) continue;
    const x = Math.hypot(
      (p.lon - lon) * 111320 * Math.cos((lat * Math.PI) / 180),
      (p.lat - lat) * 111320,
    );
    if (x < md) {
      md = x;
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
  base = 18;
function calc(a, b) {
  const s = snap(...a),
    t = snap(...b),
    dist = new Map([[s, 0]]),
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
      let r = h[0],
        x = h.pop();
      if (h.length) {
        let i = 0;
        while (1) {
          let c = 2 * i + 1;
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
    let c = pop();
    if (c.cost !== dist.get(c.node)) continue;
    if (c.node === t) break;
    for (const e of g.get(c.node) || []) {
      if (e.one === -1) continue;
      const n = c.cost + (e.km / (base * (sf[e.hw] || 0.9))) * 60;
      if (n < (dist.get(e.to) ?? Infinity)) {
        dist.set(e.to, n);
        prev.set(e.to, c.node);
        push({ node: e.to, cost: n });
      }
    }
  }
  let n = t,
    path = [n];
  while (n !== s && prev.has(n)) {
    n = prev.get(n);
    path.unshift(n);
  }
  return {
    edges: path.length - 1,
    degree2: path.slice(0, -1).filter((u) => g.get(u).length > 2).length,
    degree3: path.slice(0, -1).filter((u) => g.get(u).length > 3).length,
    degree4: path.slice(0, -1).filter((u) => g.get(u).length > 4).length,
  };
}
console.log(
  JSON.stringify({
    simhaDwaraka: calc([17.7452, 83.2208], [17.7238524, 83.3069688]),
    simhaRK: calc([17.7452, 83.2208], [17.7113339, 83.3182993]),
    simhaGaju: calc([17.7452, 83.2208], [17.7004155, 83.216769]),
  }),
);
