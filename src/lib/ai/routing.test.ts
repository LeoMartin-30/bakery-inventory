import { test } from "node:test";
import assert from "node:assert/strict";
import { routesFor } from "./routing";

const ids = (r: { provider: string; model: string }[]) => r.map((x) => `${x.provider}:${x.model}`);

test("Mistral only: every capture goes to Mistral, a second Mistral model as fallback", () => {
  const env = { MISTRAL_API_KEY: "k" };
  for (const t of ["shelf_photo", "open_bag", "scale_reading", "delivery_note"] as const) {
    assert.deepEqual(ids(routesFor(t, env)), ["mistral:mistral-large-latest", "mistral:mistral-small-latest"]);
  }
});

test("both keys: Gemini first for stock, Mistral first for delivery notes", () => {
  const env = { MISTRAL_API_KEY: "k", GOOGLE_GENERATIVE_AI_API_KEY: "g" };
  assert.deepEqual(ids(routesFor("shelf_photo", env)), ["google:gemini-2.5-flash", "mistral:mistral-large-latest"]);
  assert.deepEqual(ids(routesFor("delivery_note", env)), ["mistral:mistral-large-latest", "google:gemini-2.5-flash"]);
});

test("models come from the env", () => {
  const env = { MISTRAL_API_KEY: "k", MISTRAL_VISION_MODEL: "pixtral-large-latest", MISTRAL_FALLBACK_MODEL: "mistral-medium-latest" };
  assert.deepEqual(ids(routesFor("delivery_note", env)), ["mistral:pixtral-large-latest", "mistral:mistral-medium-latest"]);
});

test("Gemini only: a single route", () => {
  assert.deepEqual(ids(routesFor("open_bag", { GOOGLE_GENERATIVE_AI_API_KEY: "g" })), ["google:gemini-2.5-flash"]);
});

test("no key: refuse", () => assert.throws(() => routesFor("shelf_photo", {}), /Aucune clé/));
