import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState
} from "react";
import { ApiError, apiRequest } from "../services/api.js";

const AuthContext = createContext(null);
const SESSION_TOKEN_KEY = "neighborshare.session-token";

function isUser(value) {
  return (
    value &&
    typeof value === "object" &&
    typeof value.user_id === "string" &&
    typeof value.full_name === "string" &&
    typeof value.email === "string"
  );
}

function readSessionToken() {
  try {
    return window.sessionStorage.getItem(SESSION_TOKEN_KEY);
  } catch {
    return null;
  }
}

function saveSessionToken(token) {
  try {
    window.sessionStorage.setItem(SESSION_TOKEN_KEY, token);
  } catch {
    throw new Error(
      "Your browser could not save this session. Enable session storage and try again."
    );
  }
}

function clearSessionToken() {
  try {
    window.sessionStorage.removeItem(SESSION_TOKEN_KEY);
  } catch {
    // The in-memory session is still cleared when browser storage is unavailable.
  }
}

function AuthProvider({ children }) {
  const [status, setStatus] = useState("loading");
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(null);
  const [authError, setAuthError] = useState("");
  const initialRestoreStarted = useRef(false);

  const clearAuthentication = useCallback(() => {
    clearSessionToken();
    setToken(null);
    setUser(null);
    setAuthError("");
    setStatus("unauthenticated");
  }, []);

  const restoreSession = useCallback(async () => {
    const savedToken = readSessionToken();
    if (!savedToken) {
      setToken(null);
      setUser(null);
      setAuthError("");
      setStatus("unauthenticated");
      return false;
    }

    setStatus("loading");
    setAuthError("");
    try {
      const currentUser = await apiRequest("/profile", { token: savedToken });
      if (!isUser(currentUser)) {
        throw new ApiError("The profile response was not in the expected format.");
      }
      setToken(savedToken);
      setUser(currentUser);
      setStatus("authenticated");
      return true;
    } catch (error) {
      if (error instanceof ApiError && [401, 403].includes(error.status)) {
        clearSessionToken();
        setToken(null);
        setUser(null);
        setStatus("unauthenticated");
        return false;
      }
      setAuthError(error.message || "Unable to restore your session.");
      setStatus("error");
      return false;
    }
  }, []);

  useEffect(() => {
    if (initialRestoreStarted.current) {
      return;
    }
    initialRestoreStarted.current = true;
    restoreSession();
  }, [restoreSession]);

  const establishSession = useCallback(async (authResponse) => {
    if (
      !authResponse ||
      typeof authResponse.token !== "string" ||
      !authResponse.token ||
      !isUser(authResponse.user)
    ) {
      throw new ApiError("The authentication response was not in the expected format.");
    }

    saveSessionToken(authResponse.token);
    setStatus("loading");
    try {
      const currentUser = await apiRequest("/profile", {
        token: authResponse.token
      });
      if (!isUser(currentUser)) {
        throw new ApiError("The profile response was not in the expected format.");
      }
      setToken(authResponse.token);
      setUser(currentUser);
      setAuthError("");
      setStatus("authenticated");
      return currentUser;
    } catch (error) {
      clearSessionToken();
      setToken(null);
      setUser(null);
      setStatus("unauthenticated");
      throw error;
    }
  }, []);

  const login = useCallback(async ({ email, password }) => {
    const response = await apiRequest("/login", {
      method: "POST",
      body: JSON.stringify({ email, password })
    });
    return establishSession(response);
  }, [establishSession]);

  const register = useCallback(async ({
    full_name,
    phone_number,
    email,
    password
  }) => {
    const response = await apiRequest("/register", {
      method: "POST",
      body: JSON.stringify({ full_name, phone_number, email, password })
    });
    return establishSession(response);
  }, [establishSession]);

  const logout = useCallback(() => {
    clearAuthentication();
  }, [clearAuthentication]);

  const authenticatedRequest = useCallback((path, options = {}) => {
    if (!token) {
      return Promise.reject(
        new ApiError("Sign in is required to make this request.", { status: 401 })
      );
    }
    return apiRequest(path, { ...options, token }).catch(async (error) => {
      if (error instanceof ApiError && [401, 403].includes(error.status)) {
        await restoreSession();
      }
      throw error;
    });
  }, [token, restoreSession]);

  const refreshProfile = useCallback(async () => {
    if (!token) {
      throw new ApiError("Sign in is required to load your profile.", { status: 401 });
    }
    const currentUser = await apiRequest("/profile", { token });
    if (!isUser(currentUser)) {
      throw new ApiError("The profile response was not in the expected format.");
    }
    setUser(currentUser);
    return currentUser;
  }, [token]);

  const updateProfile = useCallback(async (profileFields) => {
    const updatedUser = await authenticatedRequest("/profile", {
      method: "PATCH",
      body: JSON.stringify(profileFields)
    });
    if (!isUser(updatedUser)) {
      throw new ApiError("The profile response was not in the expected format.");
    }
    setUser(updatedUser);
    return updatedUser;
  }, [authenticatedRequest]);

  const value = useMemo(() => ({
    status,
    user,
    authError,
    isAuthenticated: status === "authenticated",
    login,
    register,
    logout,
    restoreSession,
    authenticatedRequest,
    refreshProfile,
    updateProfile
  }), [
    status,
    user,
    authError,
    login,
    register,
    logout,
    restoreSession,
    authenticatedRequest,
    refreshProfile,
    updateProfile
  ]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within AuthProvider");
  }
  return context;
}

export { AuthProvider, useAuth };
