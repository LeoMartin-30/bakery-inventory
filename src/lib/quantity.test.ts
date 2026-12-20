import { test } from "node:test";
import assert from "node:assert/strict";
import { quantityFor } from "./quantity";

test("weighed: 3 bags of 25 kg + one at 75 % = 93.75 kg", () => assert.equal(quantityFor({ stock_unit: "kg", nominal_weight_kg: 25 }, 3, 0.75), 93.75));
test("weighed: floating noise rounded (3 × 0.1 kg tins)", () => assert.equal(quantityFor({ stock_unit: "kg", nominal_weight_kg: 0.1 }, 3, 0), 0.3));
test("counted: 2 cartons + 10 %", () => assert.equal(quantityFor({ stock_unit: "unit", nominal_weight_kg: null }, 2, 0.1), 2.1));
test("weighed without nominal weight: refuse", () => assert.throws(() => quantityFor({ stock_unit: "kg", nominal_weight_kg: null }, 1, 0)));

import { quantityForLine } from "./quantity";
test("line: the scale wins for a weighed product", () => assert.equal(quantityForLine({ stock_unit: "kg", nominal_weight_kg: 0.5 }, { full: 9, fill: 0, scaleKg: 1.35 }), 1.35));
test("line: scale turned into a count with a unit weight", () => assert.equal(quantityForLine({ stock_unit: "unit", nominal_weight_kg: 1.8 }, { full: 0, fill: 0, scaleKg: 3.6 }), 2));
test("line: no product, no quantity", () => assert.equal(quantityForLine(null, { full: 2, fill: 0, scaleKg: null }), null));
