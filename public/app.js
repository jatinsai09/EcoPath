let graph = new Map(),
  coordinates = new Map(),
  pm25GridCells = [],
  pm25GridMeta = null,
  pm25GridMean = null,
  airReading = null,
  airReadingTimestamp = null,
  fastLine = null,
  weightedLine = null,
  cleanLine = null,
  markers = null,
  currentMode = "Walking",
  selectedPlaces = { from: null, to: null };
const map = L.map("leafletMap", { scrollWheelZoom: true }).setView(
  [17.72, 83.306],
  14,
);
L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
  maxZoom: 19,
  attribution:
    '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>',
}).addTo(map);
const key = (p) => p.lat.toFixed(6) + "," + p.lon.toFixed(6);
function parseSpeedLimit(value) {
  const match = String(value || "")
    .trim()
    .toLowerCase()
    .match(/^(\d+(?:\.\d+)?)\s*(mph|km\/h|kph)?$/);
  if (!match) return null;
  const speed = Number(match[1]);
  return match[2] === "mph" ? speed * 1.60934 : speed;
}
function nearestPm25(lat, lon) {
  let nearest = null,
    nearestDistance = Infinity;
  for (const cell of pm25GridCells) {
    const dx =
        (cell.lon - lon) * 111.32 * Math.cos((lat * Math.PI) / 180),
      dy = (cell.lat - lat) * 111.32,
      distance = Math.hypot(dx, dy);
    if (distance < nearestDistance) {
      nearest = cell;
      nearestDistance = distance;
    }
  }
  return nearest ? nearest.pm25 : null;
}
const oneWayCode = (value, roundabout = false) => {
  if (value === undefined || value === null || value === "")
    return roundabout ? 1 : 0;
  const v = String(value).toLowerCase();
  if (["yes", "1", "true"].includes(v)) return 1;
  if (["-1", "reverse"].includes(v)) return -1;
  return 0;
};
const reversedDirection = (value) => -value,
  blockedHighways = new Set([
    "construction",
    "proposed",
    "abandoned",
    "razed",
    "demolished",
    "raceway",
    "busway",
    "services",
  ]),
  motorRestrictedHighways = new Set([
    "footway",
    "path",
    "pedestrian",
    "steps",
    "cycleway",
    "bridleway",
  ]),
  deniedAccessValues = new Set(["no", "private"]),
  permittedAccessValues = new Set(["yes", "designated", "permissive"]);
const isDeniedAccess = (value) =>
    deniedAccessValues.has(String(value ?? "").toLowerCase()),
  isPermittedAccess = (value) =>
    permittedAccessValues.has(String(value ?? "").toLowerCase());
