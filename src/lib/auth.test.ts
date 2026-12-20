import { test } from "node:test";
import assert from "node:assert/strict";
import { safeEqual, safeNext, sameSecret, sessionToken } from "./auth";

test("safeNext keeps same-site paths only", () => {
  assert.equal(safeNext("/inventaires/12"), "/inventaires/12");
  assert.equal(safeNext("//evil.example"), "/");
  assert.equal(safeNext("https://evil.example"), "/");
  assert.equal(safeNext(undefined), "/");
});

test("safeEqual", () => {
  assert.equal(safeEqual("abc", "abc"), true);
  assert.equal(safeEqual("abc", "abd"), false);
  assert.equal(safeEqual("abc", "abcd"), false);
});

test("session token changes with the password", async () => {
  process.env.APP_EMAIL = "boulanger@example.test";
  process.env.APP_PASSWORD = "one";
  const a = await sessionToken();
  process.env.APP_PASSWORD = "two";
  assert.notEqual(await sessionToken(), a);
  assert.equal(await sameSecret("x", "x"), true);
  assert.equal(await sameSecret("x", "y"), false);
});
