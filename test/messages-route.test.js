import test from "node:test";
import assert from "node:assert/strict";
import Group from "../src/models/Group.js";
import Message from "../src/models/Message.js";
import { getMessageHistory } from "../src/routes/messages.routes.js";

function mockGroup(t, group) {
  return t.mock.method(Group, "findOne", filter => {
    assert.deepEqual(filter, { slug: "general" });
    const query = Promise.resolve(group);
    query.select = fields => {
      assert.equal(fields, "+passwordHash");
      return query;
    };
    return query;
  });
}

async function run(room = " General ", headers = {}) {
  const req = { params: { room }, headers };
  const res = {
    statusCode: 200,
    body: null,
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; }
  };
  const errors = [];
  await getMessageHistory(req, res, error => errors.push(error));
  return { res, errors };
}

test("message history returns 404 for missing groups without querying messages", async t => {
  mockGroup(t, null);
  const find = t.mock.method(Message, "find", () => { throw new Error("Unexpected message lookup"); });
  const { res, errors } = await run();
  assert.equal(res.statusCode, 404);
  assert.deepEqual(res.body, { error: "Group does not exist." });
  assert.deepEqual(errors, []);
  assert.equal(find.mock.callCount(), 0);
});

test("message history rejects private group access without a password", async t => {
  mockGroup(t, { slug: "general", visibility: "private" });
  const find = t.mock.method(Message, "find", () => { throw new Error("Unexpected message lookup"); });
  const { res, errors } = await run();
  assert.equal(res.statusCode, 403);
  assert.equal(res.body.code, "PRIVATE_GROUP_PASSWORD");
  assert.deepEqual(errors, []);
  assert.equal(find.mock.callCount(), 0);
});

test("message history fetches at most 50 recent public messages in chronological order", async t => {
  mockGroup(t, { slug: "general", visibility: "public" });
  const older = { _id: "older" };
  const newer = { _id: "newer" };
  const find = t.mock.method(Message, "find", filter => {
    assert.deepEqual(filter, { room: "general" });
    return {
      sort(order) { assert.deepEqual(order, { createdAt: -1 }); return this; },
      limit(count) { assert.equal(count, 50); return this; },
      async populate(path, fields) {
        assert.equal(path, "from");
        assert.equal(fields, "name");
        return [newer, older];
      }
    };
  });
  const { res, errors } = await run();
  assert.equal(res.statusCode, 200);
  assert.deepEqual(res.body, [older, newer]);
  assert.deepEqual(errors, []);
  assert.equal(find.mock.callCount(), 1);
});

test("message history forwards database failures to API error middleware", async t => {
  mockGroup(t, { slug: "general", visibility: "public" });
  const failure = new Error("Database unavailable");
  t.mock.method(Message, "find", () => { throw failure; });
  const { res, errors } = await run();
  assert.equal(res.body, null);
  assert.deepEqual(errors, [failure]);
});
