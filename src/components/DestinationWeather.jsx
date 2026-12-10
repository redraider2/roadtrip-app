import { useEffect, useState } from "react";

export default function DestinationWeather({ venueId, apiBaseUrl }) {
  const [state, setState] = useState({ venueId, loading: true });
  const [refresh, setRefresh] = useState(0);
  useEffect(() => {
    if (!venueId) return;
    const controller = new AbortController();
    async function load() {
      try {
        const venueResponse = await fetch(`${apiBaseUrl}/football/venues/${venueId}`, { signal: controller.signal });
        if (!venueResponse.ok) throw new Error("Venue unavailable");
        const venue = await venueResponse.json();
        if (venue.latitude == null || venue.longitude == null) throw new Error("Coordinates unavailable");
        const response = await fetch(`${apiBaseUrl}/weather?latitude=${encodeURIComponent(venue.latitude)}&longitude=${encodeURIComponent(venue.longitude)}`, { signal: controller.signal });
        if (!response.ok) throw new Error("Weather unavailable");
        const weather = await response.json();
        if (!Number.isFinite(weather.temperatureF) || !Number.isFinite(Date.parse(weather.observedAt))) throw new Error("Invalid weather");
        if (!controller.signal.aborted) setState({ venueId, weather, city: venue.city, loading: false });
      } catch {
        if (!controller.signal.aborted) setState({ venueId, loading: false, error: true });
      }
    }
    load();
    const timer = window.setInterval(load, 10 * 60_000);
    return () => { controller.abort(); window.clearInterval(timer); };
  }, [venueId, apiBaseUrl, refresh]);
  if (!venueId) return null;
  const current = state.venueId === venueId ? state : { loading: true };
  const stale = current.weather && Date.now() - Date.parse(current.weather.observedAt) > 2 * 60 * 60_000;
  return <aside className="destination-weather" aria-label="Current destination weather" aria-live="polite">
    <div><h2 className="destination-weather-heading">Destination weather{current.city ? <span> · {current.city}</span> : null}</h2>
      {current.loading ? <p>Checking current weather…</p> : current.error || stale ? <><p>Current weather is unavailable.</p><button className="ghost-button" type="button" onClick={() => setRefresh(value => value + 1)}>Try again</button></> : <>
        <p><strong className="weather-temperature">{current.weather.temperatureF}°F</strong> {current.weather.description}</p>
        <small>Nearby station: {current.weather.station} · Observed {new Date(current.weather.observedAt).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZoneName: "short" })}</small>
      </>}
    </div><small><a href="https://www.weather.gov/" target="_blank" rel="noreferrer">National Weather Service</a><br />Current conditions, not a forecast for your game.</small>
  </aside>;
}
