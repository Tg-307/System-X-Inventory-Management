import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { sandbox } from "./database.mjs";
import { createApi } from "../core/api.mjs";
import { validBatch, summarize, matches } from "../core/inventory.mjs";

let fixture, db;
const api = createApi();
const url = "https://example.test/api/";
const record = { zone: "A", sku: "NX-101", delta: 5 };
const payload = { id: "demo0001", records: [record] };
const get = (path = "inventory", route = api) =>
  route(new Request(url + path), db);
const post = (body, headers = {}, route = api) =>
  route(
    new Request(url + "batches", {
      method: "POST",
      headers: { "content-type": "application/json", ...headers },
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
    db,
  );
before(async () => {
  fixture = await sandbox();
  db = fixture.db;
});
after(async () => {
  await fixture.close();
});

test("schema enforces foreign keys and stock limits", async () => {
  assert.equal(
    (await db.prepare("PRAGMA foreign_keys").first()).foreign_keys,
    1,
  );
  await assert.rejects(
    db.prepare("INSERT INTO stock VALUES ('D','unknown',1)").run(),
    /FOREIGN KEY/,
  );
  assert.deepEqual(
    (await db.prepare("PRAGMA foreign_key_check").all()).results,
    [],
  );
});
test("ready probe, unknown paths and wrong methods", async () => {
  assert.equal((await (await get("health")).json()).revision, 0);
  assert.equal((await get("missing")).status, 404);
  assert.equal((await get("batches")).status, 405);
});
test("write can initialize an empty deployment", async () => {
  const r = await post(payload, { origin: "https://example.test" });
  assert.equal(r.status, 201);
  assert.equal((await r.json()).applied, 1);
});
test("read-through cache, initial counts and UI filters", async () => {
  const a = await get(),
    b = await get();
  assert.equal(a.headers.get("x-cache"), "MISS");
  assert.equal(b.headers.get("x-cache"), "HIT");
  const { stock, moves } = await a.json();
  assert.equal(stock.length, 24);
  assert.equal(moves.length, 25);
  assert.deepEqual(
    summarize(stock).map((z) => [z.units, z.low]),
    [
      [1453, 2],
      [1295, 1],
      [1782, 2],
    ],
  );
  assert.ok(matches(stock[0], "A", " SwitCH "));
  assert.ok(matches(moves[0], "", "Demo00"));
  assert.ok(!matches(stock[0], "B", ""));
});
test("idempotency preserves exactly one change and rejects a reused key with a new meaning", async () => {
  assert.deepEqual(await (await post(payload)).json(), {
    id: payload.id,
    applied: 0,
    replay: true,
  });
  for (const patch of [{ sku: "NX-102" }, { zone: "B" }, { delta: 1 }])
    assert.equal(
      (await post({ ...payload, records: [{ ...record, ...patch }] })).status,
      409,
    );
  assert.equal(
    (await post({ ...payload, records: [record, record] })).status,
    409,
  );
});
test("later underflow rolls back earlier updates and audit rows", async () => {
  const before = await (await get()).json();
  const res = await post({
    id: "rollback",
    records: [record, { ...record, delta: -9999 }],
  });
  assert.equal(res.status, 409);
  assert.deepEqual(await (await get("inventory", createApi())).json(), before);
});
test("a different isolate invalidates the previous snapshot through the revision", async () => {
  await get();
  assert.equal(
    (await post({ ...payload, id: "newwrite" }, {}, createApi())).status,
    201,
  );
  const r = await get();
  assert.equal(r.headers.get("x-cache"), "MISS");
  assert.equal((await r.json()).stock[0].units, 294);
});
test("simultaneous retries commit once", async () => {
  const statuses = await Promise.all(
    Array.from(
      { length: 8 },
      async () => (await post({ ...payload, id: "parallel" })).status,
    ),
  );
  assert.deepEqual(statuses.sort(), [200, 200, 200, 200, 200, 200, 200, 201]);
  assert.equal((await (await get()).json()).stock[0].units, 299);
});
test("zero, non-integers, fabricated product and zone IDs and unrecognized fields are rejected", () => {
  for (const r of [
    null,
    {},
    { ...record, extra: 1 },
    { ...record, sku: "unknown" },
    { ...record, zone: "D" },
    ...[0, 1.5, 10001, -10001, "2"].map((delta) => ({ ...record, delta })),
  ])
    assert.equal(validBatch({ ...payload, records: [r] }), false);
  for (const p of [
    null,
    {},
    { ...payload, extra: true },
    { ...payload, records: 1 },
    { ...payload, records: [] },
    { ...payload, records: Array(21).fill(record) },
  ])
    assert.equal(validBatch(p), false);
  assert.ok(
    validBatch({
      ...payload,
      records: Array(20).fill({ ...record, delta: -10000 }),
    }),
  );
});
test("invalid text, missing JSON, cross-origin, media and byte limits", async () => {
  for (const bad of [
    "{",
    undefined,
    { ...payload, id: "invalid'id" },
    { ...payload, records: [{ ...record, zone: "A' OR '1" }] },
  ])
    assert.equal((await post(bad)).status, 400);
  assert.equal(
    (await post(payload, { origin: "https://other.test" })).status,
    403,
  );
  assert.equal(
    (await post(payload, { "content-type": "text/plain" })).status,
    415,
  );
  assert.equal((await post(payload, { "content-length": "8193" })).status, 413);
  assert.equal((await post(" ".repeat(8200))).status, 413);
});
test("unexpected database errors stay private", async () => {
  const broken = {
    prepare: db.prepare.bind(db),
    batch: async () => {
      throw Error("sensitive detail");
    },
  };
  const res = await api(
    new Request(url + "batches", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ ...payload, id: "notfound" }),
    }),
    broken,
  );
  assert.equal(res.status, 503);
  assert.doesNotMatch(await res.text(), /sensitive/);
});
test("every Drizzle column matches the installed SQL migration", async () => {
  const declarations = await import("../db/schema.ts");
  const { getTableColumns, getTableName } = await import("drizzle-orm");
  const { getTableConfig } = await import("drizzle-orm/sqlite-core");
  for (const table of Object.values(declarations)) {
    const name = getTableName(table);
    const config = getTableConfig(table);
    const foreign = (
      await db.prepare("PRAGMA foreign_key_list(" + name + ")").all()
    ).results;
    const expected = config.foreignKeys.flatMap((key) => {
      const { columns, foreignTable, foreignColumns } = key.reference();
      return columns.map((col, i) =>
        [col.name, getTableName(foreignTable), foreignColumns[i].name].join(
          "/",
        ),
      );
    });
    assert.deepEqual(
      foreign.map((row) => [row.from, row.table, row.to].join("/")).sort(),
      expected.sort(),
    );
    const ddl = await db
      .prepare("SELECT sql FROM sqlite_master WHERE name=?")
      .bind(name)
      .first();
    for (const constraint of config.checks)
      assert.ok(ddl.sql.includes(constraint.name));
    const result = await db.prepare("PRAGMA table_info(" + name + ")").all();
    assert.deepEqual(
      result.results.map((c) => [
        c.name,
        c.type.toLowerCase(),
        Boolean(c.notnull),
      ]),
      Object.values(getTableColumns(table)).map((c) => [
        c.name,
        c.getSQLType().toLowerCase(),
        c.notNull,
      ]),
    );
  }
});
test("the framework adapter binds both request methods to the sandbox", async () => {
  const { registerHooks } = await import("node:module");
  const hook = registerHooks({
    resolve(spec, context, next) {
      if (spec === "cloudflare:workers")
        return {
          shortCircuit: true,
          url: "data:text/javascript,export const env = {}",
        };
      return next(spec, context);
    },
  });
  try {
    const { env } = await import("cloudflare:workers");
    env.DB = db;
    const route = await import("../app/api/[action]/route.ts");
    const r = await route.GET(new Request(url + "health"));
    assert.equal(r.status, 200);
    assert.equal(route.GET, route.POST);
  } finally {
    hook.deregister();
  }
});
