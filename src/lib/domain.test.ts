import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { CAPTURE_STATUSES, CAPTURE_TYPES, CATEGORIES, CONFIDENCES, FILL_RATIOS, SESSION_STATUSES, STOCK_UNITS, UNIT_TYPES } from "./domain";

const sql = readFileSync(path.join(process.cwd(), "supabase/migrations/20261219000000_init.sql"), "utf8");

/** Every `check (<column> in (...))` list for a column, in file order. */
const allLists = (column: string) => [...sql.matchAll(new RegExp(`check \\(${column} in \\(([^)]*)\\)\\)`, "g"))]
  .map((m) => m[1].split(",").map((v) => v.trim().replace(/^'|'$/g, "")));

/** The check list of a column; fails when tables disagree. */
function checkList(column: string): string[] {
  const lists = allLists(column);
  assert.ok(lists.length > 0, `no check list for ${column}`);
  lists.forEach((l) => assert.deepEqual(l, lists[0], `${column} lists differ between tables`));
  return lists[0];
}

test("TypeScript enums match the SQL check lists", () => {
  assert.deepEqual(checkList("category"), [...CATEGORIES]);
  assert.deepEqual(checkList("unit_type"), [...UNIT_TYPES]);
  assert.deepEqual(checkList("stock_unit"), [...STOCK_UNITS]);
  assert.deepEqual(checkList("qty_unit"), [...STOCK_UNITS]);
  assert.deepEqual(checkList("capture_type"), [...CAPTURE_TYPES]);
  assert.deepEqual(checkList("confidence"), [...CONFIDENCES]);
  assert.deepEqual(checkList("open_fill_ratio").map(Number), [...FILL_RATIOS]);
  assert.deepEqual(checkList("ai_open_fill_ratio").map(Number), [...FILL_RATIOS]);
  // Sessions first, captures second, in the migration.
  assert.deepEqual(allLists("status"), [[...SESSION_STATUSES], [...CAPTURE_STATUSES]]);
});
