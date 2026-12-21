const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");

// Load simple KEY=value entries from .env; this project-local value takes precedence.
const envFile = path.join(__dirname, ".env");
if (fs.existsSync(envFile)) {
  for (const line of fs.readFileSync(envFile, "utf8").split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
    if (match) process.env[match[1]] = match[2].replace(/^(['"])(.*)\1$/, "$2");
  }
}

const file = path.join(__dirname, "public", "index.html");
const port = Number(process.env.PORT || 3000);
const geocodeCache = new Map();
let nextGeocodeAllowedAt = 0;
let geocodeQueue = Promise.resolve();
http
  .createServer(async (req, res) => {
    if (req.url === "/styles.css") {
      fs.readFile(path.join(__dirname, "public", "styles.css"), (err, data) => {
        if (err) {
          res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
          return res.end("Stylesheet not found.");
        }
        res.writeHead(200, {
          "Content-Type": "text/css; charset=utf-8",
          "Cache-Control": "no-store",
        });
        res.end(data);
      });
      return;
    }
    if (req.url === "/app.js") {
      fs.readFile(path.join(__dirname, "public", "app.js"), (err, data) => {
        if (err) {
          res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
          return res.end("Application script not found.");
        }
        res.writeHead(200, {
          "Content-Type": "text/javascript; charset=utf-8",
          "Cache-Control": "no-store",
        });
        res.end(data);
      });
      return;
    }
    if (req.url === "/api/air-quality") {
      res.setHeader("Content-Type", "application/json; charset=utf-8");
      res.setHeader("Access-Control-Allow-Origin", "*");
      const key = process.env.OPENAQ_API_KEY?.replace(/\s+/g, "");
      if (!key) {
        res.writeHead(503);
        return res.end(
          JSON.stringify({
            error:
              "Add OPENAQ_API_KEY=your_key to the project .env file, then restart the server.",
          }),
        );
      }
      try {
        const headers = { "X-API-Key": key, Accept: "application/json" };
        const [latestResponse, sensorsResponse] = await Promise.all([
          fetch("https://api.openaq.org/v3/locations/5628/latest", { headers }),
          fetch("https://api.openaq.org/v3/locations/5628/sensors?limit=100", {
            headers,
          }),
        ]);
        if (!latestResponse.ok || !sensorsResponse.ok) {
          const response = !latestResponse.ok
            ? latestResponse
            : sensorsResponse;
          res.writeHead(response.status);
          return res.end(await response.text());
        }
        const [latest, sensors] = await Promise.all([
          latestResponse.json(),
          sensorsResponse.json(),
        ]);
        const sensorById = new Map(
          (sensors.results || []).map((sensor) => [sensor.id, sensor]),
        );
        const results = (latest.results || []).map((item) => {
          const sensor = sensorById.get(item.sensorsId);
          return { ...item, parameter: sensor?.parameter || null };
        });
        res.writeHead(200);
        return res.end(JSON.stringify({ results }));
      } catch (error) {
        res.writeHead(502);
        return res.end(
          JSON.stringify({
            error: "Could not reach OpenAQ.",
            detail: `${error.cause?.code || error.name}: ${error.cause?.message || error.message}`,
          }),
        );
      }
    }
    if (req.url === "/api/health") {
      res.writeHead(200, { "Content-Type": "application/json" });
      return res.end(
        JSON.stringify({
          openaqKeyConfigured: Boolean(process.env.OPENAQ_API_KEY),
        }),
      );
    }
    if (req.url === "/api/roads") {
      fs.readFile(
        path.join(__dirname, "data", "osm-roads.json"),
        (err, data) => {
          if (err) {
            res.writeHead(500);
            return res.end(
              JSON.stringify({ error: "OpenStreetMap extract is missing." }),
            );
          }
          res.writeHead(200, {
            "Content-Type": "application/json; charset=utf-8",
            "Cache-Control": "no-store",
          });
          res.end(data);
        },
      );
      return;
    }
    if (req.url === "/api/pm25-grid") {
      fs.readFile(
        path.join(__dirname, "data", "pm25-vizag-grid.json"),
        (err, data) => {
          if (err) {
            res.writeHead(500);
            return res.end(
              JSON.stringify({ error: "CREA PM2.5 grid subset is missing." }),
            );
          }
          res.writeHead(200, {
            "Content-Type": "application/json; charset=utf-8",
            "Cache-Control": "no-store",
          });
          res.end(data);
        },
      );
      return;
    }
    if (req.url.startsWith("/api/geocode?")) {
      res.setHeader("Content-Type", "application/json; charset=utf-8");
      const query = new URL(req.url, "http://localhost").searchParams
        .get("q")
        ?.trim();
      if (!query || query.length < 3) {
        res.writeHead(400);
        return res.end(
          JSON.stringify({ error: "Enter at least 3 characters." }),
        );
      }
      const cacheKey = query.toLowerCase();
      if (geocodeCache.has(cacheKey)) {
        res.writeHead(200);
        return res.end(JSON.stringify({ results: geocodeCache.get(cacheKey) }));
      }
      try {
        const params = new URLSearchParams({
          format: "jsonv2",
          q: query,
          limit: "5",
          countrycodes: "in",
          bounded: "1",
          viewbox: "83.10,17.87,83.40,17.60",
        });
        const request = geocodeQueue.then(async () => {
          const wait = Math.max(0, nextGeocodeAllowedAt - Date.now());
          if (wait) await new Promise((resolve) => setTimeout(resolve, wait));
          nextGeocodeAllowedAt = Date.now() + 1100;
          return fetch(`https://nominatim.openstreetmap.org/search?${params}`, {
            headers: {
              "User-Agent": "CleanRouteBTechPrototype/1.0",
              Accept: "application/json",
            },
            signal: AbortSignal.timeout(10000),
          });
        });
        geocodeQueue = request.then(
          () => {},
          () => {},
        );
        const response = await request;
        if (!response.ok) {
          res.writeHead(response.status);
          return res.end(
            JSON.stringify({
              error: `Place search returned HTTP ${response.status}.`,
            }),
          );
        }
        const places = (await response.json()).map((place) => ({
          lat: Number(place.lat),
          lon: Number(place.lon),
          name: place.name || place.display_name,
          displayName: place.display_name,
        }));
        geocodeCache.set(cacheKey, places);
        res.writeHead(200);
        return res.end(JSON.stringify({ results: places }));
      } catch (error) {
        res.writeHead(502);
        return res.end(
          JSON.stringify({
            error: "Place search could not reach OpenStreetMap.",
            detail: error.cause?.code || error.message,
          }),
        );
      }
    }
    fs.readFile(file, (err, data) => {
      if (err) {
        res.writeHead(500);
        return res.end("Could not load demo page");
      }
      res.writeHead(200, {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "no-store",
      });
      res.end(data);
    });
  })
  .listen(port, "127.0.0.1", () =>
    console.log(`Demo running at http://localhost:${port}`),
  );
