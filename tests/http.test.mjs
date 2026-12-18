import { test, after, before } from "node:test";
import assert from "node:assert/strict";
import { sandbox } from "./database.mjs";
let app;
before(async () => {
  app = await sandbox(true);
});
after(async () => {
  await app.close();
});
const visit = (path, opts) =>
  fetch(new URL(path, app.url), {
    signal: AbortSignal.timeout(12000),
    ...opts,
  });
test("built React shell provides semantic inventory controls", async () => {
  const r = await visit("/");
  assert.equal(r.status, 200);
  const html = await r.text();
  for (const tag of [
    "<main",
    "<nav",
    "<table",
    "Skip to records",
    "Filter status",
    "New batch",
    "Search items",
  ])
    assert.ok(html.includes(tag), tag);
});
test("concurrent cold reads seed once and the next read hits cache", async () => {
  const snaps = await Promise.all(
    Array.from({ length: 5 }, async () =>
      (await visit("/api/inventory")).json(),
    ),
  );
  for (const snap of snaps)
    assert.deepEqual(
      [snap.revision, snap.stock.length, snap.moves.length],
      [1, 24, 24],
    );
  const r = await visit("/api/inventory");
  assert.equal(r.headers.get("x-cache"), "HIT");
  assert.equal(r.headers.get("cache-control"), "no-store");
});
test("built POST route commits a full batch and returns its receipt", async () => {
  const body = JSON.stringify({
    id: "test0010",
    records: Array(20).fill({ zone: "C", sku: "NX-108", delta: 1 }),
  });
  const res = await visit("/api/batches", {
    method: "POST",
    headers: { "content-type": "application/json", origin: app.url.origin },
    body,
  });
  assert.equal(res.status, 201);
  assert.equal((await res.json()).applied, 20);
  const r = await visit("/api/inventory");
  assert.equal((await r.json()).stock.at(-1).units, 304);
});
