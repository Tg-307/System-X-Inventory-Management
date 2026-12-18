// The harness has no external target option. It creates and disposes a local D1 instance.
import { sandbox } from "./database.mjs";
import { writeFileSync, mkdirSync } from "node:fs";
import assert from "node:assert/strict";
const users = 20,
  rounds = 12,
  reads = 6;
const { db, url, close } = await sandbox(true);
const post = [],
  get = [],
  errors = [];
let hits = 0;
function stats(times) {
  const sorted = [...times].sort((a, b) => a - b);
  const p = (n) => Number(sorted[Math.ceil(n * times.length) - 1]?.toFixed(2));
  return {
    requests: times.length,
    p50_ms: p(0.5),
    p95_ms: p(0.95),
    p99_ms: p(0.99),
    max_ms: p(1),
  };
}
const options = () => ({ signal: AbortSignal.timeout(15000) });
const inventory = () => fetch(new URL("/api/inventory", url), options());
async function client(i) {
  for (let n = 0; n < rounds; n++) {
    const id = `load-${String(i).padStart(2, "0")}-${n}`;
    const records = ["A", "B", "C"].map((zone) => ({
      zone,
      sku: "NX-101",
      delta: 1,
    }));
    try {
      const t = performance.now();
      const res = await fetch(new URL("/api/batches", url), {
        ...options(),
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ id, records }),
      });
      const receipt = await res.json();
      post.push(performance.now() - t);
      assert.equal(res.status, 201);
      assert.equal(receipt.applied, 3);
      assert.equal(receipt.id, id);
    } catch (e) {
      errors.push([id, e.message]);
    }
  }
}
async function reader() {
  for (let n = 0; n < reads; n++) {
    try {
      const t = performance.now(),
        res = await inventory(),
        body = await res.json();
      get.push(performance.now() - t);
      assert.equal(res.status, 200);
      assert.equal(body.revision, users * rounds + 1);
      if (res.headers.get("x-cache") === "HIT") hits++;
    } catch (e) {
      errors.push(["read", e.message]);
    }
  }
}
try {
  const initial = await (await inventory()).json();
  const start = performance.now();
  await Promise.all(Array.from({ length: users }, (_, i) => client(i)));
  const seconds = (performance.now() - start) / 1000;
  const final = await (await inventory()).json();
  await Promise.all(Array.from({ length: users }, reader));
  const changed = await db
    .prepare("SELECT count(*) AS n FROM movements WHERE batch!='opening'")
    .first();
  const reconciled =
    final.stock.every(
      (r, i) =>
        r.units ===
        initial.stock[i].units + (r.sku === "NX-101" ? users * rounds : 0),
    ) &&
    final.stock.length === 24 &&
    final.revision === users * rounds + 1 &&
    changed.n === 3 * users * rounds;
  const result = {
    runtime: process.version,
    environment: "Local HTTP, production Worker bundle, Miniflare D1",
    concurrentClients: users,
    roundsPerClient: rounds,
    recordsPerBatch: 3,
    writeSeconds: +seconds.toFixed(3),
    batchesPerSecond: +(post.length / seconds).toFixed(2),
    post: stats(post),
    warmGet: stats(get),
    hits,
    errors,
    recordedMovements: changed.n,
    reconciled,
  };
  mkdirSync("coverage", { recursive: true });
  writeFileSync(
    "coverage/benchmark.json",
    JSON.stringify(result, null, 2) + "\n",
  );
  console.log(result);
  assert.equal(errors.length, 0);
  assert.ok(reconciled);
  assert.equal(hits, users * reads);
} finally {
  await close();
}
