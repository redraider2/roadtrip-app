import { formatGameDate } from "../lib/formatters.js";
import { gameResult } from "../lib/footballSchedule.js";

export default function TeamSchedule({ games, team, season, loading, error }) {
  const sorted = [...games].sort((a, b) => (Date.parse(a.startDate) || Infinity) - (Date.parse(b.startDate) || Infinity));
  return <details className="team-schedule"><summary>
    <span className="team-schedule-label"><strong>Schedule & results</strong><span>{team} · {season} season</span></span>
    <span className="team-schedule-action"><span className="schedule-show">View schedule →</span><span className="schedule-hide">Hide schedule ↑</span></span>
  </summary>
    <p>Home, away, and neutral-site games. Results update with the schedule provider; this is not a live scoreboard.</p>
    {loading ? <p>Loading schedule…</p> : error ? <p>Schedule and results are unavailable. Try choosing the team again.</p> : sorted.length ? <div className="schedule-table-wrap"><table><caption>{team} · {season} season</caption><thead><tr><th scope="col">Date / kickoff</th><th scope="col">Matchup</th><th scope="col">Result / status</th></tr></thead><tbody>
      {sorted.map(game => <tr key={game.id}><td>{formatGameDate(game.startDate, game.startTimeTBD)}</td><td>{game.awayTeam} {game.neutralSite ? "vs" : "at"} {game.homeTeam}{game.eventName ? ` · ${game.eventName}` : game.neutralSite ? " · Neutral site" : ""}</td><td>{gameResult(game, team)}</td></tr>)}
    </tbody></table></div> : <p>No schedule is available for this season yet.</p>}
    <small>Schedule and scores: CollegeFootballData. Times shown in your device’s time zone.</small>
  </details>;
}
