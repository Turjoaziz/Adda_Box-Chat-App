import test from "node:test";
import assert from "node:assert/strict";

import {
  MAX_ROOM_LENGTH,
  MAX_MESSAGE_LENGTH,
  normalizeRoomName,
  normalizeMessageBody,
  canSendToRoom
} from "../src/socket.js";

test("room names are trimmed and restricted to safe characters", () => {
  assert.equal(normalizeRoomName("  general  "), "general");
  assert.equal(normalizeRoomName("study_room-2"), "study_room-2");
  assert.equal(normalizeRoomName(""), null);
  assert.equal(normalizeRoomName("room with spaces"), null);
  assert.equal(normalizeRoomName("../admin"), null);
  assert.equal(normalizeRoomName("a".repeat(51)), null);
  assert.equal(normalizeRoomName(123), null);
});

test("message bodies are trimmed and length-limited", () => {
  assert.equal(normalizeMessageBody("  hello world  "), "hello world");
  assert.equal(normalizeMessageBody("   "), null);
  assert.equal(normalizeMessageBody("a".repeat(MAX_MESSAGE_LENGTH)), "a".repeat(MAX_MESSAGE_LENGTH));
  assert.equal(normalizeMessageBody("a".repeat(MAX_MESSAGE_LENGTH + 1)), null);
  assert.equal(normalizeMessageBody({ body: "hello" }), null);
});

test("server-side room membership is required before sending", () => {
  const socket = { rooms: new Set(["socket-id", "general"]) };

  assert.equal(canSendToRoom(socket, "general"), true);
  assert.equal(canSendToRoom(socket, "private-room"), false);
  assert.equal(canSendToRoom({}, "general"), false);
});

test("room names enforce their exact length and first-character boundaries", () => {
  const maxLengthRoom = "a".repeat(MAX_ROOM_LENGTH);
  assert.equal(normalizeRoomName(`  ${maxLengthRoom}  `), maxLengthRoom);
  assert.equal(normalizeRoomName(maxLengthRoom + "a"), null);
  assert.equal(normalizeRoomName("0"), "0");
  assert.equal(normalizeRoomName("Room_2"), "Room_2");

  for (const invalid of ["_room", "-room", "room\tname", "room\nname", "room/name"]) {
    assert.equal(normalizeRoomName(invalid), null);
  }
});

test("room membership is case-sensitive and reflects leaving a room", () => {
  const socket = { rooms: new Set(["General", "study_room-2"]) };
  assert.equal(canSendToRoom(socket, "General"), true);
  assert.equal(canSendToRoom(socket, "general"), false);

  socket.rooms.delete("General");
  assert.equal(canSendToRoom(socket, "General"), false);
  assert.equal(canSendToRoom(socket, "study_room-2"), true);
  assert.equal(canSendToRoom(null, "General"), false);
});

test("message normalization preserves multilingual text and internal line breaks", () => {
  assert.equal(normalizeMessageBody("  হ্যালো world!  "), "হ্যালো world!");
  assert.equal(normalizeMessageBody("\nhello\nworld\n"), "hello\nworld");
  assert.equal(normalizeMessageBody("\t\n "), null);
});
