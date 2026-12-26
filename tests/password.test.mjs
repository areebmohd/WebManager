import test from "node:test";
import assert from "node:assert/strict";
import { hashPassword, verifyPassword } from "../src/lib/password.js";
test("password hashes are salted and reject invalid input", async () => {
  const password = "unit-test-only";
  const hash = await hashPassword(password);
  assert.notEqual(hash, await hashPassword(password));
  assert.ok(await verifyPassword(password, hash));
  for (const value of ["", {}, null, "wrong", "a".repeat(257)])
    assert.equal(await verifyPassword(value, hash), false);
});
