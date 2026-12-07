import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);

// Exercise the actual preload fallback, Express handlers, and venue cache together.
test("neutral venues work during an outage and fallback cache recovers after 30 seconds", async t => {
  const nativeFetch = global.fetch;
  const oldKey = process.env.CFBD_API_KEY;
  const oldGoogleKey = process.env.GOOGLE_MAPS_API_KEY;
  process.env.CFBD_API_KEY = "test-only";
  process.env.GOOGLE_MAPS_API_KEY = "test-only";
  let outage = true;
  let upstreamCalls = 0;
  let placesLocation;
  const placesLocations = [];
  let now = Date.now();
  t.mock.method(Date, "now", () => now);
  t.mock.method(console, "warn", () => {});
  global.fetch = async (input, options) => {
    const url = String(input);
    if (url === "https://api.collegefootballdata.com/venues") {
      upstreamCalls += 1;
      return outage ? new Response("Temporary outage", { status: 503 }) : Response.json([
        { id: 3687, name: "AT&T Stadium", city: "Arlington", state: "TX", latitude: 32.747778, longitude: -97.092778 },
        { id: 999999, name: "New Venue", city: "Test City", state: "TX" },
        { id: 11946, name: "Juan Ramón Loubriel Stadium", city: "Bayamon", state: null, latitude: null, longitude: null },
      ]);
    }
    assert.equal(url, "https://places.googleapis.com/v1/places:searchNearby");
    placesLocation = JSON.parse(options.body).locationRestriction.circle.center;
    placesLocations.push(placesLocation);
    return Response.json({ places: [] });
  };
  require("../backend/src/cfbdFallback.js");
  const app = require("../backend/src/server.js");
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  const base = `http://127.0.0.1:${server.address().port}/football/venues/`;
  async function checkPuertoRicoVenues() {
    for (const [id, city, latitude, longitude] of [[4882, "San Juan", 18.41667, -66.07306], [11946, "Bayamon", 18.393425, -66.15085]]) {
      const response = await nativeFetch(base + id);
      assert.equal(response.status, 200);
      const venue = await response.json();
      assert.equal(venue.state, "PR");
      assert.equal(venue.city.normalize("NFD").replace(/\p{Diacritic}/gu, ""), city);
      assert.equal(venue.latitude, latitude);
      assert.equal(venue.longitude, longitude);
      const places = await nativeFetch(base + id + "/places?category=hotel");
      assert.equal(places.status, 200);
      assert.ok(placesLocations.some(location => location.latitude === latitude && location.longitude === longitude));
      const data = await places.json();
      assert.equal(data.venue.latitude, latitude);
      assert.equal(data.venue.longitude, longitude);
    }
  }
  try {
    const stadiumResponse = await nativeFetch(base + "3687");
    assert.equal(stadiumResponse.status, 200);
    const stadium = await stadiumResponse.json();
    assert.equal(stadium.name, "AT&T Stadium");
    assert.equal(stadium.city, "Arlington");
    assert.equal(stadium.state, "TX");
    assert.equal(stadium.latitude, 32.747778);
    const texasTech = await (await nativeFetch(base + "3784")).json();
    assert.equal(texasTech.name, "Galaxy Stadium");
    assert.equal((await nativeFetch(base + "999999")).status, 503);
    const places = await nativeFetch(base + "3687/places?category=hotel");
    assert.equal(places.status, 200);
    assert.deepEqual(placesLocation, { latitude: stadium.latitude, longitude: stadium.longitude });
    assert.equal(upstreamCalls, 1, "Fallback should share a short cache across both handlers");
    await checkPuertoRicoVenues();
    outage = false;
    now += 30_001;
    const recovered = await nativeFetch(base + "999999");
    assert.equal(recovered.status, 200);
    assert.equal((await recovered.json()).name, "New Venue");
    assert.equal(upstreamCalls, 2, "Recovered provider must be retried promptly");
    await checkPuertoRicoVenues();
    now += 30_001;
    assert.equal((await nativeFetch(base + "3687")).status, 200);
    assert.equal((await nativeFetch(base + "111111")).status, 404);
    assert.equal(upstreamCalls, 2, "Healthy provider data retains its normal cache");
  } finally {
    global.fetch = nativeFetch;
    if (oldKey === undefined) delete process.env.CFBD_API_KEY; else process.env.CFBD_API_KEY = oldKey;
    if (oldGoogleKey === undefined) delete process.env.GOOGLE_MAPS_API_KEY; else process.env.GOOGLE_MAPS_API_KEY = oldGoogleKey;
    await new Promise(resolve => server.close(resolve));
  }
});