function edgeAllowed(e, mode = currentMode) {
  const h = e.highway || "road",
    m = mode || "Walking",
    walking = m.startsWith("Walking"),
    cycling = m.startsWith("Cycling"),
    motor = isMotorMode(m),
    denied = (specific, general) =>
      isDeniedAccess(specific) ||
      (!isPermittedAccess(specific) && isDeniedAccess(general));
  if (blockedHighways.has(h)) return false;
  if (walking) {
    if (h === "motorway" || h === "motorway_link") return false;
    if (denied(e.foot, e.access) || e.onewayFoot === -1) return false;
    return true;
  }
  if (cycling) {
    if (
      h === "motorway" ||
      h === "motorway_link" ||
      h === "steps" ||
      h === "raceway" ||
      h === "busway"
    )
      return false;
    if (
      denied(e.bicycle, e.vehicle ?? e.access) ||
      e.onewayBicycle === -1
    )
      return false;
    return true;
  }
  if (motor) {
    const specific = m.startsWith("Bike") ? e.motorcycle : e.motorCar,
      general = e.motorVehicle ?? e.vehicle ?? e.access,
      privateEndpointService =
        h === "service" &&
        String(general ?? "").toLowerCase() === "private" &&
        !isDeniedAccess(specific) &&
        [selectedPlaces.from, selectedPlaces.to].some(
          (place) =>
            place &&
            coordinates.has(e.to) &&
            distanceMeters(coordinates.get(e.to), place) <= 250,
        );
    if (
      (denied(specific, general) && !privateEndpointService) ||
      e.oneway === -1
    )
      return false;
    if (
      motorRestrictedHighways.has(h) &&
      !isPermittedAccess(
        specific ?? e.motorVehicle ?? e.vehicle ?? e.access,
      )
    )
      return false;
    return true;
  }
  return false;
}
function hasAllowedIncoming(node, mode = currentMode) {
  for (const e of graph.get(node) || []) {
    const incoming = {
      ...e,
      oneway: reversedDirection(e.oneway),
      onewayBicycle: reversedDirection(e.onewayBicycle),
      onewayFoot: reversedDirection(e.onewayFoot),
    };
    if (edgeAllowed(incoming, mode)) return true;
  }
  return false;
}
const MAX_SNAP_METERS = 350;
function distanceMeters(a, b) {
  return Math.hypot(
    (a.lat - b.lat) * 111320,
    (a.lon - b.lon) * 111320 * Math.cos((a.lat * Math.PI) / 180),
  );
}
function hasAllowedOutgoing(node, mode) {
  return (graph.get(node) || []).some((edge) => edgeAllowed(edge, mode));
}
function nearestModeRoadAttachment(target, mode, role) {
  const usable = role === "start" ? hasAllowedOutgoing : hasAllowedIncoming;
  let best = null,
    bestMeters = Infinity;
  for (const [key, point] of coordinates) {
    if (!usable(key, mode)) continue;
    const meters = distanceMeters(point, target);
    if (meters <= MAX_SNAP_METERS && meters < bestMeters) {
      best = { node: key, meters };
      bestMeters = meters;
    }
  }
  return best;
}
function nearbyModeAttachments(target, mode, role) {
  const usable = role === "start" ? hasAllowedOutgoing : hasAllowedIncoming;
  return [...coordinates.entries()]
    .filter(([node]) => usable(node, mode))
    .map(([node, point]) => ({ node, meters: distanceMeters(point, target) }))
    .filter((item) => item.meters <= MAX_SNAP_METERS)
    .sort((a, b) => a.meters - b.meters)
    .slice(0, 64);
}
function findNearbyConnectedAttachments(starts, ends, mode) {
  let best = null;
  if (!starts.length || !ends.length) return null;
  for (const start of starts.slice(0, 32)) {
    if (best && start.meters + ends[0].meters >= best.score) break;
    const seen = new Set([start.node]),
      queue = [start.node];
    for (let i = 0; i < queue.length; i++) {
      const node = queue[i];
      for (const edge of graph.get(node) || []) {
        if (!edgeAllowed(edge, mode) || seen.has(edge.to)) continue;
        seen.add(edge.to);
        queue.push(edge.to);
      }
    }
    for (const end of ends) {
      if (!seen.has(end.node)) continue;
      const score = start.meters + end.meters;
      if (!best || score < best.score)
        best = { start, end, score };
    }
  }
  return best;
}
function heapPush(h, x) {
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
function heapPop(h) {
  const root = h[0],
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
  return root;
}
const yieldToBrowser = () => new Promise((resolve) => setTimeout(resolve, 0));
function isMotorMode(mode) {
  return (
    mode.startsWith("Car") ||
    mode.startsWith("Two") ||
    mode.startsWith("Bike")
  );
}
function weights(mode) {
  const base = mode.startsWith("Walking")
      ? 4.5
      : mode.startsWith("Cycling")
        ? 13
        : mode.startsWith("Two") || mode.startsWith("Bike")
          ? 22
          : 18,
    speedFactor = {
      primary: 1.35,
      secondary: 1.1,
      tertiary: 1,
      unclassified: 0.9,
      residential: 0.8,
      service: 0.65,
    };
  return (e) => {
    let speed = mode.startsWith("Walking")
        ? base
        : base * (speedFactor[e.highway] || 0.9),
      factor =
        {
          primary: 1.45,
          secondary: 1.25,
          tertiary: 1.05,
          unclassified: 0.9,
          residential: 0.75,
          service: 0.7,
        }[e.highway] || 1;
    if (isMotorMode(mode) && e.maxspeedKph)
      speed = Math.min(speed, e.maxspeedKph);
    if (mode.startsWith("Cycling")) {
      const surfaceFactor = {
        gravel: 0.8,
        unpaved: 0.75,
        ground: 0.75,
        dirt: 0.75,
        sand: 0.55,
        mud: 0.55,
        cobblestone: 0.85,
        paving_stones: 0.9,
      }[e.surface];
      if (surfaceFactor) speed *= surfaceFactor;
    }
    const time = (e.km / speed) * 60,
      concentration = e.pm25 ?? airReading ?? 1;
    return { time, exposure: time * factor * concentration };
  };
}
async function fastest(start, end, cost) {
  const dist = new Map([[start, 0]]),
    prev = new Map(),
    heap = [];
  heapPush(heap, { node: start, cost: 0 });
  let visits = 0;
  while (heap.length) {
    const c = heapPop(heap);
    if (c.cost !== dist.get(c.node)) continue;
    if (++visits % 3000 === 0) await yieldToBrowser();
    if (c.node === end) break;
    for (const e of graph.get(c.node) || []) {
      if (!edgeAllowed(e, currentMode)) continue;
      const d = c.cost + cost(e).time;
      if (d < (dist.get(e.to) ?? Infinity)) {
        dist.set(e.to, d);
        prev.set(e.to, { node: c.node, edge: e });
        heapPush(heap, { node: e.to, cost: d });
      }
    }
  }
  if (!dist.has(end)) return null;
  const nodes = [end],
    edges = [];
  for (let n = end; n !== start; ) {
    const p = prev.get(n);
    if (!p) return null;
    edges.unshift(p.edge);
    n = p.node;
    nodes.unshift(n);
  }
  return { nodes, edges, time: dist.get(end) };
}
async function aStar(start, end, cost) {
  const walking = currentMode.startsWith("Walking"),
    base = walking
      ? 4.5
      : currentMode.startsWith("Cycling")
        ? 13
        : isMotorMode(currentMode)
          ? 22
          : 18,
    maxSpeed = base * (walking ? 1 : 1.35),
    target = coordinates.get(end),
    heuristic = (node) => {
      const p = coordinates.get(node);
      if (!p || !target) return 0;
      const dx =
          (p.lon - target.lon) *
          111.32 *
          Math.cos((target.lat * Math.PI) / 180),
        dy = (p.lat - target.lat) * 111.32;
      return (Math.hypot(dx, dy) / maxSpeed) * 60 * 0.95;
    },
    dist = new Map([[start, 0]]),
    prev = new Map(),
    heap = [];
  heapPush(heap, { node: start, cost: heuristic(start), g: 0 });
  let visits = 0;
  while (heap.length) {
    const cur = heapPop(heap);
    if (cur.g !== dist.get(cur.node)) continue;
    if (++visits % 3000 === 0) await yieldToBrowser();
    if (cur.node === end) break;
    for (const e of graph.get(cur.node) || []) {
      if (!edgeAllowed(e, currentMode)) continue;
      const next = cur.g + cost(e).time;
      if (next < (dist.get(e.to) ?? Infinity)) {
        dist.set(e.to, next);
        prev.set(e.to, { node: cur.node, edge: e });
        heapPush(heap, {
          node: e.to,
          g: next,
          cost: next + heuristic(e.to),
        });
      }
    }
  }
  if (!dist.has(end)) return null;
  const nodes = [end],
    edges = [];
  for (let n = end; n !== start; ) {
    const p = prev.get(n);
    if (!p) return null;
    edges.unshift(p.edge);
    n = p.node;
    nodes.unshift(n);
  }
  return {
    nodes,
    edges,
    time: dist.get(end),
    exposure: edges.reduce((sum, e) => sum + cost(e).exposure, 0),
  };
}
async function lowerBoundToTarget(target, cost, metric) {
  const reverse = new Map(),
    motor = isMotorMode(currentMode);
  for (const [node, edges] of graph)
    for (const e of edges) {
      if (!edgeAllowed(e, currentMode)) continue;
      if (!reverse.has(e.to)) reverse.set(e.to, []);
      reverse.get(e.to).push({ to: node, cost: metric(e) });
    }
  const dist = new Map([[target, 0]]),
    heap = [];
  heapPush(heap, { node: target, cost: 0 });
  let visits = 0;
  while (heap.length) {
    const cur = heapPop(heap);
    if (cur.cost !== dist.get(cur.node)) continue;
    visits++;
    if (visits % 3000 === 0)
      await yieldToBrowser();
    for (const e of reverse.get(cur.node) || []) {
      const next = cur.cost + e.cost;
      if (next < (dist.get(e.to) ?? Infinity)) {
        dist.set(e.to, next);
        heapPush(heap, { node: e.to, cost: next });
      }
    }
  }
  return dist;
}
async function timeToTarget(target, cost) {
  return lowerBoundToTarget(target, cost, (e) => cost(e).time);
}
async function exposureToTarget(target, cost) {
  return lowerBoundToTarget(target, cost, (e) => cost(e).exposure);
}
async function paretoLabelSearch(
  start,
  end,
  budget,
  cost,
  seedRoutes = [],
  onProgress = () => {},
) {
  const lowerTime = await timeToTarget(end, cost),
    lowerExposure = await exposureToTarget(end, cost);
  if (!lowerTime.has(start) || lowerTime.get(start) > budget)
    return {
      frontier: [],
      labelsExpanded: 0,
      maxLabelsAtNode: 0,
      complete: true,
      labelCap: currentMode.startsWith("Walking") ? 20000 : null,
    };
  const eps = 1e-9,
    motor = isMotorMode(currentMode),
    labelCap = currentMode.startsWith("Walking") ? 20000 : Infinity,
    destination = [];
  const dominates = (a, b) =>
    a.time <= b.time + eps && a.exposure <= b.exposure + eps;
  function addDestination(route) {
    if (!route || route.time > budget + eps) return;
    const exposure =
        route.exposure ??
        route.edges.reduce((sum, e) => sum + cost(e).exposure, 0),
      candidate = {
        nodes: route.nodes,
        edges: route.edges,
        time: route.time,
        exposure,
      };
    if (destination.some((x) => dominates(x, candidate))) return;
    for (let i = destination.length - 1; i >= 0; i--)
      if (dominates(candidate, destination[i])) destination.splice(i, 1);
    destination.push(candidate);
  }
  for (const route of seedRoutes) addDestination(route);
  const canPrune = (node, time, exposure) => {
    const rt = lowerTime.get(node),
      re = lowerExposure.get(node);
    if (rt === undefined || re === undefined) return true;
    return destination.some(
      (route) =>
        route.time <= time + rt + eps &&
        route.exposure <= exposure + re + eps,
    );
  };
  const first = {
      node: start,
      time: 0,
      exposure: 0,
      cost: 0,
      prev: null,
      via: null,
      active: true,
    },
    labels = new Map([[start, [first]]]),
    queue = [];
  heapPush(queue, first);
  let labelsExpanded = 0,
    queueVisits = 0,
    maxLabelsAtNode = 1,
    complete = true;
  function toRoute(label) {
    const nodes = [],
      edges = [];
    for (let cur = label; cur; cur = cur.prev) {
      nodes.unshift(cur.node);
      if (cur.via) edges.unshift(cur.via);
    }
    return { nodes, edges, time: label.time, exposure: label.exposure };
  }
  while (queue.length) {
    if (labelsExpanded >= labelCap) {
      complete = false;
      break;
    }
    const cur = heapPop(queue);
    queueVisits++;
    if (queueVisits % 1500 === 0) {
      onProgress(labelsExpanded);
      await yieldToBrowser();
    }
    if (!cur.active || canPrune(cur.node, cur.time, cur.exposure))
      continue;
    labelsExpanded++;
    for (const e of graph.get(cur.node) || []) {
      if (!edgeAllowed(e, currentMode)) continue;
      const w = cost(e),
        time = cur.time + w.time,
        remaining = lowerTime.get(e.to);
      if (remaining === undefined || time + remaining > budget + eps)
        continue;
      const exposure = cur.exposure + w.exposure;
      if (canPrune(e.to, time, exposure)) continue;
      const at = labels.get(e.to) || [];
      if (
        at.some(
          (x) =>
            x.active &&
            x.time <= time + eps &&
            x.exposure <= exposure + eps,
        )
      )
        continue;
      for (const x of at)
        if (
          x.active &&
          time <= x.time + eps &&
          exposure <= x.exposure + eps
        )
          x.active = false;
      if (e.to === end) {
        addDestination(
          toRoute({ node: e.to, time, exposure, prev: cur, via: e }),
        );
        continue;
      }
      const active = at.filter((x) => x.active),
        candidate = {
          node: e.to,
          time,
          exposure,
          cost: exposure,
          prev: cur,
          via: e,
          active: true,
        };
      active.push(candidate);
      labels.set(e.to, active);
      if (active.length > maxLabelsAtNode)
        maxLabelsAtNode = active.length;
      heapPush(queue, candidate);
    }
  }
  destination.sort((a, b) => a.time - b.time || a.exposure - b.exposure);
  return {
    frontier: destination,
    labelsExpanded,
    maxLabelsAtNode,
    complete,
    labelCap: Number.isFinite(labelCap) ? labelCap : null,
  };
}
const pathCoords = (nodes) =>
  nodes.map((k) => {
    const [lat, lon] = k.split(",").map(Number);
    return [lat, lon];
  });
function routeTagCoverage(edges, field) {
  const totalLength = edges.reduce((sum, edge) => sum + edge.km, 0);
  if (!totalLength) return 0;
  const taggedLength = edges.reduce(
    (sum, edge) =>
      sum +
      (edge[field] !== null && edge[field] !== undefined ? edge.km : 0),
    0,
  );
  return Math.round((taggedLength / totalLength) * 10000) / 100;
}
async function loadRoads() {
  const response = await fetch("/api/roads", { cache: "no-store" });
  if (!response.ok)
    throw new Error("Could not load OpenStreetMap road data.");
  try {
    const pollutionResponse = await fetch("/api/pm25-grid", {
      cache: "no-store",
    });
    if (pollutionResponse.ok) {
      pm25GridMeta = await pollutionResponse.json();
      pm25GridCells = pm25GridMeta.cells || [];
      pm25GridMean = pm25GridCells.length
        ? pm25GridCells.reduce((sum, cell) => sum + cell.pm25, 0) /
          pm25GridCells.length
        : null;
      if (pm25GridCells.length) {
        const values = pm25GridCells.map((cell) => cell.pm25);
        document.getElementById("gridValue").textContent =
          Math.min(...values).toFixed(1) +
          "–" +
          Math.max(...values).toFixed(1) +
          " µg/m³";
        document.getElementById("gridMeta").textContent =
          pm25GridMeta.periodStart +
          " to " +
          pm25GridMeta.periodEnd +
          " · 10 km native resolution · " +
          pm25GridCells.length +
          " cells. Background estimate, not street-level measurement.";
      }
    }
  } catch {
    pm25GridMeta = null;
    pm25GridCells = [];
    pm25GridMean = null;
  }
  if (!pm25GridMeta || !pm25GridCells.length) {
    pm25GridMeta = null;
    pm25GridCells = [];
    pm25GridMean = null;
    document.getElementById("gridValue").textContent = "Unavailable";
    document.getElementById("gridMeta").textContent =
      "The gridded PM₂.₅ dataset could not be loaded.";
  }
  const data = await response.json(),
    ways = data.elements || [];
  graph = new Map();
  for (const w of ways) {
    const tags = w.tags || {},
      pts = w.geometry || [],
      highway = tags.highway || "road",
      roundabout =
        tags.junction === "roundabout" || tags.junction === "circular",
      oneway = oneWayCode(tags.oneway, roundabout),
      onewayBicycle =
        tags["oneway:bicycle"] === undefined
          ? oneway
          : oneWayCode(tags["oneway:bicycle"]),
      onewayFoot =
        tags["oneway:foot"] === undefined
          ? 0
          : oneWayCode(tags["oneway:foot"]),
      maxspeedKph = parseSpeedLimit(tags.maxspeed),
      lanes = Number.parseFloat(String(tags.lanes || ""));
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1],
        b = pts[i],
        ka = key(a),
        kb = key(b);
      coordinates.set(ka, { lat: a.lat, lon: a.lon });
      coordinates.set(kb, { lat: b.lat, lon: b.lon });
      const dx =
          (b.lon - a.lon) * 111.32 * Math.cos((a.lat * Math.PI) / 180),
        dy = (b.lat - a.lat) * 111.32,
        km = Math.hypot(dx, dy),
        edge = {
          to: kb,
          km,
          highway,
          surface: tags.surface,
          maxspeedKph,
          lanes: Number.isFinite(lanes) ? lanes : null,
          bridge: tags.bridge,
          tunnel: tags.tunnel,
          pm25: nearestPm25((a.lat + b.lat) / 2, (a.lon + b.lon) / 2),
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
      if (!graph.has(ka)) graph.set(ka, []);
      if (!graph.has(kb)) graph.set(kb, []);
      graph.get(ka).push(edge);
      graph.get(kb).push({
        ...edge,
        to: ka,
        oneway: reversedDirection(oneway),
        onewayBicycle: reversedDirection(onewayBicycle),
        onewayFoot: reversedDirection(onewayFoot),
      });
    }
  }
  const cityBounds = L.latLngBounds([17.6, 83.1], [17.87, 83.4]);
  map.fitBounds(cityBounds.pad(0.02));
  document.getElementById("status").textContent =
    "Road network loaded. " +
    (pm25GridMeta
      ? "CREA PM₂.₅ background grid " +
        pm25GridMeta.periodStart +
        " to " +
        pm25GridMeta.periodEnd +
        " attached to road segments. "
      : "CREA PM₂.₅ grid unavailable; route exposure will use the reference-station or fallback value. ") +
    "Search for a start and destination in Visakhapatnam.";
}
function searchPlaces(id) {
  const input = document.getElementById(id),
    menu = document.getElementById(id + "Suggestions");
  let timer;
  input.addEventListener("input", () => {
    selectedPlaces[id] = null;
    clearTimeout(timer);
    const query = input.value.trim();
    if (query.length < 3) {
      menu.replaceChildren();
      menu.hidden = true;
      return;
    }
    menu.hidden = false;
    menu.textContent = "Searching…";
    timer = setTimeout(async () => {
      try {
        const r = await fetch(
          "/api/geocode?q=" + encodeURIComponent(query),
        );
        const data = await r.json();
        if (!r.ok) throw new Error(data.error || "Place search failed");
        menu.replaceChildren();
        if (!data.results.length) {
          menu.textContent =
            "No results in the demo area. Try a nearby street or landmark.";
          return;
        }
        for (const place of data.results) {
          const button = document.createElement("button");
          button.type = "button";
          button.className = "place-option";
          button.textContent = place.displayName;
          button.addEventListener("click", () => {
            input.value = place.displayName;
            selectedPlaces[id] = {
              lat: place.lat,
              lon: place.lon,
              name: place.displayName,
            };
            menu.hidden = true;
            map.setView([place.lat, place.lon], 16);
          });
          menu.appendChild(button);
        }
      } catch (e) {
        menu.textContent = e.message;
      }
    }, 700);
  });
  input.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      const first = menu.querySelector("button");
      if (first) {
        e.preventDefault();
        first.click();
      }
    }
  });
}
function setupPlaceSearch(id) {
  const input = document.getElementById(id),
    button = document.getElementById(id + "Search"),
    menu = document.getElementById(id + "Suggestions");
  const run = async () => {
    const query = input.value.trim();
    if (query.length < 3) {
      menu.hidden = false;
      menu.textContent = "Enter at least 3 characters.";
      return;
    }
    button.disabled = true;
    button.textContent = "Searching…";
    menu.hidden = false;
    menu.textContent = "Searching OpenStreetMap…";
    try {
      const response = await fetch(
          "/api/geocode?q=" + encodeURIComponent(query),
        ),
        data = await response.json();
      if (!response.ok)
        throw new Error(data.error || "Place search failed");
      menu.replaceChildren();
      const results = data.results;
      if (!results.length) {
        menu.textContent =
          "No results in this demo area. Try a nearby street or landmark.";
        selectedPlaces[id] = null;
        return;
      }
      for (const place of results) {
        const option = document.createElement("button");
        option.type = "button";
        option.className = "place-option";
        option.textContent = place.displayName;
        option.addEventListener("click", () => {
          input.value = place.displayName;
          selectedPlaces[id] = {
            lat: place.lat,
            lon: place.lon,
            name: place.displayName,
          };
          menu.hidden = true;
          map.setView([place.lat, place.lon], 16);
        });
        menu.appendChild(option);
      }
    } catch (error) {
      menu.textContent = error.message;
      selectedPlaces[id] = null;
    } finally {
      button.disabled = false;
      button.textContent =
        id === "from" ? "Search start" : "Search destination";
    }
  };
  button.addEventListener("click", run);
  input.addEventListener("input", () => {
    selectedPlaces[id] = null;
    menu.hidden = true;
  });
  input.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
      event.preventDefault();
      run();
    }
  });
}
setupPlaceSearch("from");
setupPlaceSearch("to");
async function weightedDijkstra(start, end, cost, score) {
  const dist = new Map([[start, 0]]),
    prev = new Map(),
    heap = [];
  heapPush(heap, { node: start, cost: 0 });
  let visits = 0;
  while (heap.length) {
    const cur = heapPop(heap);
    if (cur.cost !== dist.get(cur.node)) continue;
    if (++visits % 3000 === 0) await yieldToBrowser();
    if (cur.node === end) break;
    for (const e of graph.get(cur.node) || []) {
      if (!edgeAllowed(e, currentMode)) continue;
      const next = cur.cost + score(e);
      if (next < (dist.get(e.to) ?? Infinity)) {
        dist.set(e.to, next);
        prev.set(e.to, { node: cur.node, edge: e });
        heapPush(heap, { node: e.to, cost: next });
      }
    }
  }
  if (!dist.has(end)) return null;
  const nodes = [end],
    edges = [];
  for (let n = end; n !== start; ) {
    const p = prev.get(n);
    if (!p) return null;
    edges.unshift(p.edge);
    n = p.node;
    nodes.unshift(n);
  }
  return {
    nodes,
    edges,
    time: edges.reduce((sum, e) => sum + cost(e).time, 0),
    exposure: edges.reduce((sum, e) => sum + cost(e).exposure, 0),
  };
}
let latestCsvRows = [];
const planButton = document.getElementById("plan");
const routeInputs = ["from", "to", "fromSearch", "toSearch", "mode", "budget"]
  .map((id) => document.getElementById(id));
