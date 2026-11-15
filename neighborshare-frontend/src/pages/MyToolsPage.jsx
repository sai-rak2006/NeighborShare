import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../auth/AuthContext.jsx";
import AsyncState from "../components/AsyncState.jsx";
import { ApiError, apiRequest } from "../services/api.js";

const EMPTY_FORM = {
  title: "",
  category: "",
  daily_rate: "",
  security_deposit: "0",
  condition: "Good",
  brand: "",
  model: "",
  description: "",
  images: "",
  latitude: "",
  longitude: ""
};

function formFromTool(tool) {
  return {
    title: tool.title || "",
    category: tool.category || "",
    daily_rate: tool.daily_rate ?? "",
    security_deposit: tool.security_deposit ?? "0",
    condition: tool.condition || "Good",
    brand: tool.brand || "",
    model: tool.model || "",
    description: tool.description || "",
    images: Array.isArray(tool.images) ? tool.images.join("\n") : "",
    latitude: tool.latitude ?? "",
    longitude: tool.longitude ?? ""
  };
}

function toNonNegativeNumber(value) {
  return value !== "" && Number.isFinite(Number(value)) && Number(value) >= 0;
}

function ToolEditor({ initialForm, isEditing, busy, onCancel, onSave }) {
  const [form, setForm] = useState(initialForm);
  const [error, setError] = useState("");

  function update(event) {
    setForm((current) => ({ ...current, [event.target.name]: event.target.value }));
    setError("");
  }

  async function submit(event) {
    event.preventDefault();
    if (!form.title.trim() || form.title.trim().length > 150) {
      setError("Enter a title of 150 characters or fewer.");
      return;
    }
    if (!form.category.trim() || form.category.trim().length > 50) {
      setError("Enter a category of 50 characters or fewer.");
      return;
    }
    if (!toNonNegativeNumber(form.daily_rate) || !toNonNegativeNumber(form.security_deposit)) {
      setError("Daily rate and security deposit must be valid non-negative amounts.");
      return;
    }
    if (!form.condition.trim() || form.condition.trim().length > 30) {
      setError("Enter a condition of 30 characters or fewer.");
      return;
    }
    if (form.brand.length > 100 || form.model.length > 100 || form.description.length > 5000) {
      setError("Brand and model must be 100 characters or fewer; description must be 5,000 or fewer.");
      return;
    }
    const images = form.images.split(/[\n,]+/).map((value) => value.trim()).filter(Boolean);
    if (images.length > 10 || images.some((value) => {
      try { return new URL(value).protocol !== "https:"; } catch { return true; }
    })) {
      setError("Add at most 10 valid HTTPS image URLs.");
      return;
    }
    const latitude = form.latitude.trim();
    const longitude = form.longitude.trim();
    if (Boolean(latitude) !== Boolean(longitude)) {
      setError("Enter both latitude and longitude, or leave both blank.");
      return;
    }
    if (latitude && (
      !Number.isFinite(Number(latitude)) || Number(latitude) < -90 || Number(latitude) > 90 ||
      !Number.isFinite(Number(longitude)) || Number(longitude) < -180 || Number(longitude) > 180
    )) {
      setError("Enter valid latitude (-90 to 90) and longitude (-180 to 180).");
      return;
    }
    const body = {
      title: form.title.trim(),
      category: form.category.trim(),
      daily_rate: Number(form.daily_rate),
      security_deposit: Number(form.security_deposit),
      condition: form.condition.trim(),
      brand: form.brand.trim() || null,
      model: form.model.trim() || null,
      description: form.description.trim() || null,
      images,
      ...(latitude
        ? { latitude: Number(latitude), longitude: Number(longitude) }
        : isEditing ? { latitude: null, longitude: null } : {})
    };
    await onSave(body, (message) => setError(message));
  }

  return (
    <form className="account-card account-form" onSubmit={submit} noValidate>
      <h2>{isEditing ? "Edit your listing" : "List a tool"}</h2>
      {error && <p className="form-alert" role="alert">{error}</p>}
      <div className="account-form-grid">
        <label htmlFor="tool-title">Title
          <input id="tool-title" maxLength={150} name="title" onChange={update} required value={form.title} />
        </label>
        <label htmlFor="tool-category">Category
          <input id="tool-category" maxLength={50} name="category" onChange={update} required value={form.category} />
        </label>
        <label htmlFor="tool-rate">Daily rate
          <input id="tool-rate" min="0" name="daily_rate" onChange={update} required step="0.01" type="number" value={form.daily_rate} />
        </label>
        <label htmlFor="tool-deposit">Security deposit
          <input id="tool-deposit" min="0" name="security_deposit" onChange={update} step="0.01" type="number" value={form.security_deposit} />
        </label>
        <label htmlFor="tool-condition">Condition
          <input id="tool-condition" maxLength={30} name="condition" onChange={update} required value={form.condition} />
        </label>
        <label htmlFor="tool-brand">Brand
          <input id="tool-brand" maxLength={100} name="brand" onChange={update} value={form.brand} />
        </label>
        <label htmlFor="tool-model">Model
          <input id="tool-model" maxLength={100} name="model" onChange={update} value={form.model} />
        </label>
        <label htmlFor="tool-images">Image URLs (HTTPS, one per line)
          <textarea id="tool-images" name="images" onChange={update} rows={3} value={form.images} />
        </label>
        <label htmlFor="tool-latitude">Latitude (optional)
          <input id="tool-latitude" name="latitude" onChange={update} value={form.latitude} />
        </label>
        <label htmlFor="tool-longitude">Longitude (optional)
          <input id="tool-longitude" name="longitude" onChange={update} value={form.longitude} />
        </label>
        <label className="account-form-full" htmlFor="tool-description">Description
          <textarea id="tool-description" maxLength={5000} name="description" onChange={update} rows={5} value={form.description} />
        </label>
      </div>
      <div className="tool-filter-actions">
        <button className="button" disabled={busy} type="submit">{busy ? "Saving…" : isEditing ? "Save changes" : "Create listing"}</button>
        {isEditing && <button className="button button-outline" onClick={onCancel} type="button">Cancel</button>}
      </div>
    </form>
  );
}

