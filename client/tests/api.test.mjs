import assert from "node:assert/strict";
import { test } from "node:test";
import { api, ApiError } from "../src/lib/api.ts";

function mockResponse(context, response) {
  const original = globalThis.fetch;
  globalThis.fetch = async () => response;
  context.after(() => {
    globalThis.fetch = original;
  });
}

test("hosting error text produces an actionable connection error instead of a JSON exception", async (context) => {
  mockResponse(
    context,
    new Response("The page could not be found\nDNS_HOSTNAME_RESOLVED_PRIVATE", {
      status: 404,
      headers: { "Content-Type": "text/plain" },
    }),
  );
  await assert.rejects(
    api("auth/login", "POST", {}),
    (error) =>
      error instanceof ApiError &&
      error.message === "Unable to reach the server. Please try again shortly.",
  );
});
test("a successful HTML error page is never mistaken for a successful login", async (context) => {
  mockResponse(
    context,
    new Response("<html>Service unavailable</html>", {
      headers: { "Content-Type": "text/html" },
    }),
  );
  await assert.rejects(
    api("auth/login", "POST", {}),
    (error) => error instanceof ApiError && error.status === 502,
  );
});
test("malformed JSON is handled as a backend failure", async (context) => {
  mockResponse(
    context,
    new Response("broken", { headers: { "Content-Type": "application/json" } }),
  );
  await assert.rejects(api("auth/login", "POST", {}), ApiError);
});
test("valid API errors preserve their message and status", async (context) => {
  mockResponse(
    context,
    Response.json({ message: "Invalid email or password" }, { status: 401 }),
  );
  await assert.rejects(
    api("auth/login", "POST", {}),
    (error) =>
      error instanceof ApiError &&
      error.status === 401 &&
      error.message === "Invalid email or password",
  );
});
test("a JSON login response is returned normally", async (context) => {
  const user = {
    name: "Test",
    email: "test@example.invalid",
    verified: true,
    avatar: "",
  };
  mockResponse(context, Response.json(user));
  assert.deepEqual(await api("auth/login", "POST", {}), user);
});
