const NWS_ORIGIN = "https://api.weather.gov";
const MAX_AGE_MS = 2 * 60 * 60 * 1000;

function normalizeObservation(observation, station, now = Date.now()) {
  const data = observation?.properties;
  const value = data?.temperature?.value;
  const timestamp = Date.parse(data?.timestamp);
  if (typeof value !== "number" || !Number.isFinite(value) || !Number.isFinite(timestamp) || now - timestamp > MAX_AGE_MS || timestamp > now + 5 * 60000) return null;
  const unit = data.temperature.unitCode;
  if (!["wmoUnit:degC", "wmoUnit:degF"].includes(unit)) return null;
  return {
    temperatureF: Math.round(unit === "wmoUnit:degF" ? value : value * 9 / 5 + 32),
    description: data.textDescription || "Conditions unavailable",
    observedAt: data.timestamp, station: station.properties?.name || station.properties?.stationIdentifier || "Nearby weather station",
    source: "National Weather Service", sourceUrl: "https://www.weather.gov/",
  };
}

function createWeatherService(fetcher = fetch) {
  const cache = new Map();
  const inflight = new Map();
  async function json(url) {
    const parsed = new URL(url);
    if (parsed.origin !== NWS_ORIGIN) throw new Error("Unsupported weather source");
    const response = await fetcher(parsed.href, {
      headers: { "User-Agent": "KickoffMiles (https://www.kickoffmiles.com, support@kickoffmiles.com)", Accept: "application/geo+json" },
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) throw new Error("Weather source unavailable");
    return response.json();
  }
  async function load(latitude, longitude) {
    const key = `${latitude.toFixed(2)},${longitude.toFixed(2)}`;
    const cached = cache.get(key);
    if (cached && cached.expiresAt > Date.now()) return cached.value;
    if (inflight.has(key)) return inflight.get(key);
    const pending = (async () => {
      const point = await json(`${NWS_ORIGIN}/points/${latitude.toFixed(4)},${longitude.toFixed(4)}`);
      const stations = await json(point.properties.observationStations);
      const results = await Promise.allSettled((stations.features || []).slice(0, 3).map(async station => {
        const observation = await json(`${station.id}/observations/latest`);
        return normalizeObservation(observation, station);
      }));
      const value = results.find(result => result.status === "fulfilled" && result.value)?.value;
      if (!value) throw new Error("No recent weather observation available");
      if (cache.size >= 200) cache.delete(cache.keys().next().value);
      cache.set(key, { value, expiresAt: Date.now() + 10 * 60000 });
      return value;
    })().finally(() => inflight.delete(key));
    inflight.set(key, pending);
    return pending;
  }
  return { load };
}

module.exports = { createWeatherService, normalizeObservation };
