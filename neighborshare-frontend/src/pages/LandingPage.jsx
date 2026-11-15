import { useState, useEffect } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";

const categories = [
  { icon: "⌂", name: "Home & garden" },
  { icon: "✳", name: "Tools & DIY" },
  { icon: "⌁", name: "Outdoor" },
  { icon: "▧", name: "Events" },
  { icon: "◌", name: "Electronics" }
];

const steps = [
  {
    number: "01",
    title: "Find what you need",
    description: "Explore useful things shared by people in your neighborhood."
  },
  {
    number: "02",
    title: "Request to borrow",
    description: "Choose your dates and send the owner a booking request."
  },
  {
    number: "03",
    title: "Use it, return it",
    description: "Enjoy what you borrowed, then bring it back to its owner."
  }
];

function LandingPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const [search, setSearch] = useState("");

  useEffect(() => {
    if (location.hash === "#how-it-works") {
      document.getElementById("how-it-works")?.scrollIntoView();
    }
  }, [location.hash]);

  function submitSearch(event) {
    event.preventDefault();
    const query = new URLSearchParams();
    if (search.trim()) {
      query.set("search", search.trim());
    }
    navigate(`/tools${query.size ? `?${query}` : ""}`);
  }

  return (
    <div className="landing-page">
      <section className="hero-section" aria-labelledby="hero-title">
        <div className="hero-content">
          <span className="eyebrow"><span className="eyebrow-line" /> A neighborhood that shares</span>
          <h1 id="hero-title">
            The right thing,
            <br />
            <span>right around</span> the corner.
          </h1>
          <p className="hero-copy">
            Borrow what you need from people nearby. Share what you have.
            Make everyday projects a little easier, together.
          </p>
          <div className="hero-actions">
            <Link className="button" to="/tools">
              Explore what’s nearby <span aria-hidden="true">→</span>
            </Link>
            <Link className="text-link" to="/#how-it-works">
              See how it works
            </Link>
          </div>
          <div className="hero-community-note">
            <span className="community-spark" aria-hidden="true">✳</span>
            <span>Good neighbors make good things happen.</span>
          </div>
        </div>

        <div className="hero-art" aria-hidden="true">
          <div className="art-sun" />
          <div className="art-orbit art-orbit-one" />
          <div className="art-orbit art-orbit-two" />
          <div className="art-hill art-hill-back" />
          <div className="art-hill art-hill-front" />
          <div className="art-house">
            <div className="house-roof" />
            <div className="house-body">
              <span className="house-window house-window-left" />
              <span className="house-door" />
              <span className="house-window house-window-right" />
            </div>
          </div>
          <div className="art-toolbox">
            <div className="toolbox-handle" />
            <div className="toolbox-body">
              <span />
              <span />
              <span />
            </div>
          </div>
          <div className="art-leaf art-leaf-one" />
          <div className="art-leaf art-leaf-two" />
          <div className="art-label">
            <span className="label-dot" />
            <span>Good things, shared nearby</span>
          </div>
        </div>
      </section>

      <section className="search-panel" aria-labelledby="search-title">
        <div className="search-heading">
          <span className="eyebrow">Start close to home</span>
          <h2 id="search-title">What could you use?</h2>
        </div>
        <form className="visual-search" onSubmit={submitSearch}>
          <label className="search-field">
            <span className="search-field-icon" aria-hidden="true">⌕</span>
            <span className="search-field-copy">
              <span>What are you looking for?</span>
              <input
                aria-label="Search tools by title"
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Try a ladder, a drill…"
                value={search}
              />
            </span>
          </label>
          <button className="button search-button" type="submit">
            Search <span aria-hidden="true">→</span>
          </button>
        </form>
        <p className="search-caption">Search tool titles, then filter by category, price, or distance.</p>
      </section>

      <section className="section-block categories-section" aria-labelledby="categories-title">
        <div className="section-heading">
          <div>
            <span className="eyebrow">A little bit of everything</span>
            <h2 id="categories-title">Made for the things you do.</h2>
          </div>
          <span className="section-aside">Find more use in the things we already have.</span>
        </div>
        <div className="category-list">
          {categories.map((category) => (
            <div className="category-item" key={category.name}>
              <span className="category-icon" aria-hidden="true">{category.icon}</span>
              <span>{category.name}</span>
            </div>
          ))}
        </div>
      </section>

      <section className="section-block featured-section" aria-labelledby="featured-title">
        <div className="section-heading">
          <div>
            <span className="eyebrow">From your community</span>
            <h2 id="featured-title">Good finds, close by.</h2>
          </div>
          <Link className="text-link" to="/tools">Browse tools <span aria-hidden="true">→</span></Link>
        </div>
        <div className="empty-featured">
          <div className="empty-illustration" aria-hidden="true">
            <span className="empty-sun" />
            <span className="empty-box" />
            <span className="empty-star">✳</span>
          </div>
          <h3>Your next useful find is nearby.</h3>
          <p>Browse current listings shared by your community and find the right tool for the job.</p>
        </div>
      </section>

      <section className="how-section" id="how-it-works" aria-labelledby="how-title">
        <div className="how-intro">
          <span className="eyebrow eyebrow-light">Simple as saying hello</span>
          <h2 id="how-title">Good things happen when we share.</h2>
          <p>Skip the one-time buy. Find what you need nearby and keep useful things in use.</p>
          <Link className="button button-light" to="/register">Join your neighbors <span aria-hidden="true">→</span></Link>
        </div>
        <div className="step-list">
          {steps.map((step) => (
            <article className="step-card" key={step.number}>
              <span className="step-number">{step.number}</span>
              <h3>{step.title}</h3>
              <p>{step.description}</p>
            </article>
          ))}
        </div>
        <span className="how-decoration" aria-hidden="true">✳</span>
      </section>

      <section className="community-section" aria-labelledby="community-title">
        <div className="community-mark" aria-hidden="true">
          <span className="community-ring" />
          <span className="community-center">n</span>
          <span className="community-orbit-dot community-orbit-dot-one" />
          <span className="community-orbit-dot community-orbit-dot-two" />
          <span className="community-orbit-dot community-orbit-dot-three" />
        </div>
        <div className="community-copy">
          <span className="eyebrow">More than a marketplace</span>
          <h2 id="community-title">A little trust goes a long way.</h2>
          <p>
            NeighborShare is built around the idea that our communities already
            have a lot of what we need. Share locally, meet your neighbors, and
            make everyday resources go further.
          </p>
          <Link className="text-link" to="/register">Be part of it <span aria-hidden="true">→</span></Link>
        </div>
        <div className="community-values" aria-label="NeighborShare values">
          <div><span>01</span><strong>Share locally</strong></div>
          <div><span>02</span><strong>Use more thoughtfully</strong></div>
          <div><span>03</span><strong>Build neighborly trust</strong></div>
        </div>
      </section>
    </div>
  );
}

export default LandingPage;
