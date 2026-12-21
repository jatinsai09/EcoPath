const d = require("../data/osm-roads.json"),
  g = new Map(),
  rev = new Map(),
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
for (const [u, es] of g)
  for (const e of es) {
    if (e.one === -1) continue;
    if (!rev.has(e.to)) rev.set(e.to, []);
    rev.get(e.to).push({ to: u, km: e.km, hw: e.hw });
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
    return { time, ex: time * (pf[e.hw] || 1) * 41 };
  };
function push(h, x) {
  h.push(x);
  let i = h.length - 1;
  while (i) {
    const p = (i - 1) >> 1;
    if (h[p].ex <= x.ex) break;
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
      let c = 2 * i + 1;
      if (c >= h.length) break;
      if (c + 1 < h.length && h[c + 1].ex < h[c].ex) c++;
      if (h[c].ex >= x.ex) break;
      h[i] = h[c];
      i = c;
    }
    h[i] = x;
  }
  return r;
}
function snap(lat, lon) {
  let best = null,
    md = Infinity;
  for (const [k, p] of coordinates) {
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
function lowerBounds(target) {
  const dist = new Map([[target, 0]]),
    q = [];
  const pushT = (x) => {
      q.push(x);
      let i = q.length - 1;
      while (i) {
        let p = (i - 1) >> 1;
        if (q[p].d <= x.d) break;
        q[i] = q[p];
        i = p;
      }
      q[i] = x;
    },
    popT = () => {
      let r = q[0],
        x = q.pop();
      if (q.length) {
        let i = 0;
        while (1) {
          let c = 2 * i + 1;
          if (c >= q.length) break;
          if (c + 1 < q.length && q[c + 1].d < q[c].d) c++;
          if (q[c].d >= x.d) break;
          q[i] = q[c];
          i = c;
        }
        q[i] = x;
      }
      return r;
    };
  pushT({ n: target, d: 0 });
  while (q.length) {
    let c = popT();
    if (c.d !== dist.get(c.n)) continue;
    for (const e of rev.get(c.n) || []) {
      const z = c.d + cost(e).time;
      if (z < (dist.get(e.to) ?? Infinity)) {
        dist.set(e.to, z);
        pushT({ n: e.to, d: z });
      }
    }
  }
  return dist;
}
function pareto(s, t, budget) {
  const low = lowerBounds(t),
    first = { node: s, time: 0, ex: 0, prev: null, via: null, active: true },
    by = new Map([[s, [first]]]),
    q = [];
  push(q, first);
  let expanded = 0,
    maxAt = 1;
  while (q.length) {
    const c = pop(q);
    if (!c.active) continue;
    expanded++;
    if (c.node === t) continue;
    for (const e of g.get(c.node) || []) {
      if (e.one === -1) continue;
      const w = cost(e),
        time = c.time + w.time,
        rem = low.get(e.to);
      if (time + rem > budget + 1e-9) continue;
      const ex = c.ex + w.ex,
        arr = by.get(e.to) || [];
      if (arr.some((x) => x.time <= time + 1e-10 && x.ex <= ex + 1e-10))
        continue;
      for (const x of arr)
        if (time <= x.time + 1e-10 && ex <= x.ex + 1e-10) x.active = false;
      const next = arr.filter((x) => x.active);
      const n = { node: e.to, time, ex, prev: c, via: e, active: true };
      next.push(n);
      by.set(e.to, next);
      if (next.length > maxAt) maxAt = next.length;
      push(q, n);
    }
  }
  const front = (by.get(t) || [])
    .filter((x) => x.active)
    .map((x) => {
      let nodes = [x.node],
        edges = [];
      for (let c = x; c?.prev; c = c.prev) {
        edges.unshift(c.via);
        nodes.unshift(c.prev.node);
      }
      return { nodes, edges, time: x.time, ex: x.ex };
    })
    .sort((a, b) => a.time - b.time);
  return { front, expanded, maxAt };
}
const spots = {
  Dwaraka: [17.7238524, 83.3069688],
  RK: [17.7113339, 83.3182993],
  Simha: [17.7452, 83.2208],
  Gaju: [17.7004155, 83.216769],
};
for (const [a, b, ratio] of [
  ["Simha", "Dwaraka", 1.2],
  ["Simha", "RK", 1.2],
  ["Simha", "Gaju", 1.15],
]) {
  const s = snap(...spots[a]),
    t = snap(...spots[b]);
  const fastestTime = searchTime(s, t);
  function searchTime(start, target) {
    const dd = new Map([[start, 0]]),
      q = [];
    pushTime({ n: start, d: 0 });
    function pushTime(x) {
      q.push(x);
      let i = q.length - 1;
      while (i) {
        let p = (i - 1) >> 1;
        if (q[p].d <= x.d) break;
        q[i] = q[p];
        i = p;
      }
      q[i] = x;
    }
    function popTime() {
      let r = q[0],
        x = q.pop();
      if (q.length) {
        let i = 0;
        while (1) {
          let c = 2 * i + 1;
          if (c >= q.length) break;
          if (c + 1 < q.length && q[c + 1].d < q[c].d) c++;
          if (q[c].d >= x.d) break;
          q[i] = q[c];
          i = c;
        }
        q[i] = x;
      }
      return r;
    }
    while (q.length) {
      const c = popTime();
      if (c.d !== dd.get(c.n)) continue;
      if (c.n === target) return c.d;
      for (const e of g.get(c.n) || []) {
        if (e.one === -1) continue;
        const z = c.d + cost(e).time;
        if (z < (dd.get(e.to) ?? Infinity)) {
          dd.set(e.to, z);
          pushTime({ n: e.to, d: z });
        }
      }
    }
    return Infinity;
  }
  const started = Date.now(),
    res = pareto(s, t, fastestTime * ratio),
    time = Date.now() - started,
    selected = res.front
      .filter((x) => x.ex < Infinity)
      .sort((x, y) => x.ex - y.ex || x.time - y.time)[0];
  console.log(
    JSON.stringify({
      pair: a + "->" + b,
      budget: +(fastestTime * ratio).toFixed(1),
      fast: +fastestTime.toFixed(1),
      frontier: res.front.length,
      expandedLabels: res.expanded,
      maxLabelsAtNode: res.maxAt,
      elapsedMs: time,
      minExposureTime: selected && +selected.time.toFixed(1),
      exposureReduction:
        selected &&
        Math.round(
          (1 -
            selected.ex /
              res.front.find((x) => Math.abs(x.time - fastestTime) < 1e-6).ex) *
            100,
        ),
    }),
  );
}