function clearDisplayedRoutes() {
  if (fastLine) map.removeLayer(fastLine);
  if (weightedLine) map.removeLayer(weightedLine);
  if (cleanLine) map.removeLayer(cleanLine);
  if (markers) map.removeLayer(markers);
  fastLine = weightedLine = cleanLine = markers = null;
}
async function runRouteComparison() {
  if (!graph.size) {
    document.getElementById("status").textContent =
      "Loading OpenStreetMap roads…";
    return;
  }
  if (!selectedPlaces.from || !selectedPlaces.to) {
    document.getElementById("status").textContent =
      "Type both places, search, then select a result for each.";
    return;
  }
  const budget = Number(document.getElementById("budget").value),
    mode = document.getElementById("mode").value,
    cost = weights(mode);
  currentMode = mode;
  document.getElementById("status").textContent =
    "Calculating route options…";
  const startAttachment = nearestModeRoadAttachment(
      selectedPlaces.from,
      mode,
      "start",
    ),
    endAttachment = nearestModeRoadAttachment(selectedPlaces.to, mode, "end");
  let start = startAttachment?.node,
    end = endAttachment?.node,
    startGap = startAttachment?.meters,
    endGap = endAttachment?.meters,
    t = performance.now(),
    f = start != null && end != null && start !== end &&
      hasAllowedOutgoing(start, mode) && hasAllowedIncoming(end, mode)
      ? await fastest(start, end, cost)
      : null,
    fastMs = performance.now() - t,
    usedModeAdjustment = false;
  if (!f) {
    const nearby = findNearbyConnectedAttachments(
      nearbyModeAttachments(selectedPlaces.from, mode, "start"),
      nearbyModeAttachments(selectedPlaces.to, mode, "end"),
      mode,
    );
    if (nearby) {
      start = nearby.start.node;
      end = nearby.end.node;
      startGap = nearby.start.meters;
      endGap = nearby.end.meters;
      usedModeAdjustment = true;
      t = performance.now();
      f = start === end ? null : await fastest(start, end, cost);
      fastMs = performance.now() - t;
    }
  }
  if (!f) {
    latestCsvRows = [];
    clearDisplayedRoutes();
    document.getElementById("comparisonBody").innerHTML =
      '<tr><td colspan="7">No connected road path found for these locations and travel mode.</td></tr>';
    document.getElementById("status").textContent =
      "No " + mode + " route was found between mode-accessible road points within " +
      MAX_SNAP_METERS + " m of each selected place. Try a nearby map result.";
    return;
  }
  t = performance.now();
  const astarRoute = await aStar(start, end, cost),
    astarMs = performance.now() - t;
  t = performance.now();
  const weighted = await weightedDijkstra(start, end, cost, (e) => {
      const w = cost(e);
      return (
        w.time +
        (4 * w.exposure) / Math.max(pm25GridMean || airReading || 1, 1)
      );
    }),
    weightedMs = performance.now() - t;
  const fastExposureValue = f.edges.reduce(
      (sum, e) => sum + cost(e).exposure,
      0,
    ),
    samePath = (a, b) =>
      a.length === b.length && a.every((node, i) => node === b[i]);
  t = performance.now();
  const exposureRoute = await weightedDijkstra(
      start,
      end,
      cost,
      (e) => cost(e).exposure,
    ),
    conservativeRoute = await weightedDijkstra(start, end, cost, (e) => {
      const w = cost(e);
      return (
        w.time +
        (64 * w.exposure) / Math.max(pm25GridMean || airReading || 1, 1)
      );
    }),
    paretoResult = await paretoLabelSearch(
      start,
      end,
      budget,
      cost,
      [f, weighted, exposureRoute, conservativeRoute],
      (expanded) => {
        document.getElementById("status").textContent =
          "Searching Pareto route options… " +
          expanded.toLocaleString() +
          " labels expanded.";
      },
    ),
    paretoMs = performance.now() - t,
    paretoFrontier = paretoResult.frontier,
    constrained =
      paretoFrontier
        .filter(
          (route) =>
            route.exposure < fastExposureValue &&
            !samePath(route.nodes, f.nodes) &&
            !(weighted && samePath(route.nodes, weighted.nodes)),
        )
        .sort((a, b) => a.exposure - b.exposure || a.time - b.time)[0] ||
      null,
    constrainedIsDistinct = !!constrained,
    fallback = !!f && !constrained && f.time <= budget;
  const exposureOf = (route) =>
      route?.exposure ??
      route?.edges?.reduce((sum, e) => sum + cost(e).exposure, 0),
    distanceOf = (route) =>
      route?.edges?.reduce((sum, e) => sum + e.km, 0) ?? 0;
  clearDisplayedRoutes();
  fastLine = L.polyline(pathCoords(f.nodes), {
    color: "#ea8a42",
    weight: 7,
    dashArray: "10 8",
    opacity: 0.9,
  }).addTo(map);
  if (weighted) {
    weightedLine = L.polyline(pathCoords(weighted.nodes), {
      color: "#7046a8",
      weight: 8,
      dashArray: "10 6",
      lineCap: "round",
      opacity: 0.95,
    }).addTo(map);
  }
  if (constrained)
    cleanLine = L.polyline(pathCoords(constrained.nodes), {
      color: "#087a55",
      weight: 10,
      dashArray: "3 8",
      lineCap: "round",
      opacity: 1,
    }).addTo(map);
  const snappedStart = pathCoords([start])[0],
    snappedEnd = pathCoords([end])[0],
    startPoint = [selectedPlaces.from.lat, selectedPlaces.from.lon],
    endPoint = [selectedPlaces.to.lat, selectedPlaces.to.lon],
    meters = (a, b) =>
      Math.round(
        Math.hypot(
          (a[0] - b[0]) * 111320,
          (a[1] - b[1]) * 111320 * Math.cos((a[0] * Math.PI) / 180),
        ),
      );
  const measuredStartGap = meters(startPoint, snappedStart),
    measuredEndGap = meters(endPoint, snappedEnd),
    snapSummary =
      (usedModeAdjustment
        ? "Connected " + mode + " road snaps (up to " + MAX_SNAP_METERS + " m per endpoint): "
        : mode + " road snaps (nearest mode-accessible roads): ") +
      measuredStartGap +
      " m from start, " +
      measuredEndGap +
      " m from destination." +
      (measuredStartGap > 150 || measuredEndGap > 150
        ? " Check the dashed connectors; one or both selected places are far from mapped roads."
        : "");
  markers = L.layerGroup([
    L.circleMarker(startPoint, {
      radius: 9,
      color: "#174ea6",
      fillColor: "#fff",
      fillOpacity: 1,
      weight: 4,
    }).bindTooltip("Selected start"),
    L.circleMarker(endPoint, {
      radius: 9,
      color: "#b45309",
      fillColor: "#fff",
      fillOpacity: 1,
      weight: 4,
    }).bindTooltip("Selected destination"),
    L.circleMarker(snappedStart, {
      radius: 5,
      color: "#174ea6",
      fillColor: "#174ea6",
      fillOpacity: 1,
    }).bindTooltip("Start road snap: " + measuredStartGap + " m"),
    L.circleMarker(snappedEnd, {
      radius: 5,
      color: "#b45309",
      fillColor: "#b45309",
      fillOpacity: 1,
    }).bindTooltip("Destination road snap: " + measuredEndGap + " m"),
    L.polyline([startPoint, snappedStart], {
      color: "#174ea6",
      dashArray: "3 5",
      weight: 2,
    }),
    L.polyline([endPoint, snappedEnd], {
      color: "#b45309",
      dashArray: "3 5",
      weight: 2,
    }),
  ]).addTo(map);
  const viewPoints = [
    ...pathCoords(f.nodes),
    ...(weighted ? pathCoords(weighted.nodes) : []),
    ...(constrained ? pathCoords(constrained.nodes) : []),
    startPoint,
    endPoint,
  ];
  map.fitBounds(L.latLngBounds(viewPoints), {
    padding: [28, 28],
    maxZoom: 15,
  });
  document.getElementById("fastTime").textContent =
    Math.round(f.time) + " min";
  document.getElementById("cleanTime").textContent = constrained
    ? Math.round(constrained.time) + " min"
    : "No feasible route";
  const fastExposure = exposureOf(f);
  document.getElementById("reduction").textContent = constrained
    ? Math.max(
        0,
        Math.round((1 - exposureOf(constrained) / fastExposure) * 100),
      ) + "%"
    : "—";
  document.getElementById("mapMode").textContent = mode;
  const routes = [
    { name: "Fastest Dijkstra", route: f, ms: fastMs },
    { name: "A* (fastest objective)", route: astarRoute, ms: astarMs },
    {
      name: "Pollution-weighted Dijkstra",
      route: weighted,
      ms: weightedMs,
    },
    {
      name: constrained
        ? "Pareto label-setting" +
          (paretoResult.complete ? " (" : " (partial; cap reached, ") +
          paretoFrontier.length +
          (paretoResult.complete ? " frontier routes)" : " routes)")
        : paretoResult.complete
          ? "Pareto label-setting (no distinct alternative)"
          : "Pareto label-setting (partial; cap reached)",
      route: constrained,
      ms: paretoMs,
    },
  ];
  latestCsvRows = routes.map((x) => ({
    algorithm: x.name,
    distance: x.route ? distanceOf(x.route) : null,
    travelTime: x.route?.time ?? null,
    exposure: x.route ? exposureOf(x.route) : null,
    exposureReduction: x.route
      ? ((fastExposure - exposureOf(x.route)) / fastExposure) * 100
      : null,
    timeOverhead: x.route
      ? ((x.route.time - f.time) / f.time) * 100
      : null,
    executionMs: x.ms,
    routeNodeSequence: x.route?.nodes?.join(">") || "",
    paretoFrontierSize: paretoFrontier.length,
    paretoLabelsExpanded: paretoResult.labelsExpanded,
    paretoMaxLabelsAtNode: paretoResult.maxLabelsAtNode,
    paretoSearchComplete: paretoResult.complete,
    paretoSearchLabelCap: paretoResult.labelCap ?? "",
    laneTaggedLengthPct: routeTagCoverage(x.route?.edges || [], "lanes"),
    maxspeedTaggedLengthPct: routeTagCoverage(
      x.route?.edges || [],
      "maxspeedKph",
    ),
    surfaceTaggedLengthPct: routeTagCoverage(
      x.route?.edges || [],
      "surface",
    ),
    creaPm25Source: pm25GridMeta?.source || "Unavailable",
    creaPm25Version: pm25GridMeta?.datasetVersion || "",
    creaPm25PeriodStart: pm25GridMeta?.periodStart || "",
    creaPm25PeriodEnd: pm25GridMeta?.periodEnd || "",
    creaGridResolutionKm: pm25GridMeta?.nativeResolutionKm || "",
    referenceStationPm25: airReading ?? "",
    referenceStationTimestamp: airReadingTimestamp ?? "",
    osmExtractDate: "2026-11-26",
  }));
  latestCsvRows.push(
    ...paretoFrontier.map((route, index) => ({
      algorithm: "Pareto frontier " + (index + 1),
      distance: distanceOf(route),
      travelTime: route.time,
      exposure: route.exposure,
      exposureReduction: ((fastExposure - route.exposure) / fastExposure) * 100,
      timeOverhead: ((route.time - f.time) / f.time) * 100,
      executionMs: paretoMs,
      routeNodeSequence: route.nodes.join(">"),
      paretoFrontierSize: paretoFrontier.length,
      paretoLabelsExpanded: paretoResult.labelsExpanded,
      paretoMaxLabelsAtNode: paretoResult.maxLabelsAtNode,
      paretoSearchComplete: paretoResult.complete,
      paretoSearchLabelCap: paretoResult.labelCap ?? "",
      laneTaggedLengthPct: routeTagCoverage(route.edges, "lanes"),
      maxspeedTaggedLengthPct: routeTagCoverage(
        route.edges,
        "maxspeedKph",
      ),
      surfaceTaggedLengthPct: routeTagCoverage(route.edges, "surface"),
      creaPm25Source: pm25GridMeta?.source || "Unavailable",
      creaPm25Version: pm25GridMeta?.datasetVersion || "",
      creaPm25PeriodStart: pm25GridMeta?.periodStart || "",
      creaPm25PeriodEnd: pm25GridMeta?.periodEnd || "",
      creaGridResolutionKm: pm25GridMeta?.nativeResolutionKm || "",
      referenceStationPm25: airReading ?? "",
      referenceStationTimestamp: airReadingTimestamp ?? "",
      osmExtractDate: "2026-11-26",
    })),
  );
  document.getElementById("comparisonBody").innerHTML = routes
    .map((x) => {
      const ex = x.route ? exposureOf(x.route) : null,
        over = x.route ? ((x.route.time - f.time) / f.time) * 100 : null,
        reduction = x.route
          ? ((fastExposure - ex) / fastExposure) * 100
          : null;
      return (
        "<tr><td>" +
        x.name +
        "</td><td>" +
        (x.route ? distanceOf(x.route).toFixed(2) : "—") +
        "</td><td>" +
        (x.route ? x.route.time.toFixed(1) : "No route") +
        "</td><td>" +
        (ex === null ? "—" : ex.toFixed(1)) +
        "</td><td>" +
        (over === null ? "—" : over.toFixed(1) + "%") +
        "</td><td>" +
        (reduction === null ? "—" : reduction.toFixed(1) + "%") +
        "</td><td>" +
        x.ms.toFixed(2) +
        "</td></tr>"
      );
    })
    .join("");
  const paretoNotice = paretoResult.complete
    ? "The exact Pareto search completed. "
    : "Walking Pareto search reached its " +
      paretoResult.labelCap.toLocaleString() +
      "-label cap; its frontier is partial and may omit alternatives. ";
  document.getElementById("status").textContent = paretoResult.complete
    ? fallback
      ? paretoNotice +
        "It found " +
      paretoFrontier.length +
        " nondominated paths, but none is a distinct lower-exposure alternative to the displayed routes."
      : constrained
        ? paretoNotice +
          "Compared routing methods. The exact frontier contains " +
        paretoFrontier.length +
        " nondominated paths within the budget; pollution cost uses CREA gridded PM₂.₅ with a relative OSM road-class adjustment."
        : "No route fits the time budget. " + paretoNotice
    : paretoNotice +
      (constrained
        ? "Showing the best distinct lower-exposure alternative found within the budget so far."
        : "Showing the available fastest and weighted routes; no distinct lower-exposure alternative was confirmed before the cap.");
  const pollutionSummary = pm25GridMeta
    ? "PM₂.₅ source: CREA " +
      pm25GridMeta.periodStart +
      "–" +
      pm25GridMeta.periodEnd +
      ", 10 km grid; road class is a relative adjustment."
    : "PM₂.₅ grid unavailable; current station or fallback value used.";
  document.getElementById("status").textContent +=
    " " + pollutionSummary + " " + snapSummary;
}
let routeComparisonRunning = false;
planButton.onclick = async () => {
  if (routeComparisonRunning) return;
  routeComparisonRunning = true;
  planButton.disabled = true;
  routeInputs.forEach((input) => (input.disabled = true));
  try {
    await runRouteComparison();
  } catch (error) {
    document.getElementById("status").textContent =
      "Route comparison failed: " + (error?.message || error);
  } finally {
    routeComparisonRunning = false;
    planButton.disabled = false;
    routeInputs.forEach((input) => (input.disabled = false));
  }
};
document.getElementById("downloadCsv").onclick = () => {
  if (!latestCsvRows.length) return;
  const header = [
    "start",
    "destination",
    "mode",
    "time_budget_min",
    "algorithm",
    "distance_km",
    "estimated_travel_time_min",
    "modeled_exposure_cost_relative_units",
    "time_overhead_percent",
    "exposure_reduction_vs_fastest_percent",
    "execution_ms",
    "route_node_sequence",
    "pareto_frontier_size",
    "pareto_labels_expanded",
    "pareto_max_labels_at_node",
    "pareto_search_complete",
    "pareto_search_label_cap",
    "osm_lanes_tagged_length_percent",
    "osm_maxspeed_tagged_length_percent",
    "osm_surface_tagged_length_percent",
    "crea_pm25_source",
    "crea_pm25_dataset_version",
    "crea_pm25_period_start",
    "crea_pm25_period_end",
    "crea_pm25_grid_resolution_km",
    "reference_station_pm25_not_used_for_routing",
    "reference_station_timestamp_utc",
    "osm_extract_date",
  ];
  const esc = (x) => '"' + String(x ?? "").replace(/"/g, '""') + '"';
  const lines = [
    header.map(esc).join(","),
    ...latestCsvRows.map((r) =>
      [
        selectedPlaces.from?.name,
        selectedPlaces.to?.name,
        document.getElementById("mode").value,
        document.getElementById("budget").value,
        r.algorithm,
        r.distance,
        r.travelTime,
        r.exposure,
        r.timeOverhead,
        r.exposureReduction,
        r.executionMs,
        r.routeNodeSequence,
        r.paretoFrontierSize,
        r.paretoLabelsExpanded,
        r.paretoMaxLabelsAtNode,
        r.paretoSearchComplete,
        r.paretoSearchLabelCap,
        r.laneTaggedLengthPct,
        r.maxspeedTaggedLengthPct,
        r.surfaceTaggedLengthPct,
        r.creaPm25Source,
        r.creaPm25Version,
        r.creaPm25PeriodStart,
        r.creaPm25PeriodEnd,
        r.creaGridResolutionKm,
        r.referenceStationPm25,
        r.referenceStationTimestamp,
        r.osmExtractDate,
      ]
        .map(esc)
        .join(","),
    ),
  ];
  const blob = new Blob([lines.join("\r\n")], {
      type: "text/csv;charset=utf-8",
    }),
    url = URL.createObjectURL(blob),
    a = document.createElement("a");
  a.href = url;
  a.download = "cleanroute-comparison.csv";
  a.click();
  URL.revokeObjectURL(url);
};
document.getElementById("loadAir").onclick = async () => {
  const value = document.getElementById("airValue"),
    meta = document.getElementById("airMeta");
  value.textContent = "Loading…";
  try {
    const r = await fetch("/api/air-quality"),
      data = await r.json();
    if (!r.ok)
      throw new Error(
        data.detail || data.error || "OpenAQ error " + r.status,
      );
    const pm = (data.results || [])
      .filter((x) =>
        ["pm25", "pm2.5"].includes(
          (x.parameter?.name || "").toLowerCase(),
        ),
      )
      .sort(
        (a, b) =>
          new Date(b.datetime?.utc || 0) - new Date(a.datetime?.utc || 0),
      )[0];
    if (!pm)
      throw new Error("No PM2.5 reading was returned for this station.");
    airReading = Number(pm.value);
    airReadingTimestamp = pm.datetime?.utc || pm.datetime?.local || null;
    value.textContent =
      "PM2.5 " + pm.value + " " + (pm.parameter?.units || "µg/m³");
    meta.textContent =
      "Most recent station reading" +
      (pm.datetime?.utc
        ? " · " + new Date(pm.datetime.utc).toLocaleString()
        : "") +
      ". OpenAQ location 5628. Station value, not a road measurement.";
  } catch (e) {
    value.textContent = "Could not load";
    meta.textContent = e.message;
  }
};
loadRoads().catch(
  (e) => (document.getElementById("status").textContent = e.message),
);
document.getElementById("loadAir").click();
