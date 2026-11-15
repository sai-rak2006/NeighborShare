function PlaceholderPage({ title, phase, description }) {
  return (
    <section className="placeholder-card" aria-labelledby="page-title">
      <span className="eyebrow">
        {phase ? `Planned for Phase ${phase}` : "NeighborShare"}
      </span>
      <h1 id="page-title">{title}</h1>
      <p>
        {description ||
          "This screen is part of the application route foundation and will be implemented in a later phase."}
      </p>
      <p className="placeholder-disclaimer">
        No account, marketplace, or API action is available on this screen yet.
      </p>
    </section>
  );
}

export default PlaceholderPage;
