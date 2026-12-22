import test from "node:test";
import assert from "node:assert/strict";
import {
  isCorsOriginAllowed,
  parseCorsOrigins
} from "../src/services/cors-origins.js";

test("CORS origin parser trims, filters, and preserves multiple allowed origins", () => {
  assert.deepEqual(
    parseCorsOrigins(" https://app.example.com,https://admin.example.com ,, "),
    ["https://app.example.com", "https://admin.example.com"]
  );
});

test("CORS allows configured browser origins and rejects unlisted origins", () => {
  const allowed = [
    "https://app.example.com",
    "https://admin.example.com"
  ];

  assert.equal(isCorsOriginAllowed("https://app.example.com", allowed), true);
  assert.equal(isCorsOriginAllowed("https://admin.example.com", allowed), true);
  assert.equal(isCorsOriginAllowed("https://evil.example.com", allowed), false);
});

test("empty CORS configuration fails closed for cross-origin browsers", () => {
  assert.equal(isCorsOriginAllowed("https://evil.example.com", []), false);
});

test("requests without an Origin header remain allowed", () => {
  assert.equal(isCorsOriginAllowed(undefined, []), true);
  assert.equal(isCorsOriginAllowed("", []), true);
});

test("CORS origin matching distinguishes scheme, port and lookalike hosts", () => {
  const allowed = ["https://app.example.com"];
  for (const origin of [
    "http://app.example.com",
    "https://app.example.com:8443",
    "https://app.example.com.evil.example",
    "null"
  ]) {
    assert.equal(isCorsOriginAllowed(origin, allowed), false, origin);
  }
  assert.equal(isCorsOriginAllowed("https://app.example.com", allowed), true);
});

test("missing and whitespace-only CORS configuration produce an empty allowlist", () => {
  for (const value of [undefined, null, "", " , , "]) {
    const allowed = parseCorsOrigins(value);
    assert.deepEqual(allowed, []);
    assert.equal(isCorsOriginAllowed("https://app.example.com", allowed), false);
  }
});

test("local development origins must match the configured hostname and port", () => {
  const allowed = parseCorsOrigins("http://localhost:4000, http://127.0.0.1:4000");
  for (const origin of ["http://localhost:4000", "http://127.0.0.1:4000"]) {
    assert.equal(isCorsOriginAllowed(origin, allowed), true, origin);
  }
  for (const origin of ["http://localhost:3000", "https://localhost:4000", "http://localhost:4000/"]) {
    assert.equal(isCorsOriginAllowed(origin, allowed), false, origin);
  }
});

test("CORS allowlists do not interpret wildcard entries as patterns", () => {
  const allowed = parseCorsOrigins("*, https://*.example.com");
  for (const origin of ["https://app.example.com", "https://other.example.org", "null"]) {
    assert.equal(isCorsOriginAllowed(origin, allowed), false, origin);
  }
});

test("configured origins are not matched by URL prefixes or embedded credentials", () => {
  const allowed = ["https://app.example.com"];
  for (const origin of [
    "https://app.example.com@other.example.org",
    "https://app.example.com/path",
    "https://app.example.com?redirect=1",
    "https://app.example.com#fragment"
  ]) {
    assert.equal(isCorsOriginAllowed(origin, allowed), false, origin);
  }
});
