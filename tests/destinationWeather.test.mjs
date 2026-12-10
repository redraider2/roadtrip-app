import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const { normalizeObservation, createWeatherService } = createRequire(import.meta.url)("../backend/src/destinationWeather.js");
const now = Date.now();
const observation = { properties: { temperature: { value: 0, unitCode: "wmoUnit:degC" }, timestamp: new Date(now).toISOString(), textDescription: "Clear" } };
const station = { id: "https://api.weather.gov/stations/KTEST", properties: { name: "Test station" } };

test("weather preserves zero temperatures and rejects missing, stale, future or unknown units", () => {
  assert.equal(normalizeObservation(observation, station, now).temperatureF, 32);
  for (const properties of [
    { ...observation.properties, temperature: { value: null, unitCode: "wmoUnit:degC" } },
    { ...observation.properties, temperature: { value: 20, unitCode: "unknown" } },
    { ...observation.properties, timestamp: new Date(now - 3 * 60 * 60 * 1000).toISOString() },
    { ...observation.properties, timestamp: new Date(now + 60 * 60 * 1000).toISOString() },
  ]) assert.equal(normalizeObservation({ properties }, station, now), null);
});

test("weather uses recent nearby observations, coalesces requests and caches successful responses", async () => {
  const calls = [];
  const service = createWeatherService(async url => {
    calls.push(url);
    const data = url.includes("/points/") ? { properties: { observationStations: "https://api.weather.gov/stations" } } : url.endsWith("/stations") ? { features: [station] } : observation;
    return { ok: true, json: async () => data };
  });
  const [a, b] = await Promise.all([service.load(33.2, -87.5), service.load(33.2, -87.5)]);
  assert.equal(a.temperatureF, 32); assert.deepEqual(a, b);
  await service.load(33.2, -87.5); assert.equal(calls.length, 3);
});

test("weather rejects upstream errors and external discovery URLs", async () => {
  const failed = createWeatherService(async () => ({ ok: false }));
  await assert.rejects(failed.load(33.2, -87.5));
  const redirected = createWeatherService(async () => ({ ok: true, json: async () => ({ properties: { observationStations: "https://example.com/private" } }) }));
  await assert.rejects(redirected.load(33.2, -87.5), /Unsupported weather source/);
});
