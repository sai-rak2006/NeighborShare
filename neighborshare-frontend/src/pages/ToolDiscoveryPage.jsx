import { useEffect, useState } from "react";
import { Link, useLocation, useSearchParams } from "react-router-dom";
import { ApiError, apiRequest } from "../services/api.js";

const PAGE_SIZE = 100;

function readDistanceLocation(stateLocation, params) {
  if (
    stateLocation &&
    Number.isFinite(stateLocation.latitude) &&
    Number.isFinite(stateLocation.longitude)
  ) {
    return stateLocation;
  }
  if (!params.has("latitude") || !params.has("longitude")) {
    return null;
  }
  const latitude = Number(params.get("latitude"));
  const longitude = Number(params.get("longitude"));
  return Number.isFinite(latitude) && Number.isFinite(longitude)
    ? { latitude, longitude }
    : null;
}

function readFilters(params, hasLocation = params.has("latitude") && params.has("longitude")) {
  const requestedSort = params.get("sort");
  const allowedSorts = ["created_desc", "price_asc", "price_desc"];

  return {
    search: params.get("search") || "",
    category: params.get("category") || "",
    minPrice: params.get("min_price") || "",
    maxPrice: params.get("max_price") || "",
    radius: params.get("radius_km") || "10",
    sort: allowedSorts.includes(requestedSort) || (requestedSort === "distance_asc" && hasLocation)
      ? requestedSort
      : hasLocation ? "distance_asc" : "created_desc"
  };
}

function safeImageUrl(value) {
  if (typeof value !== "string") {
    return "";
  }
  try {
    return new URL(value).protocol === "https:" ? value : "";
  } catch {
    return "";
  }
}

function formatAmount(value) {
  if (value === null || value === undefined || value === "") {
    return null;
  }
  const amount = Number(value);
  return Number.isFinite(amount)
    ? new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 }).format(amount)
    : null;
}

function ToolImage({ images, title, className = "" }) {
  const imageUrls = Array.isArray(images)
    ? images.map(safeImageUrl).filter(Boolean)
    : [];
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [imageUrls[0]]);

  if (!imageUrls[0] || failed) {
    return (
      <div className={`tool-image-fallback ${className}`} role="img" aria-label={`${title}: no image available`}>
        <span aria-hidden="true">n</span>
        <small>NeighborShare</small>
      </div>
    );
  }

  return (
    <img
      alt={title}
      className={className}
      loading="lazy"
      onError={() => setFailed(true)}
      src={imageUrls[0]}
    />
  );
}

function ToolCard({ tool, from, distanceLocation }) {
  const price = formatAmount(tool.daily_rate);
  const distance = formatAmount(tool.distance_km);

  return (
    <article className="tool-card">
      <Link
        aria-label={`View ${tool.title}`}
        className="tool-card-link"
        state={{ from, distanceLocation }}
        to={`/tools/${encodeURIComponent(tool.tool_id)}`}
      >
        <ToolImage className="tool-card-image" images={tool.images} title={tool.title} />
        <div className="tool-card-content">
          <div className="tool-card-meta">
            {tool.category && <span className="tool-category">{tool.category}</span>}
            {tool.condition && <span>{tool.condition}</span>}
          </div>
          <h2>{tool.title}</h2>
          <div className="tool-card-bottom">
            <span className="tool-card-price">
              {price === null ? "Rate unavailable" : <><strong>{price}</strong> / day</>}
            </span>
            {distance !== null && <span className="tool-distance">{distance} km away</span>}
          </div>
        </div>
      </Link>
    </article>
  );
}

function ToolDiscoveryPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const location = useLocation();
  const appliedQuery = searchParams.toString();
  const [distanceLocation, setDistanceLocation] = useState(() =>
    readDistanceLocation(location.state?.distanceLocation, searchParams)
  );
  const [filters, setFilters] = useState(() =>
    readFilters(searchParams, Boolean(distanceLocation))
  );
  const [tools, setTools] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");
  const [filterError, setFilterError] = useState("");
  const [locationError, setLocationError] = useState("");
  const [retryCount, setRetryCount] = useState(0);

  useEffect(() => {
    setFilters(readFilters(new URLSearchParams(appliedQuery), Boolean(distanceLocation)));
  }, [appliedQuery, distanceLocation]);

  useEffect(() => {
    const controller = new AbortController();
    const query = new URLSearchParams(appliedQuery);
    query.delete("latitude");
    query.delete("longitude");
    if (distanceLocation) {
      query.set("latitude", String(distanceLocation.latitude));
      query.set("longitude", String(distanceLocation.longitude));
      query.set("radius_km", query.get("radius_km") || "10");
    }
    query.set("limit", String(PAGE_SIZE));

    setIsLoading(true);
    setError("");

    apiRequest(`/tools?${query}`, { signal: controller.signal })
      .then((response) => {
        if (!Array.isArray(response)) {
          throw new ApiError("The tools response was not in the expected format.");
        }
        setTools(response);
      })
      .catch((requestError) => {
        if (controller.signal.aborted) {
          return;
        }
        setError(requestError.message || "Unable to load tools.");
        setTools([]);
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setIsLoading(false);
        }
      });

    return () => controller.abort();
  }, [appliedQuery, distanceLocation, retryCount]);

  function submitFilters(event) {
    event.preventDefault();
    setFilterError("");
    const minPrice = filters.minPrice.trim();
    const maxPrice = filters.maxPrice.trim();

    if (minPrice && (!Number.isFinite(Number(minPrice)) || Number(minPrice) < 0)) {
      setFilterError("Enter a minimum daily rate of zero or more.");
      return;
    }
    if (maxPrice && (!Number.isFinite(Number(maxPrice)) || Number(maxPrice) < 0)) {
      setFilterError("Enter a maximum daily rate of zero or more.");
      return;
    }
    if (minPrice && maxPrice && Number(minPrice) > Number(maxPrice)) {
      setFilterError("Minimum daily rate must not exceed the maximum.");
      return;
    }

    const params = new URLSearchParams(appliedQuery);
    for (const key of ["search", "category", "min_price", "max_price", "latitude", "longitude"]) {
      params.delete(key);
    }
    if (filters.search.trim()) params.set("search", filters.search.trim());
    if (filters.category.trim()) params.set("category", filters.category.trim());
    if (minPrice) params.set("min_price", minPrice);
    if (maxPrice) params.set("max_price", maxPrice);
    if (distanceLocation) {
      params.set("radius_km", filters.radius);
    } else {
      params.delete("radius_km");
    }
    if (filters.sort === "distance_asc" && distanceLocation) {
      params.set("sort", filters.sort);
    } else if (filters.sort !== "created_desc") {
      params.set("sort", filters.sort);
    } else {
      params.delete("sort");
    }
    setSearchParams(params, { state: { distanceLocation } });
  }

  function clearFilters() {
    setFilters(readFilters(new URLSearchParams()));
    setDistanceLocation(null);
    setFilterError("");
    setLocationError("");
    setSearchParams({}, { state: { distanceLocation: null } });
  }

  function clearLocation() {
    const params = new URLSearchParams(appliedQuery);
    params.delete("latitude");
    params.delete("longitude");
    params.delete("radius_km");
    if (params.get("sort") === "distance_asc") {
      params.delete("sort");
    }
    setDistanceLocation(null);
    setLocationError("");
    setSearchParams(params, { state: { distanceLocation: null } });
  }

  function useDeviceLocation() {
    setLocationError("");
    if (!navigator.geolocation) {
      setLocationError("Location access is not available in this browser.");
      return;
    }

    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        const params = new URLSearchParams(appliedQuery);
        params.delete("latitude");
        params.delete("longitude");
        params.set("radius_km", filters.radius || "10");
        params.set("sort", "distance_asc");
        const coordinates = {
          latitude: coords.latitude,
          longitude: coords.longitude
        };
        setDistanceLocation(coordinates);
        setSearchParams(params, { state: { distanceLocation: coordinates } });
      },
      (geoError) => {
        const messages = {
          1: "Location permission was denied. You can still browse and use other filters.",
          2: "Your location could not be determined. Try again or browse without distance.",
          3: "Location request timed out. Try again or browse without distance."
        };
        setLocationError(messages[geoError.code] || "Unable to access your location.");
      },
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 }
    );
  }

  const hasLocation = Boolean(distanceLocation);
  const currentSort = filters.sort;
  const appliedSort = searchParams.get("sort") || (hasLocation ? "distance_asc" : "created_desc");
  const from = `/tools${appliedQuery ? `?${appliedQuery}` : ""}`;

  return (
    <section className="discovery-page" aria-labelledby="discovery-title">
      <header className="discovery-heading">
        <div>
          <span className="eyebrow">Shared around you</span>
          <h1 id="discovery-title">Find your next useful thing.</h1>
          <p>Explore tools listed by your neighbors. Search matches tool titles.</p>
        </div>
        <span className="discovery-count" aria-live="polite">
          {isLoading ? "Finding tools…" : `${tools.length}${tools.length === PAGE_SIZE ? "+" : ""} ${tools.length === 1 ? "tool" : "tools"}`}
        </span>
      </header>

      <form className="tool-filters" onSubmit={submitFilters}>
        <div className="tool-filter-grid">
          <label className="tool-filter-field tool-filter-search" htmlFor="tool-search">
            Search by title
            <input
              id="tool-search"
              maxLength={200}
              onChange={(event) => setFilters((current) => ({ ...current, search: event.target.value }))}
              placeholder="Try a drill or ladder"
              type="search"
              value={filters.search}
            />
          </label>
          <label className="tool-filter-field" htmlFor="tool-category">
            Exact category
            <input
              id="tool-category"
              maxLength={100}
              onChange={(event) => setFilters((current) => ({ ...current, category: event.target.value }))}
              placeholder="Enter a category"
              value={filters.category}
            />
          </label>
          <label className="tool-filter-field" htmlFor="tool-min-price">
            Minimum daily rate
            <input
              id="tool-min-price"
              min="0"
              onChange={(event) => setFilters((current) => ({ ...current, minPrice: event.target.value }))}
              placeholder="No minimum"
              step="0.01"
              type="number"
              value={filters.minPrice}
            />
          </label>
          <label className="tool-filter-field" htmlFor="tool-max-price">
            Maximum daily rate
            <input
              id="tool-max-price"
              min="0"
              onChange={(event) => setFilters((current) => ({ ...current, maxPrice: event.target.value }))}
              placeholder="No maximum"
              step="0.01"
              type="number"
              value={filters.maxPrice}
            />
          </label>
          <label className="tool-filter-field" htmlFor="tool-sort">
            Sort by
            <select
              id="tool-sort"
              onChange={(event) => setFilters((current) => ({ ...current, sort: event.target.value }))}
              value={currentSort}
            >
              <option value="created_desc">Newest</option>
              <option value="price_asc">Price: low to high</option>
              <option value="price_desc">Price: high to low</option>
              {hasLocation && <option value="distance_asc">Nearest</option>}
            </select>
          </label>
          <label className="tool-filter-field" htmlFor="tool-radius">
            Distance radius
            <select
              id="tool-radius"
              onChange={(event) => setFilters((current) => ({ ...current, radius: event.target.value }))}
              value={filters.radius}
            >
              {[5, 10, 25, 50, 100].map((radius) => (
                <option key={radius} value={radius}>{radius} km</option>
              ))}
            </select>
          </label>
        </div>

        {filterError && <p className="tool-filter-error" role="alert">{filterError}</p>}
        <div className="tool-filter-actions">
          <button className="button" type="submit">Apply filters</button>
          <button className="button button-outline" onClick={clearFilters} type="button">Clear all</button>
          <button className="button button-outline" onClick={useDeviceLocation} type="button">
            Use my location
          </button>
          {hasLocation && (
            <button className="text-button" onClick={clearLocation} type="button">Clear location</button>
          )}
        </div>
        {hasLocation && (
          <p className="location-note" role="status">
            Showing tools within {searchParams.get("radius_km") || "10"} km
            {appliedSort === "distance_asc" ? " and sorting by distance." : "."}
            For this control, your coordinates are sent to the API but kept out of the page URL.
          </p>
        )}
        {locationError && <p className="tool-filter-error" role="alert">{locationError}</p>}
      </form>

      {error ? (
        <div className="tool-state tool-state-error" role="alert">
          <span className="eyebrow">Could not load listings</span>
          <h2>Let’s try that again.</h2>
          <p>{error}</p>
          <button className="button" onClick={() => setRetryCount((count) => count + 1)} type="button">
            Retry
          </button>
        </div>
      ) : isLoading ? (
        <div aria-label="Loading tools" aria-live="polite" className="tool-grid tool-grid-skeleton">
          {Array.from({ length: 6 }, (_, index) => (
            <div className="tool-skeleton" key={index}>
              <span className="skeleton-image" />
              <span className="skeleton-line skeleton-line-short" />
              <span className="skeleton-line" />
              <span className="skeleton-line skeleton-line-medium" />
            </div>
          ))}
        </div>
      ) : tools.length === 0 ? (
        <div className="tool-state" role="status">
          <span className="eyebrow">No listings found</span>
          <h2>Nothing matches those filters yet.</h2>
          <p>Try a different title or category, broaden the price range, or clear your filters.</p>
          <button className="button button-outline" onClick={clearFilters} type="button">Clear filters</button>
        </div>
      ) : (
        <div className="tool-grid">
          {tools.map((tool) => (
            <ToolCard
              distanceLocation={distanceLocation}
              from={from}
              key={tool.tool_id}
              tool={tool}
            />
          ))}
        </div>
      )}

      <p className="discovery-api-note">
        Location filtering uses your device coordinates; text-based city or address search is not available.
      </p>
      {tools.length === PAGE_SIZE && !isLoading && !error && (
        <p className="discovery-api-note">
          Showing the first {PAGE_SIZE} listings. Refine your search to narrow the results.
        </p>
      )}
      {!isLoading && !error && tools.length > 0 && (
        <Link className="discovery-back-link" to="/">Back to NeighborShare home</Link>
      )}
    </section>
  );
}

export default ToolDiscoveryPage;
