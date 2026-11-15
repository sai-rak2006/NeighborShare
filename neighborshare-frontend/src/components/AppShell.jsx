import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../auth/AuthContext.jsx";

const navigation = [
  { to: "/", label: "Home" },
  { to: "/tools", label: "Browse tools" },
  { to: "/#how-it-works", label: "How it works" }
];

function AppShell({ children }) {
  const { isAuthenticated, user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  function handleLogout() {
    logout();
    navigate("/", { replace: true });
  }

  return (
    <div className="app-frame">
      <a className="skip-link" href="#main-content">
        Skip to content
      </a>
      <header className="site-header">
        <div className="header-inner">
          <Link className="brand" to="/" aria-label="NeighborShare home">
            <span className="brand-mark" aria-hidden="true">
              n
            </span>
            <span>neighbor<span className="brand-accent">share</span></span>
          </Link>
          <nav className="primary-nav" aria-label="Main navigation">
            {navigation.map(({ to, label }) => (
              to === "/#how-it-works" ? (
                <Link className="nav-link" key={to} to={to}>{label}</Link>
              ) : (
                <NavLink
                  end={to === "/"}
                  key={to}
                  to={to}
                  className={({ isActive }) =>
                    isActive ? "nav-link nav-link-active" : "nav-link"
                  }
                >
                  {label}
                </NavLink>
              )
            ))}
          </nav>
          <div className="account-nav">
            {isAuthenticated ? (
              <>
                <Link className="account-greeting" to="/dashboard">
                  Hi, {user?.full_name?.split(/\s+/)[0] || "neighbor"}
                </Link>
                <Link className="sign-in-link account-dashboard-link" to="/dashboard">Dashboard</Link>
                <button className="sign-in-link logout-button" onClick={handleLogout} type="button">
                  Sign out
                </button>
              </>
            ) : (
              <>
                <NavLink className="sign-in-link" to="/login">
                  Sign in
                </NavLink>
                <NavLink className="button button-small" to="/register">
                  Sign up
                </NavLink>
              </>
            )}
          </div>
        </div>
      </header>

      <main id="main-content" className="main-content" tabIndex="-1">
        {location.state?.authMessage && (
          <div className="site-message" role="status">{location.state.authMessage}</div>
        )}
        {children}
      </main>

      <footer className="site-footer">
        <Link className="footer-brand" to="/">NeighborShare</Link>
        <span>Made for good neighbors.</span>
        <Link className="footer-link" to="/#how-it-works">How it works</Link>
      </footer>
    </div>
  );
}

export default AppShell;
