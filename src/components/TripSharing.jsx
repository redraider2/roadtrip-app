import { useState } from "react";
import { createShareUrl } from "../lib/guestTrips.js";

export default function TripSharing({ trip, stops, dailyDriveHours, recoveryMessage }) {
  const [open, setOpen] = useState(false);
  const [city, setCity] = useState("");
  const [includeStops, setIncludeStops] = useState(false);
  const [link, setLink] = useState("");
  const [status, setStatus] = useState("");
  function generate(event) {
    event.preventDefault();
    try {
      setLink(createShareUrl(window.location.href, trip, includeStops ? stops : [], dailyDriveHours, city));
      setStatus("Link ready. Anyone with this link can open a separate copy of this plan.");
    } catch (error) { setStatus(error.message); }
  }
  async function copy() {
    try { await navigator.clipboard.writeText(link); setStatus("Trip link copied."); }
    catch { setStatus("Copy the link from the field below."); }
  }
  return <section className="trip-sharing" aria-label="Save and share your trip">
    <div className="trip-sharing-heading">
      <p role="status">{trip.isPreview ? recoveryMessage : "Share a copy of your road trip with friends."}</p>
      <button type="button" className="primary-button" onClick={() => setOpen(!open)} aria-expanded={open}>Share this trip</button>
    </div>
    {open ? <form onSubmit={generate} className="trip-share-form">
      <h2>Preview your shared trip</h2>
      <p>{trip.title || trip.name} · {trip.end}</p>
      <p>Share a starting city instead of your exact address. Private notes and account details stay out of the link.</p>
      <label>Starting city to share<input required maxLength={160} className="trip-input" placeholder="e.g., Chicago, IL" value={city} onChange={event => { setCity(event.target.value); setLink(""); }} /></label>
      <label className="share-checkbox"><input type="checkbox" checked={includeStops} onChange={event => { setIncludeStops(event.target.checked); setLink(""); }} /> Include saved places and route stops ({stops.length})</label>
      {includeStops && stops.length ? <ul>{stops.map(stop => <li key={stop.id}>{stop.name}{stop.is_route_stop !== false ? " · route stop" : ""}</li>)}</ul> : null}
      <button type="submit" className="ghost-button">Create trip link</button>
      {link ? <div className="share-link-result"><label>Trip link<input className="trip-input" readOnly value={link} onFocus={event => event.target.select()} /></label><button type="button" className="primary-button" onClick={copy}>Copy link</button></div> : null}
      <p role="status">{status}</p>
      <small>The link contains a snapshot. Later edits and schedule changes do not update someone else’s copy.</small>
    </form> : null}
  </section>;
}
