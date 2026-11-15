import test from "node:test";
import assert from "node:assert/strict";
import { ApiError, apiRequest } from "../src/services/api.js";

test("rejects malformed API paths before making a request", async () => {
  await assert.rejects(apiRequest("tools"), TypeError);
});

test("parses JSON success and sends JSON and bearer headers", async (t) => {
  const originalFetch = globalThis.fetch;
  t.after(() => { globalThis.fetch = originalFetch; });
  let captured;
  globalThis.fetch = async (url, options) => {
    captured = { url, options };
    return new Response(JSON.stringify({ ok: true }), {
      status: 200,
      headers: { "Content-Type": "application/json" }
    });
  };

  assert.deepEqual(
    await apiRequest("/tools", { method: "POST", token: "test-token", body: JSON.stringify({ title: "Drill" }) }),
    { ok: true }
  );
  assert.match(captured.url, /\/tools$/);
  assert.equal(captured.options.headers.get("Accept"), "application/json");
  assert.equal(captured.options.headers.get("Content-Type"), "application/json");
  assert.equal(captured.options.headers.get("Authorization"), "Bearer test-token");
});

test("surfaces API errors from JSON and safely handles non-JSON responses", async (t) => {
  const originalFetch = globalThis.fetch;
  t.after(() => { globalThis.fetch = originalFetch; });
  globalThis.fetch = async () => new Response(JSON.stringify({ error: "Booking conflict" }), { status: 409 });
  await assert.rejects(apiRequest("/bookings"), (error) =>
    error instanceof ApiError && error.status === 409 && error.message === "Booking conflict"
  );

  globalThis.fetch = async () => new Response("<html>error</html>", { status: 503 });
  await assert.rejects(apiRequest("/bookings"), (error) =>
    error instanceof ApiError &&
    error.status === 503 &&
    error.message === "NeighborShare API request failed (503)." &&
    typeof error.body === "string"
  );
});

test("normalizes network errors without leaking underlying fetch details", async (t) => {
  const originalFetch = globalThis.fetch;
  t.after(() => { globalThis.fetch = originalFetch; });
  globalThis.fetch = async () => { throw new Error("private low-level detail"); };
  await assert.rejects(apiRequest("/tools"), (error) =>
    error instanceof ApiError &&
    error.message === "Unable to reach the NeighborShare API." &&
    !error.message.includes("private low-level detail")
  );
});
