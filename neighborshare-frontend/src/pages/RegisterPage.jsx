import { useState } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../auth/AuthContext.jsx";
import { getSafeInternalPath } from "../services/navigation.js";

function validateForm({ fullName, phoneNumber, email, password, passwordConfirmation }) {
  const errors = {};
  const normalizedEmail = email.trim().toLowerCase();

  if (!fullName.trim()) {
    errors.fullName = "Enter your full name.";
  } else if (fullName.trim().length > 100) {
    errors.fullName = "Your name must be 100 characters or fewer.";
  }
  if (!phoneNumber.trim()) {
    errors.phoneNumber = "Enter your phone number.";
  } else if (phoneNumber.trim().length > 15) {
    errors.phoneNumber = "Your phone number must be 15 characters or fewer.";
  }
  if (
    !normalizedEmail ||
    normalizedEmail.length > 255 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)
  ) {
    errors.email = "Enter a valid email address (255 characters or fewer).";
  }
  if (password.length < 8) {
    errors.password = "Use at least 8 characters.";
  } else if (new TextEncoder().encode(password).length > 72) {
    errors.password = "Your password must be no more than 72 UTF-8 bytes.";
  }
  if (!passwordConfirmation) {
    errors.passwordConfirmation = "Confirm your password.";
  } else if (password !== passwordConfirmation) {
    errors.passwordConfirmation = "The passwords do not match.";
  }

  return errors;
}

function RegisterPage() {
  const { isAuthenticated, register } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [form, setForm] = useState({
    fullName: "",
    phoneNumber: "",
    email: "",
    password: "",
    passwordConfirmation: ""
  });
  const [fieldErrors, setFieldErrors] = useState({});
  const [showPasswords, setShowPasswords] = useState(false);
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  function updateField(event) {
    const { name, value } = event.target;
    setForm((current) => ({ ...current, [name]: value }));
    setFieldErrors((current) => ({ ...current, [name]: undefined }));
    setError("");
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");

    const errors = validateForm(form);
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) {
      return;
    }

    setIsSubmitting(true);
    try {
      await register({
        full_name: form.fullName.trim(),
        phone_number: form.phoneNumber.trim(),
        email: form.email.trim().toLowerCase(),
        password: form.password
      });
      setForm((current) => ({
        ...current,
        password: "",
        passwordConfirmation: ""
      }));
      const destination = getSafeInternalPath(location.state?.from);
      navigate(destination, {
        replace: true,
        state: { authMessage: "Your account is ready. Welcome to NeighborShare!" }
      });
    } catch (requestError) {
      setError(requestError.message || "Unable to create your account. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  }

  function fieldProps(name) {
    return {
      "aria-describedby": fieldErrors[name] ? `${name}-error` : undefined,
      "aria-invalid": Boolean(fieldErrors[name])
    };
  }

  if (isAuthenticated) {
    return <Navigate to={getSafeInternalPath(location.state?.from)} replace />;
  }

  return (
    <section className="auth-layout auth-layout-register" aria-labelledby="register-title">
      <div className="auth-aside">
        <span className="eyebrow">Make room for community</span>
        <h1>Useful things. Closer people.</h1>
        <p>Create an account and be part of a more thoughtful way to share.</p>
        <div className="auth-aside-mark" aria-hidden="true">n</div>
      </div>
      <div className="auth-card">
        <span className="eyebrow">Join the neighborhood</span>
        <h2 id="register-title">Create your account</h2>
        <p className="auth-intro">A few details are all you need to get started.</p>

        {error && <div className="form-alert" role="alert">{error}</div>}
        <form className="auth-form" onSubmit={handleSubmit} noValidate>
          <label htmlFor="register-name">Full name</label>
          <input
            autoComplete="name"
            id="register-name"
            maxLength={100}
            name="fullName"
            onChange={updateField}
            required
            {...fieldProps("fullName")}
            value={form.fullName}
          />
          {fieldErrors.fullName && <span className="field-error" id="fullName-error">{fieldErrors.fullName}</span>}

          <label htmlFor="register-phone">Phone number</label>
          <input
            autoComplete="tel"
            id="register-phone"
            maxLength={15}
            name="phoneNumber"
            onChange={updateField}
            required
            {...fieldProps("phoneNumber")}
            value={form.phoneNumber}
          />
          {fieldErrors.phoneNumber && <span className="field-error" id="phoneNumber-error">{fieldErrors.phoneNumber}</span>}

          <label htmlFor="register-email">Email address</label>
          <input
            autoComplete="email"
            id="register-email"
            inputMode="email"
            maxLength={255}
            name="email"
            onChange={updateField}
            required
            type="email"
            {...fieldProps("email")}
            value={form.email}
          />
          {fieldErrors.email && <span className="field-error" id="email-error">{fieldErrors.email}</span>}

          <label htmlFor="register-password">Password</label>
          <input
            autoComplete="new-password"
            id="register-password"
            name="password"
            onChange={updateField}
            required
            type={showPasswords ? "text" : "password"}
            {...fieldProps("password")}
            value={form.password}
          />
          <span className="field-hint">At least 8 characters, up to 72 UTF-8 bytes.</span>
          {fieldErrors.password && <span className="field-error" id="password-error">{fieldErrors.password}</span>}

          <label htmlFor="register-confirm-password">Confirm password</label>
          <input
            autoComplete="new-password"
            id="register-confirm-password"
            name="passwordConfirmation"
            onChange={updateField}
            required
            type={showPasswords ? "text" : "password"}
            {...fieldProps("passwordConfirmation")}
            value={form.passwordConfirmation}
          />
          {fieldErrors.passwordConfirmation && (
            <span className="field-error" id="passwordConfirmation-error">
              {fieldErrors.passwordConfirmation}
            </span>
          )}

          <button
            aria-pressed={showPasswords}
            className="password-toggle register-password-toggle"
            onClick={() => setShowPasswords((visible) => !visible)}
            type="button"
          >
            {showPasswords ? "Hide passwords" : "Show passwords"}
          </button>

          <button className="button auth-submit" disabled={isSubmitting} type="submit">
            {isSubmitting ? (
              <>
                <span className="loading-spinner loading-spinner-light" aria-hidden="true" />
                Creating account…
              </>
            ) : "Create account"}
          </button>
        </form>

        <p className="auth-switch">
          Already have an account? <Link state={location.state} to="/login">Sign in</Link>
        </p>
      </div>
    </section>
  );
}

export default RegisterPage;