function MyToolsPage() {
  const { user, authenticatedRequest } = useAuth();
  const [tools, setTools] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState(null);
  const [showCreate, setShowCreate] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [reloadCount, setReloadCount] = useState(0);

  const loadTools = useCallback(async () => {
    setIsLoading(true);
    setError("");
    try {
      const response = await apiRequest("/tools?limit=100");
      if (!Array.isArray(response)) throw new ApiError("The tools response was not in the expected format.");
      setTools(response.filter((tool) => tool.owner_id === user?.user_id && tool.is_active));
    } catch (requestError) {
      setError(requestError.message || "Unable to load your active listings.");
    } finally {
      setIsLoading(false);
    }
  }, [user?.user_id]);

  useEffect(() => { loadTools(); }, [loadTools, reloadCount]);

  async function saveTool(body, setFormError) {
    setBusy(true);
    setMessage("");
    try {
      if (editing) {
        await authenticatedRequest(`/tools/${encodeURIComponent(editing.tool_id)}`, {
          method: "PUT",
          body: JSON.stringify(body)
        });
        setMessage("Listing updated.");
      } else {
        await authenticatedRequest("/tools", {
          method: "POST",
          body: JSON.stringify(body)
        });
        setMessage("Your listing has been created.");
      }
      setEditing(null);
      setShowCreate(false);
      setReloadCount((count) => count + 1);
    } catch (requestError) {
      setFormError(requestError.message || "Unable to save this listing.");
    } finally {
      setBusy(false);
    }
  }

  async function deleteTool(tool) {
    if (!window.confirm(`Deactivate “${tool.title}”? It will no longer appear in public listings.`)) {
      return;
    }
    setBusy(true);
    setMessage("");
    try {
      await authenticatedRequest(`/tools/${encodeURIComponent(tool.tool_id)}`, { method: "DELETE" });
      setTools((current) => current.filter((entry) => entry.tool_id !== tool.tool_id));
      setMessage("Listing deactivated.");
    } catch (requestError) {
      setError(requestError.message || "Unable to deactivate this listing.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="account-page" aria-labelledby="my-tools-title">
      <div className="account-heading dashboard-heading">
        <div>
          <span className="eyebrow">Manage what you share</span>
          <h1 id="my-tools-title">My tools</h1>
          <p>Create, update, or deactivate your active public listings.</p>
        </div>
        {!showCreate && !editing && <button className="button" onClick={() => setShowCreate(true)} type="button">Add a tool</button>}
      </div>
      {message && <p className="review-success" role="status">{message}</p>}
      <p className="account-inline-note">
        The backend has no owner-scoped listing endpoint. This page searches the newest 100 active listings and filters to your account, so older listings may not be shown.
      </p>
      {showCreate && (
        <ToolEditor
          busy={busy}
          initialForm={EMPTY_FORM}
          isEditing={false}
          onSave={saveTool}
        />
      )}
      {editing && (
        <ToolEditor
          busy={busy}
          initialForm={formFromTool(editing)}
          isEditing
          onCancel={() => setEditing(null)}
          onSave={saveTool}
        />
      )}
      {isLoading ? (
        <div className="auth-state" role="status">Loading your listings…</div>
      ) : error ? (
        <AsyncState
          action={<button className="button" onClick={() => setReloadCount((count) => count + 1)} type="button">Retry</button>}
          error
          message={error}
          title="Listings could not be loaded"
        />
      ) : tools.length === 0 ? (
        <div className="account-empty">
          <h2>No active listings found.</h2>
          <p>Share a tool with neighbors by creating your first listing.</p>
          {!showCreate && <button className="button" onClick={() => setShowCreate(true)} type="button">List a tool</button>}
        </div>
      ) : (
        <div className="account-card-list tool-owner-list">
          {tools.map((tool) => (
            <article className="account-card owner-tool-card" key={tool.tool_id}>
              <div>
                <span className="eyebrow">{tool.category}</span>
                <h2>{tool.title}</h2>
                <p>{tool.condition} · {tool.daily_rate} / day</p>
              </div>
              <div className="tool-filter-actions">
                <Link className="button button-outline button-small" to={`/tools/${encodeURIComponent(tool.tool_id)}`}>View</Link>
                <button className="button button-outline button-small" disabled={busy} onClick={() => { setShowCreate(false); setEditing(tool); }} type="button">Edit</button>
                <button className="button button-outline button-small" disabled={busy} onClick={() => deleteTool(tool)} type="button">Deactivate</button>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}

export default MyToolsPage;
