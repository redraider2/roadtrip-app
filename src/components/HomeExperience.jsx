import Header from "./Header.jsx";
import SampleTrip from "./SampleTrip.jsx";
import HomeFaq from "./HomeFaq.jsx";
import PlanningInformationLinks from "./PlanningInformationLinks.jsx";

export default function HomeExperience({
  accountLabel,
  children,
  onChooseTeam,
  onBrowseDestinations,
  onViewSampleTrip,
  onOpenSample,
  guestTrip,
  onResumeGuest,
  onDiscardGuest,
}) {
  return (
    <section className="home-experience" aria-labelledby="home-headline">
      <Header />

      <div className="home-hero-stage">
        <div className="home-hero-copy">
          <span className="home-eyebrow">College football road trips start here</span>
          <h1 id="home-headline">
            <span className="home-headline-line home-headline-line-one">
              <span>Let&rsquo;s</span>
              <span>Hit</span>
            </span>
            <span className="home-headline-line">The Road!</span>
          </h1>
          <p>Kickoff Miles is a college football road trip planner. Find routes, places to stay, food stops, and game-day details.</p>
          <p className="home-no-account">Pick your team. Choose a game. No account needed to start.</p>

          <div className="home-actions">
            <button
              type="button"
              className="home-primary-cta"
              onClick={onChooseTeam}
            >
              <span>Choose Your Team</span>
              <span aria-hidden="true">→</span>
            </button>
            <button type="button" className="ghost-button" onClick={onBrowseDestinations}>Explore Destinations</button>
          </div>
          <p className="home-guest-note">
            Your guest trip stays on this browser. Share a copy with friends.
          </p>
          <button type="button" className="home-sample-link" onClick={onViewSampleTrip}>
            See a sample trip <span aria-hidden="true">↓</span>
          </button>
        </div>
      </div>

      {guestTrip ? <section className="home-resume" aria-label="Continue your guest trip">
        <div><span className="section-kicker">SAVED ON THIS BROWSER</span><h2>{guestTrip.title || guestTrip.name}</h2><p>{guestTrip.start} → {guestTrip.end}</p></div>
        <div className="home-resume-actions"><button type="button" className="primary-button" onClick={onResumeGuest}>Continue your trip →</button><button type="button" className="ghost-button" onClick={onDiscardGuest}>Discard guest trip</button></div>
      </section> : null}
      <SampleTrip onOpen={onOpenSample} onChooseTeam={onChooseTeam} onBrowseDestinations={onBrowseDestinations} />
      <HomeFaq />
      <PlanningInformationLinks />

      <details className="home-account-access">
        <summary>{accountLabel}</summary>
        <div className="home-account-content">{children}</div>
      </details>
    </section>
  );
}
