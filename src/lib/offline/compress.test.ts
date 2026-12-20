import { test } from "node:test";
import assert from "node:assert/strict";
import { fitWithin } from "./compress";

test("a 12 MP portrait photo comes down to 1280 px on the long edge", () => assert.deepEqual(fitWithin(3024, 4032), { width: 960, height: 1280 }));
test("landscape", () => assert.deepEqual(fitWithin(4032, 3024), { width: 1280, height: 960 }));
test("a small image is never upscaled", () => assert.deepEqual(fitWithin(800, 600), { width: 800, height: 600 }));
