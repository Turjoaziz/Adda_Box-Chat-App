import test from "node:test";
import assert from "node:assert/strict";
import User from "../src/models/User.js";
import { lookupUsers } from "../src/routes/users.routes.js";

const id = "507f1f77bcf86cd799439011";

async function run(ids) {
  const req = { body: { ids } };
  const res = {
    statusCode: 200,
    body: null,
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; }
  };
  const errors = [];
  await lookupUsers(req, res, error => errors.push(error));
  return { res, errors };
}

test("user lookup skips the database for empty and malformed lists", async t => {
  const find = t.mock.method(User, "find", () => { throw new Error("Unexpected database access"); });
  const empty = await run([]);
  assert.equal(empty.res.statusCode, 200);
  assert.deepEqual(empty.res.body, []);
  assert.deepEqual(empty.errors, []);

  const malformed = await run(["not-an-id"]);
  assert.equal(malformed.res.statusCode, 400);
  assert.match(malformed.res.body.error, /valid MongoDB ObjectIds/);
  assert.deepEqual(malformed.errors, []);
  assert.equal(find.mock.callCount(), 0);
});

test("user lookup queries distinct normalized IDs and selects only public profile fields", async t => {
  const users = [{ _id: id, name: "Test", isOnline: false }];
  const find = t.mock.method(User, "find", () => ({ lean: async () => users }));
  const { res, errors } = await run([id, id.toUpperCase()]);
  assert.deepEqual(find.mock.calls[0].arguments, [{ _id: { $in: [id] } }, "name isOnline"]);
  assert.equal(find.mock.callCount(), 1);
  assert.deepEqual(res.body, users);
  assert.deepEqual(errors, []);
});

test("user lookup forwards database failures to the API error middleware", async t => {
  const error = new Error("Database unavailable");
  t.mock.method(User, "find", () => ({ lean: async () => { throw error; } }));
  const { res, errors } = await run([id]);
  assert.deepEqual(errors, [error]);
  assert.equal(res.body, null);
});
