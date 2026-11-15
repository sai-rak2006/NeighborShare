const configuredBaseUrl = import.meta.env?.VITE_API_BASE_URL?.trim();
const defaultBaseUrl = import.meta.env?.DEV ? "/api" : "http://localhost:5000";
const API_BASE_URL = (configuredBaseUrl || defaultBaseUrl)
  .replace(/\/+$/, "");

export class ApiError extends Error {
  constructor(message, { status = null, body = null, cause } = {}) {
    super(message, { cause });
    this.name = "ApiError";
    this.status = status;
    this.body = body;
  }
}

export async function apiRequest(path, options = {}) {
  if (typeof path !== "string" || !path.startsWith("/")) {
    throw new TypeError("API path must start with a slash");
  }

  const { token, headers: requestHeaders, ...fetchOptions } = options;
  const headers = new Headers(requestHeaders);
  headers.set("Accept", "application/json");

  if (fetchOptions.body !== undefined && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  let response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      ...fetchOptions,
      headers
    });
  } catch (cause) {
    throw new ApiError("Unable to reach the NeighborShare API.", { cause });
  }

  const responseText = await response.text();
  let body = null;
  if (responseText) {
    try {
      body = JSON.parse(responseText);
    } catch {
      body = responseText;
    }
  }

  if (!response.ok) {
    const message =
      body && typeof body === "object" && typeof body.error === "string"
        ? body.error
        : `NeighborShare API request failed (${response.status}).`;
    throw new ApiError(message, { status: response.status, body });
  }

  return body;
}

export function getApiBaseUrl() {
  return API_BASE_URL;
}
