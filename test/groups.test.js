import test from "node:test";
import assert from "node:assert/strict";
import bcrypt from "bcrypt";
import {
  cleanGroupName,
  groupNameKey,
  groupSlug,
  areGroupNamesTooSimilar,
  verifyGroupAccess
} from "../src/services/groups.js";

test("group names normalize consistently", () => {
  assert.equal(cleanGroupName("  Study   Room  "), "Study Room");
  assert.equal(groupNameKey("Study Room"), "studyroom");
  assert.equal(groupNameKey("study-room"), "studyroom");
  assert.equal(groupNameKey("STUDY_room"), "studyroom");
  assert.equal(groupSlug("Study Room"), "study-room");
});

test("formatting variants are treated as the same group name", () => {
  assert.equal(areGroupNamesTooSimilar("Study Room", "study-room"), true);
  assert.equal(areGroupNamesTooSimilar("Gaming", "GAMING"), true);
});

test("very close names are rejected", () => {
  assert.equal(areGroupNamesTooSimilar("General", "Generall"), true);
  assert.equal(areGroupNamesTooSimilar("Coursework", "Coursework1"), true);
  assert.equal(areGroupNamesTooSimilar("Gaming", "Gamming"), true);
});

test("clearly different group names remain allowed", () => {
  assert.equal(areGroupNamesTooSimilar("Gaming", "Coursework"), false);
  assert.equal(areGroupNamesTooSimilar("General", "Random"), false);
});

test("invalid group names are rejected", () => {
  assert.equal(cleanGroupName(""), null);
  assert.equal(cleanGroupName("a"), null);
  assert.equal(cleanGroupName("group!"), null);
});

test("group name length boundaries apply after whitespace normalization", () => {
  const longest = "A".repeat(40);
  assert.equal(cleanGroupName("ab"), "ab");
  assert.equal(cleanGroupName("  " + longest + "  "), longest);
  assert.equal(cleanGroupName("A".repeat(41)), null);
  assert.equal(cleanGroupName("  A  "), null);
});

test("group slugs collapse mixed separators and reject invalid names", () => {
  assert.equal(groupSlug("  Study__-- Room  "), "study-room");
  assert.equal(groupSlug("Study Room--"), "study-room");
  for (const name of [null, 123, "_Study", "Study/Room"]) {
    assert.equal(groupSlug(name), null);
    assert.equal(groupNameKey(name), null);
  }
});


test("group access rejects missing groups and permits public groups without a password", async () => {
  assert.equal(await verifyGroupAccess(null), false);
  assert.equal(await verifyGroupAccess({ visibility: "public" }), true);
});

test("private groups require both a supplied password and a stored password hash", async () => {
  const hash = await bcrypt.hash("test-group-password", 4);
  const group = { visibility: "private", passwordHash: hash };
  assert.equal(await verifyGroupAccess(group), false);
  assert.equal(await verifyGroupAccess(group, ""), false);
  assert.equal(await verifyGroupAccess({ visibility: "private" }, "test-group-password"), false);
});

test("private group access accepts the correct password and rejects incorrect passwords", async () => {
  const password = "test-group-password";
  const group = { visibility: "private", passwordHash: await bcrypt.hash(password, 4) };
  assert.equal(await verifyGroupAccess(group, password), true);
  assert.equal(await verifyGroupAccess(group, "wrong-password"), false);
  assert.equal(await verifyGroupAccess(group, password.toUpperCase()), false);
  assert.equal(await verifyGroupAccess(group, group.passwordHash), false);
});
