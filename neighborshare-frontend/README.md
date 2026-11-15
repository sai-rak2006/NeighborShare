# NeighborShare frontend

React frontend for NeighborShare. The landing page and authentication flow are
implemented, along with public tool discovery, supported filters, and tool
details. Tool management, booking creation, profile, notification, and review
pages remain future phases.

## Requirements

- Node.js 20.19 or newer
- npm

## Local setup

```powershell
cd neighborshare-frontend
npm install
Copy-Item .env.example .env
npm run dev
```

Set `VITE_API_BASE_URL` in `.env` to the backend origin. The documented local
default is `http://localhost:5000`. Configure the backend's `FRONTEND_ORIGINS`
to include the exact Vite development origin (for example,
`http://127.0.0.1:5173` or `http://localhost:5173`) before browser API calls
are made.

Run `npm run build` to create the production bundle, or `npm run preview` to
serve that bundle locally.

## Structure

- `src/App.jsx` defines the application routes.
- `src/components/AppShell.jsx` contains the shared navigation and page frame.
- `src/pages/ToolDiscoveryPage.jsx` uses public `GET /tools` for title search,
  exact category, price bounds, supported sorting, and opt-in coordinate-based
  distance filtering.
- `src/pages/ToolDetailsPage.jsx` uses public `GET /tools/:id` and
  `GET /tools/:id/availability`; booking creation remains out of scope.
- `src/pages/PlaceholderPage.jsx` identifies routes scheduled for later phases.
- `src/services/api.js` is the shared Fetch client. Protected callers can pass
  a bearer token in request options; authentication state and API calls are
  provided by `src/auth/AuthContext.jsx`.
- `src/styles.css` contains global and responsive foundation styles.

The backend does not support free-text location search, tool-listing location
fields, public owner names, or availability filters on the listing endpoint.
Distance search uses browser-provided coordinates only after the user chooses
“Use my location.” The API response does not specify a currency, so rates are
shown without a currency symbol.

The authentication session token is held in tab-scoped `sessionStorage` so a
refresh can restore the session without keeping the token after the tab closes.
Browser JavaScript can still access that token, so an XSS vulnerability could
expose it; use HTTPS, keep dependencies and rendered content safe, and never
log or display the token. The backend has no refresh-token endpoint; expired
sessions are cleared and require a new sign-in.

The backend documentation does not define a Google authentication flow, so no
Google sign-in control is provided. Do not treat remaining placeholder pages as
implemented API features. The payment API is unavailable and must remain
fail-closed in future phases.
