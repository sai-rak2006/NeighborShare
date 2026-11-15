import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../auth/AuthContext.jsx";

function ProfilePage() {
  const { user, updateProfile } = useAuth();
  const [form, setForm] = useState({
    full_name: "",
    phone_number: "",
    city: "",
    postal_code: "",
    profile_picture_url: ""
  });
  const [fieldErrors, setFieldErrors] = useState({});
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    setForm({
      full_name: user?.full_name || "",
      phone_number: user?.phone_number || "",
      city: user?.city || "",
      postal_code: user?.postal_code || "",
      profile_picture_url: user?.profile_picture_url || ""
    });
  }, [user]);

  function updateField(event) {
    const { name, value } = event.target;
    setForm((current) => ({ ...current, [name]: value }));
    setFieldErrors((current) => ({ ...current, [name]: "" }));
    setError("");
    setSuccess("");
  }

  async function submitProfile(event) {
    event.preventDefault();
    const errors = {};
    if (!form.full_name.trim() || form.full_name.trim().length > 100) {
      errors.full_name = "Enter a name of 100 characters or fewer.";
    }
    if (!form.phone_number.trim() || form.phone_number.trim().length > 15) {
      errors.phone_number = "Enter a phone number of 15 characters or fewer.";
    }
    if (form.city.length > 100) errors.city = "City must be 100 characters or fewer.";
    if (form.postal_code.length > 10) errors.postal_code = "Postal code must be 10 characters or fewer.";
    if (form.profile_picture_url && (
      form.profile_picture_url.length > 2048 ||
      !/^https:\/\/\S+$/i.test(form.profile_picture_url)
    )) {
      errors.profile_picture_url = "Use a valid HTTPS image URL (2,048 characters or fewer).";
    }
    setFieldErrors(errors);
    setError("");
    setSuccess("");
    if (Object.keys(errors).length) return;

    const fields = {
      full_name: form.full_name.trim(),
      phone_number: form.phone_number.trim(),
      city: form.city.trim() || null,
      postal_code: form.postal_code.trim() || null,
      profile_picture_url: form.profile_picture_url.trim() || null
    };
    const changed = Object.fromEntries(Object.entries(fields).filter(([key, value]) => {
      const previous = user?.[key] ?? null;
      return value !== previous;
    }));
    if (!Object.keys(changed).length) {
      setSuccess("Your profile is already up to date.");
      return;
    }
    setIsSaving(true);
    try {
      await updateProfile(changed);
      setSuccess("Your profile has been updated.");
    } catch (requestError) {
      setError(requestError.message || "Unable to save your profile.");
    } finally {
      setIsSaving(false);
    }
  }

  function fieldError(name) {
    return fieldErrors[name] ? <span className="field-error" role="alert">{fieldErrors[name]}</span> : null;
  }

  return (
    <section className="account-page" aria-labelledby="profile-title">
      <div className="account-heading">
        <span className="eyebrow">Your neighbor profile</span>
        <h1 id="profile-title">Profile</h1>
        <p>Keep your contact and neighborhood details current.</p>
      </div>
      <div className="profile-summary account-card">
        <div className="profile-avatar" aria-hidden="true">
          {user?.profile_picture_url
            ? <img alt="" src={user.profile_picture_url} />
            : user?.full_name?.trim().charAt(0)?.toUpperCase() || "N"}
        </div>
        <div>
          <h2>{user?.full_name}</h2>
          <p>{user?.email}</p>
          <p>Trust rating: {user?.trust_rating ?? "0"} · identity verification: {user?.identity_verified ? "Verified" : "Not verified"}</p>
        </div>
        {user?.user_id && <Link className="text-link" to={`/users/${encodeURIComponent(user.user_id)}/reviews`}>Read reviews</Link>}
      </div>
      <form className="account-card account-form" onSubmit={submitProfile} noValidate>
        {error && <p className="form-alert" role="alert">{error}</p>}
        {success && <p className="review-success" role="status">{success}</p>}
        <div className="account-form-grid">
          <label htmlFor="profile-name">Full name
            <input id="profile-name" maxLength={100} name="full_name" onChange={updateField} required value={form.full_name} />
            {fieldError("full_name")}
          </label>
          <label htmlFor="profile-phone">Phone number
            <input autoComplete="tel" id="profile-phone" maxLength={15} name="phone_number" onChange={updateField} required value={form.phone_number} />
            {fieldError("phone_number")}
          </label>
          <label htmlFor="profile-city">City
            <input id="profile-city" maxLength={100} name="city" onChange={updateField} value={form.city} />
            {fieldError("city")}
          </label>
          <label htmlFor="profile-postal">Postal code
            <input id="profile-postal" maxLength={10} name="postal_code" onChange={updateField} value={form.postal_code} />
            {fieldError("postal_code")}
          </label>
          <label className="account-form-full" htmlFor="profile-picture">Profile picture URL (HTTPS)
            <input id="profile-picture" maxLength={2048} name="profile_picture_url" onChange={updateField} type="url" value={form.profile_picture_url} />
            {fieldError("profile_picture_url")}
          </label>
        </div>
        <button className="button" disabled={isSaving} type="submit">{isSaving ? "Saving…" : "Save profile"}</button>
      </form>
    </section>
  );
}

export default ProfilePage;
