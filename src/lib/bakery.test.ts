import { test } from "node:test";
import assert from "node:assert/strict";
import { pickBakery } from "./bakery";

test("one bakery in base: that one", () => assert.equal(pickBakery([{ id: "a" }], undefined), "a"));
test("BAKERY_ID wins when it exists", () => assert.equal(pickBakery([{ id: "a" }, { id: "b" }], "b"), "b"));
test("BAKERY_ID unknown: refuse", () => assert.throws(() => pickBakery([{ id: "a" }], "z"), /introuvable/));
test("none: refuse", () => assert.throws(() => pickBakery([], undefined), /Aucune/));
test("several without BAKERY_ID: refuse", () => assert.throws(() => pickBakery([{ id: "a" }, { id: "b" }], undefined), /Plusieurs/));
