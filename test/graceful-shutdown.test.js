import test from "node:test";
import assert from "node:assert/strict";
import { createGracefulShutdown } from "../src/services/graceful-shutdown.js";

function nextTurn() {
  return new Promise(resolve => setImmediate(resolve));
}

test("graceful shutdown closes the HTTP server, disconnects the database, and exits cleanly", async () => {
  const calls = [];
  const server = {
    listening: true,
    close(callback) {
      calls.push("close");
      callback();
    }
  };

  const shutdown = createGracefulShutdown({
    server,
    disconnect: async () => {
      calls.push("disconnect");
    },
    exit: code => {
      calls.push(`exit:${code}`);
    },
    logger: { log() {}, error() {} },
    schedule: () => ({ unref() {} }),
    cancel() {}
  });

  shutdown("SIGTERM");
  await nextTurn();

  assert.deepEqual(calls, ["close", "disconnect", "exit:0"]);
});

test("graceful shutdown disconnects directly when the HTTP server is not listening", async () => {
  const calls = [];
  const shutdown = createGracefulShutdown({
    server: { listening: false },
    disconnect: async () => {
      calls.push("disconnect");
    },
    exit: code => {
      calls.push(`exit:${code}`);
    },
    logger: { log() {}, error() {} },
    schedule: () => ({ unref() {} }),
    cancel() {}
  });

  shutdown("SIGINT");
  await nextTurn();

  assert.deepEqual(calls, ["disconnect", "exit:0"]);
});

test("graceful shutdown ignores repeated termination signals", async () => {
  const calls = [];
  let closeCallback;

  const shutdown = createGracefulShutdown({
    server: {
      listening: true,
      close(callback) {
        calls.push("close");
        closeCallback = callback;
      }
    },
    disconnect: async () => {
      calls.push("disconnect");
    },
    exit: code => {
      calls.push(`exit:${code}`);
    },
    logger: { log() {}, error() {} },
    schedule: () => ({ unref() {} }),
    cancel() {}
  });

  shutdown("SIGTERM");
  shutdown("SIGINT");
  closeCallback();
  await nextTurn();

  assert.deepEqual(calls, ["close", "disconnect", "exit:0"]);
});

test("database disconnect failure cancels the timeout and exits with an error", async () => {
  const calls = [];
  const timer = { unref() {} };
  const shutdown = createGracefulShutdown({
    server: { listening: false },
    disconnect: async () => { throw new Error("disconnect failed"); },
    exit: code => calls.push(code),
    logger: { log() {}, error() {} },
    schedule: () => timer,
    cancel: value => { assert.equal(value, timer); calls.push("cancel"); }
  });
  shutdown("SIGTERM");
  await nextTurn();
  assert.deepEqual(calls, ["cancel", 1]);
});

test("shutdown timeout exits only once even if the HTTP server later closes", async () => {
  const exits = [];
  let timeoutCallback;
  let closeCallback;
  const shutdown = createGracefulShutdown({
    server: { listening: true, close(callback) { closeCallback = callback; } },
    disconnect: async () => {},
    exit: code => exits.push(code),
    logger: { log() {}, error() {} },
    schedule: callback => { timeoutCallback = callback; return { unref() {} }; },
    cancel() {}
  });
  shutdown("SIGTERM");
  timeoutCallback();
  closeCallback();
  await nextTurn();
  assert.deepEqual(exits, [1]);
});
