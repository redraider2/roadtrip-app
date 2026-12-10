export const GUEST_TRIP_KEY = "kickoff_miles_guest_trip_v1";
const MAX_LINK_LENGTH = 16000;
const text = (value, limit = 300) => typeof value === "string" ? value.slice(0, limit) : "";

// Whitelist public planning fields; never serialize account IDs, notes or credentials.
export function publicTripSnapshot(trip, stops = [], dailyDriveHours = "8", startingCity = "", stopLimit = 40) {
  const game = trip.game;
  return {
    version: 1,
    trip: {
      title: text(trip.title || trip.name, 160),
      start: text(startingCity, 160).trim(), end: text(trip.end),
      venueId: text(String(trip.venueId || ""), 30),
      ...(game ? { game: {
        id: text(String(game.id || ""), 40), homeTeam: text(game.homeTeam, 100),
        awayTeam: text(game.awayTeam, 100), venueId: text(String(game.venueId || ""), 30),
        venue: text(game.venue), startDate: text(game.startDate, 50),
        startTimeTBD: Boolean(game.startTimeTBD),
        neutralSite: Boolean(game.neutralSite), seasonType: text(game.seasonType, 30),
        eventName: text(game.eventName, 160), bowlName: text(game.bowlName, 160),
        ...(game.playoff ? { playoff: { competition: text(game.playoff.competition, 30), round: text(game.playoff.round, 40), roundName: text(game.playoff.roundName, 80), bowlName: text(game.playoff.bowlName, 160) } } : {}),
      } } : {}),
    },
    dailyDriveHours: ["6", "8", "10", "12", "straight"].includes(dailyDriveHours) ? dailyDriveHours : "8",
    stops: stops.slice(0, stopLimit).map((stop, index) => ({
      id: `guest-shared-${index}`, name: text(stop.name, 160),
      latitude: stop.latitude == null ? null : Number(stop.latitude),
      longitude: stop.longitude == null ? null : Number(stop.longitude),
      location_type: text(stop.location_type, 30), order_index: index,
      is_route_stop: stop.is_route_stop !== false, isGuestStop: true,
    })).filter(stop => stop.name && Number.isFinite(stop.latitude) && Math.abs(stop.latitude) <= 90 && Number.isFinite(stop.longitude) && Math.abs(stop.longitude) <= 180),
  };
}

export function createShareUrl(baseUrl, trip, stops, hours, startingCity) {
  if (stops.length > 40) throw new Error("A share link supports up to 40 places. Uncheck saved places to share the main trip.");
  const snapshot = publicTripSnapshot(trip, stops, hours, startingCity);
  if (!snapshot.trip.start || !snapshot.trip.end) throw new Error("Enter a starting city to include in the shared trip.");
  const bytes = new TextEncoder().encode(JSON.stringify(snapshot));
  const encoded = btoa(Array.from(bytes, byte => String.fromCharCode(byte)).join(""))
    .replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
  const url = new URL(baseUrl);
  url.search = "";
  url.hash = `/trip-hq?trip=${encoded}`;
  if (url.href.length > MAX_LINK_LENGTH) throw new Error("This trip is too large for a share link. Try including fewer stops.");
  return url.href;
}

export function readSharedTrip(hash) {
  const encoded = new URLSearchParams(hash.split("?")[1]).get("trip");
  if (!encoded) return null;
  if (encoded.length > MAX_LINK_LENGTH || !/^[A-Za-z0-9_-]+$/.test(encoded)) throw new Error("Invalid trip link");
  const bytes = Uint8Array.from(atob(encoded.replaceAll("-", "+").replaceAll("_", "/")), char => char.charCodeAt(0));
  const data = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
  if (data.version !== 1 || !data.trip || typeof data.trip.start !== "string" || !data.trip.start.trim() || typeof data.trip.end !== "string" || !data.trip.end.trim() || !Array.isArray(data.stops)) throw new Error("Invalid trip link");
  const clean = publicTripSnapshot(data.trip, data.stops, data.dailyDriveHours, data.trip.start);
  return { ...clean, trip: { ...clean.trip, id: null, isPreview: true }, savedAt: new Date().toISOString() };
}

export function readGuestTrip(storage) {
  try {
    const data = JSON.parse(storage.getItem(GUEST_TRIP_KEY));
    if (data?.version !== 1 || !data.trip?.isPreview || typeof data.trip.start !== "string" || typeof data.trip.end !== "string" || !Array.isArray(data.stops)) return null;
    const clean = publicTripSnapshot(data.trip, data.stops, data.dailyDriveHours, data.trip.start, 500);
    // Local drafts retain private notes. Share links always use the public whitelist above.
    return { ...data, ...clean, trip: { ...clean.trip, notes: text(data.trip.notes, 5000), id: null, isPreview: true },
      stops: clean.stops.map(stop => {
        const index = Number(stop.id.split("-").at(-1));
        return { ...stop, notes: text(data.stops[index]?.notes, 5000), description: text(data.stops[index]?.description, 5000) };
      }) };
  } catch { return null; }
}

export function readInitialTrip(storage, hash) {
  try { return { draft: readSharedTrip(hash) || readGuestTrip(storage), message: "" }; }
  catch { return { draft: readGuestTrip(storage), message: "That trip link could not be opened. Your existing draft is still available." }; }
}
