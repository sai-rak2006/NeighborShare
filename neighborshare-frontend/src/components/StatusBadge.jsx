function StatusBadge({ value }) {
  const label = typeof value === "string" && value
    ? value.replaceAll("_", " ").toLowerCase().replace(/\b\w/g, (letter) => letter.toUpperCase())
    : "Unknown";
  const className = label.toLowerCase().replace(/[^a-z0-9]+/g, "-");
  return <span className={`status-badge status-${className}`}>{label}</span>;
}

export default StatusBadge;
