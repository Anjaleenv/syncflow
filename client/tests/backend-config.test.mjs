import assert from "node:assert/strict";
import { test } from "node:test";
import {
  getBackendOrigin,
  getPublicBackendOrigin,
  PRODUCTION_BACKEND_ORIGIN,
} from "../backend.config.mjs";

test("Vercel API rewrites use the existing public Socket.IO backend setting", () => {
  assert.equal(
    getBackendOrigin({
      VERCEL: "1",
      NEXT_PUBLIC_SOCKET_URL: "https://syncflow-r46h.onrender.com/",
    }),
    "https://syncflow-r46h.onrender.com",
  );
});
test("an explicit API origin takes priority, with whitespace and trailing slash normalized", () => {
  assert.equal(
    getBackendOrigin({
      VERCEL: "1",
      AUTH_SERVER_URL: " https://api.example.com/ ",
      NEXT_PUBLIC_SOCKET_URL: "https://socket.example.com",
    }),
    "https://api.example.com",
  );
});
test("development uses localhost and production uses the existing deployed backend", () => {
  assert.equal(getBackendOrigin({}), "http://localhost:3000");
  assert.equal(
    getBackendOrigin({ NODE_ENV: "production" }),
    PRODUCTION_BACKEND_ORIGIN,
  );
});
test("Vercel replaces missing or loopback destinations with the documented public backend", () => {
  for (const url of [
    undefined,
    "http://localhost:3000",
    "https://localhost:3000",
    "http://127.0.0.1:3000",
    "https://[::1]",
  ]) {
    assert.equal(
      getBackendOrigin({ VERCEL: "1", AUTH_SERVER_URL: url }),
      PRODUCTION_BACKEND_ORIGIN,
    );
  }
});
test("invalid origins are rejected instead of producing malformed rewrite destinations", () => {
  for (const url of [
    "ftp://example.com",
    "https://user:pass@example.com",
    "https://example.com/api",
    "https://example.com/?key=secret",
    "https://example.com/#fragment",
  ]) {
    assert.throws(() => getBackendOrigin({ AUTH_SERVER_URL: url }));
  }
});

test("an invalid API override cannot break an existing valid public backend", () => {
  for (const override of [
    "not-a-url",
    "AUTH_SERVER_URL=https://example.com",
    "http://localhost:3000",
    "https://user:pass@example.com",
  ]) {
    assert.equal(
      getBackendOrigin({
        VERCEL: "1",
        AUTH_SERVER_URL: override,
        NEXT_PUBLIC_SOCKET_URL: "https://syncflow-r46h.onrender.com",
      }),
      "https://syncflow-r46h.onrender.com",
    );
  }
});
test("configuration failures never include the original environment value", () => {
  assert.throws(
    () =>
      getBackendOrigin({
        AUTH_SERVER_URL: "secret-invalid-value",
      }),
    (error) => !error.message.includes("secret-invalid-value"),
  );
});

test("both malformed production settings fall back to the same known backend", () => {
  assert.equal(
    getBackendOrigin({
      VERCEL: "1",
      AUTH_SERVER_URL: "bad-override",
      NEXT_PUBLIC_SOCKET_URL: "bad-public-setting",
    }),
    PRODUCTION_BACKEND_ORIGIN,
  );
  assert.equal(
    getPublicBackendOrigin("bad-public-setting", true),
    PRODUCTION_BACKEND_ORIGIN,
  );
});
test("browser backend settings retain valid origins and normalize trailing slashes", () => {
  assert.equal(
    getPublicBackendOrigin("https://socket.example.com/", true),
    "https://socket.example.com",
  );
  assert.equal(
    getPublicBackendOrigin("http://localhost:3100", false),
    "http://localhost:3100",
  );
  assert.equal(
    getPublicBackendOrigin(undefined, false),
    "http://localhost:3000",
  );
});
