import assert from "node:assert/strict";
import { test } from "node:test";
import { rememberEmailToken, emailTokenKey } from "../src/lib/email-links.ts";
function storage() {
  const data = new Map();
  return {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, value),
    removeItem: (key) => data.delete(key),
  };
}
const token = "a".repeat(64);
test("verification and reset links survive refresh after removing their URL fragment", () => {
  for (const mode of ["verify", "reset"]) {
    const session = storage();
    assert.equal(rememberEmailToken(mode, "#token=" + token, session), token);
    assert.equal(rememberEmailToken(mode, "", session), token);
    session.removeItem(emailTokenKey(mode));
    assert.equal(rememberEmailToken(mode, "", session), "");
  }
});
test("verification and password recovery tokens cannot overwrite each other", () => {
  const session = storage();
  rememberEmailToken("verify", "#token=" + token, session);
  rememberEmailToken("reset", "#token=" + "b".repeat(64), session);
  assert.equal(rememberEmailToken("verify", "", session), token);
  assert.equal(rememberEmailToken("reset", "", session), "b".repeat(64));
});
test("an invalid incoming link clears the older token instead of reusing it", () => {
  const session = storage();
  rememberEmailToken("verify", "#token=" + token, session);
  assert.equal(rememberEmailToken("verify", "#token=invalid", session), "");
  assert.equal(rememberEmailToken("verify", "", session), "");
});
test("pending invitations remain available through signup and login", () => {
  const session = storage();
  rememberEmailToken("invite", "#token=" + token, session);
  assert.equal(session.getItem("syncflow_pending_invite"), token);
  assert.equal(rememberEmailToken("invite", "", session), token);
});
