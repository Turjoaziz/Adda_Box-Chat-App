import test from "node:test";
import assert from "node:assert/strict";
import jwt from "jsonwebtoken";
import User from "../src/models/User.js";
import { requireAuth } from "../src/middleware/auth.js";

const secret = "auth-middleware-test-only-secret";
const id = "507f1f77bcf86cd799439011";

function configureTest(t, user) {
  const previous = process.env.JWT_SECRET;
  process.env.JWT_SECRET = secret;
  t.after(() => {
    if (previous === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = previous;
  });
  return t.mock.method(User, "findById", requestedId => {
    assert.equal(requestedId, id);
    return {
      select: async fields => {
        assert.equal(fields, "email passwordChangedAt");
        return user;
      }
    };
  });
}

async function run(authorization) {
  const req = { headers: { authorization } };
  const res = {
    statusCode: 200,
    body: null,
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; }
  };
  let nextCalls = 0;
  await requireAuth(req, res, () => { nextCalls += 1; });
  return { req, res, nextCalls };
}

test("authentication rejects missing and invalid bearer tokens without a database lookup", async t => {
  const lookup = configureTest(t, null);
  for (const authorization of [undefined, "Basic credentials", "Bearer null"]) {
    const { res, nextCalls } = await run(authorization);
    assert.equal(res.statusCode, 401);
    assert.deepEqual(res.body, { error: "No token" });
    assert.equal(nextCalls, 0);
  }
  const expired = jwt.sign({ id }, secret, { expiresIn: -60 });
  const wrongSignature = jwt.sign({ id }, "different-test-secret");
  for (const token of ["invalid-token", expired, wrongSignature]) {
    const { res, nextCalls } = await run("Bearer " + token);
    assert.equal(res.statusCode, 401);
    assert.deepEqual(res.body, { error: "Invalid token" });
    assert.equal(nextCalls, 0);
  }
  assert.equal(lookup.mock.callCount(), 0);
});

test("authentication rejects a correctly signed token for a missing account", async t => {
  const lookup = configureTest(t, null);
  const { res, req, nextCalls } = await run("Bearer " + jwt.sign({ id }, secret));
  assert.equal(res.statusCode, 401);
  assert.deepEqual(res.body, { error: "Invalid token" });
  assert.equal(req.user, undefined);
  assert.equal(nextCalls, 0);
  assert.equal(lookup.mock.callCount(), 1);
});

test("authentication rejects a token issued before a password reset", async t => {
  const issuedAt = Math.floor(Date.now() / 1000) - 60;
  configureTest(t, { _id: id, email: "test@example.com", passwordChangedAt: new Date((issuedAt + 10) * 1000) });
  const { res, nextCalls } = await run("Bearer " + jwt.sign({ id, iat: issuedAt }, secret));
  assert.equal(res.statusCode, 401);
  assert.equal(nextCalls, 0);
});

test("authentication attaches only the account identity for a valid token", async t => {
  configureTest(t, { _id: id, email: "test@example.com", passwordChangedAt: null, passwordHash: "not-for-request-context" });
  const { req, res, nextCalls } = await run("Bearer " + jwt.sign({ id, email: "wrong@example.com" }, secret));
  assert.equal(res.statusCode, 200);
  assert.equal(nextCalls, 1);
  assert.deepEqual(req.user, { id, email: "test@example.com" });
});

test("authentication rejects future-dated tokens before accessing the database", async t => {
  const lookup = configureTest(t, null);
  const token = jwt.sign({ id }, secret, { notBefore: 60, expiresIn: 120 });
  const { req, res, nextCalls } = await run("Bearer " + token);
  assert.equal(res.statusCode, 401);
  assert.deepEqual(res.body, { error: "Invalid token" });
  assert.equal(req.user, undefined);
  assert.equal(nextCalls, 0);
  assert.equal(lookup.mock.callCount(), 0);
});

test("authentication permits a fresh token issued after a password reset", async t => {
  const issuedAt = Math.floor(Date.now() / 1000);
  configureTest(t, {
    _id: id,
    email: "test@example.com",
    passwordChangedAt: new Date((issuedAt - 30) * 1000)
  });
  const token = jwt.sign({ id, iat: issuedAt }, secret);
  const { req, res, nextCalls } = await run("Bearer " + token);
  assert.equal(res.statusCode, 200);
  assert.equal(nextCalls, 1);
  assert.deepEqual(req.user, { id, email: "test@example.com" });
});

test("authentication fails closed without exposing database errors", async t => {
  const lookup = configureTest(t, null);
  lookup.mock.mockImplementation(() => ({
    select: async () => { throw new Error("Internal database connection failure"); }
  }));
  const { req, res, nextCalls } = await run("Bearer " + jwt.sign({ id }, secret));
  assert.equal(res.statusCode, 401);
  assert.deepEqual(res.body, { error: "Invalid token" });
  assert.equal(req.user, undefined);
  assert.equal(nextCalls, 0);
  assert.equal(lookup.mock.callCount(), 1);
});
