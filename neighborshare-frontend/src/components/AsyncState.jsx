function AsyncState({ title, message, action, error = false }) {
  return (
    <section className={`tool-state${error ? " tool-state-error" : ""}`} role={error ? "alert" : "status"}>
      <span className="eyebrow">{error ? "Something went wrong" : "NeighborShare"}</span>
      <h2>{title}</h2>
      <p>{message}</p>
      {action}
    </section>
  );
}

export default AsyncState;
