import test from "node:test";
import assert from "node:assert/strict";
import { createShareUrl, readSharedTrip, readGuestTrip, readInitialTrip, GUEST_TRIP_KEY } from "../src/lib/guestTrips.js";

const trip = { id: 35, title: "A fan’s weekend 🏈", start: "123 Private Street", end: "Tuscaloosa, AL", venueId: "3657", notes: "PRIVATE TRIP NOTE", token: "SECRET", game: { id: 1, homeTeam: "Alabama", awayTeam: "Texas", startTimeTBD: true } };
const stops = [{ id: 90, name: "Café", latitude: 33.2, longitude: -87.5, location_type: "restaurant", notes: "PRIVATE STOP NOTE", description: "PRIVATE TRIVIA", is_route_stop: false }];

test("shared links round-trip Unicode and exclude addresses, private notes and account data", () => {
  const link = createShareUrl("https://example.com/roadtrip-app/?demo=private#/home", trip, stops, "6", "Chicago, IL");
  const url = new URL(link);
  assert.equal(url.search, ""); assert.equal(url.pathname, "/roadtrip-app/");
  const draft = readSharedTrip(url.hash);
  assert.equal(draft.trip.title, trip.title); assert.equal(draft.trip.start, "Chicago, IL");
  assert.equal(draft.trip.id, null); assert.equal(draft.trip.isPreview, true);
  assert.equal(draft.stops[0].name, "Café"); assert.equal(draft.stops[0].is_route_stop, false);
  assert.equal(draft.dailyDriveHours, "6");
  assert.doesNotMatch(JSON.stringify(draft), /PRIVATE|SECRET|123 Private|token/);
});

test("recovery retains private notes locally and ignores malformed or unavailable storage", () => {
  const storage = { getItem: () => JSON.stringify({ version: 1, trip: { ...trip, id: null, isPreview: true }, stops, dailyDriveHours: "straight" }) };
  const draft = readGuestTrip(storage);
  assert.equal(draft.trip.notes, trip.notes); assert.equal(draft.stops[0].notes, stops[0].notes);
  assert.equal(draft.stops[0].description, stops[0].description);
  assert.equal(draft.dailyDriveHours, "straight");
  assert.equal(readGuestTrip({ getItem() { throw new Error("blocked"); } }), null);
  assert.equal(readGuestTrip({ getItem: () => "bad-json" }), null);
  assert.equal(readInitialTrip(storage, "#/trip-hq?trip=bad").draft.trip.title, trip.title);
  assert.ok(readInitialTrip(storage, "#/trip-hq?trip=bad").message);
  assert.ok(GUEST_TRIP_KEY);
});

test("share validation rejects malformed and excessive links; missing coordinates never become zero", () => {
  assert.throws(() => readSharedTrip("#/trip-hq?trip=%%%"));
  assert.throws(() => readSharedTrip(`#/trip-hq?trip=${"a".repeat(17000)}`));
  assert.throws(() => createShareUrl("https://example.com", trip, stops, "8", ""));
  assert.throws(() => createShareUrl("https://example.com", trip, Array(41).fill(stops[0]), "8", "Chicago"));
  const draft = readSharedTrip(new URL(createShareUrl("https://example.com", trip, [{ ...stops[0], latitude: null }], "bad", "Chicago")).hash);
  assert.equal(draft.stops.length, 0); assert.equal(draft.dailyDriveHours, "8");
});


test("shared and recovered postseason trips retain neutral-site and CFP host-guide context", async () => {
  const { usesBowlHostGuide } = await import("../src/lib/bowlDestinations.js");
  const bowlTrip = { ...trip, game: { ...trip.game, neutralSite: true, seasonType: "postseason", eventName: "CFP Semifinal", playoff: { competition: "cfp", round: "semifinal", bowlName: "Orange Bowl" } } };
  const draft = readSharedTrip(new URL(createShareUrl("https://example.com", bowlTrip, [], "8", "Chicago")).hash);
  assert.equal(draft.trip.game.neutralSite, true);
  assert.equal(usesBowlHostGuide(draft.trip.game, draft.trip), true);
  assert.equal(draft.trip.game.playoff.bowlName, "Orange Bowl");
});
