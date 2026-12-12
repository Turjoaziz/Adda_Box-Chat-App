import test from "node:test";
import assert from "node:assert/strict";
import { isDatabaseReady } from "../src/config/db.js";

test("database health reports ready only for a connected mongoose state", () => {
  assert.equal(isDatabaseReady({ readyState: 1 }), true);

  for (const readyState of [0, 2, 3, 99, undefined]) {
    assert.equal(isDatabaseReady({ readyState }), false);
  }
});

test("database health safely handles a missing connection object", () => {
  assert.equal(isDatabaseReady(null), false);
  assert.equal(isDatabaseReady(undefined), false);
});

test("database readiness rejects coerced or malformed connection states", () => {
  for (const readyState of ["1", true, null, NaN, {}, 1n]) {
    assert.equal(isDatabaseReady({ readyState }), false);
  }
});

test("database readiness reflects connection state changes without caching", () => {
  const connection = { readyState: 2 };
  assert.equal(isDatabaseReady(connection), false);
  connection.readyState = 1;
  assert.equal(isDatabaseReady(connection), true);
  connection.readyState = 3;
  assert.equal(isDatabaseReady(connection), false);
  connection.readyState = 0;
  assert.equal(isDatabaseReady(connection), false);
});
