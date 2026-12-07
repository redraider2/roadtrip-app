const reviewedVenues = require("../data/footballVenueCorrections.json").venues;

// The games feed can announce a venue before the directory has a complete
// record. Supplement only these reviewed provider IDs, including on healthy
// directory responses; never match an unfamiliar venue by city or name alone.
function completeFootballVenues(venues) {
  const completed = new Map(venues.map(venue => [String(venue.id), venue]));
  for (const reviewed of reviewedVenues) {
    const provider = completed.get(String(reviewed.id));
    const venue = { ...reviewed, ...provider };
    for (const field of ["name", "city", "state", "latitude", "longitude"]) {
      if (venue[field] === null || venue[field] === undefined || venue[field] === "") {
        venue[field] = reviewed[field];
      }
    }
    completed.set(String(reviewed.id), venue);
  }
  return [...completed.values()];
}

module.exports = { completeFootballVenues };
