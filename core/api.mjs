import { products, zones, validBatch } from "./inventory.mjs";

const versionSQL = "SELECT coalesce(max(revision),0) AS revision FROM batches";
const stockSQL = `SELECT s.zone, s.sku, p.name, p.threshold, s.units
  FROM stock s JOIN products p USING(sku) ORDER BY s.zone, s.sku`;
const logSQL = `SELECT b.id AS batch, b.created, m.line, m.zone, m.sku, p.name, m.delta
  FROM batches b JOIN movements m ON b.id=m.batch JOIN products p USING(sku)
  ORDER BY b.revision DESC, m.line LIMIT 100`;

// Only the placeholder count depends on the fixed fixture. No supplied text enters SQL.
function insertSeed(db, table, rows) {
  const tuples = rows
    .map((row) => "(" + row.map(() => "?").join(",") + ")")
    .join(",");
  return db
    .prepare("INSERT OR IGNORE INTO " + table + " VALUES " + tuples)
    .bind(...rows.flat());
}
async function seed(db) {
  const stock = zones.flatMap(([zone], i) =>
    products.map((p) => [zone, p[0], p[i + 3]]),
  );
  await db.batch([
    insertSeed(db, "zones", zones),
    insertSeed(
      db,
      "products",
      products.map((p) => p.slice(0, 3)),
    ),
    insertSeed(db, "stock", stock),
    db
      .prepare("INSERT OR IGNORE INTO batches(id,created) VALUES ('opening',?)")
      .bind(Date.now()),
    db.prepare(`INSERT OR IGNORE INTO movements(batch,line,zone,sku,delta)
      SELECT 'opening', row_number() OVER (ORDER BY zone,sku), zone, sku, units FROM stock`),
  ]);
}

const json = (value, status = 200, headers = {}) =>
  Response.json(value, {
    status,
    headers: {
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      ...headers,
    },
  });
const fail = (status, error) => json({ error }, status);

async function readBody(request) {
  if (Number(request.headers.get("content-length")) > 8192) return;
  const reader = request.body?.getReader();
  if (!reader) return null;
  let size = 0;
  const chunks = [];
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > 8192) {
      await reader.cancel();
      return;
    }
    chunks.push(value);
  }
  try {
    return JSON.parse(await new Blob(chunks).text());
  } catch {
    return null;
  }
}

async function apply(db, { id, records }) {
  const ops = [
    db
      .prepare("INSERT INTO batches(id,created) VALUES (?,?)")
      .bind(id, Date.now()),
  ];
  records.forEach(({ zone, sku, delta }, i) => {
    ops.push(
      db
        .prepare("UPDATE stock SET units=units+? WHERE zone=? AND sku=?")
        .bind(delta, zone, sku),
      db
        .prepare(
          "INSERT INTO movements(batch,line,zone,sku,delta) VALUES (?,?,?,?,?)",
        )
        .bind(id, i + 1, zone, sku, delta),
    );
  });
  try {
    await db.batch(ops);
    return json({ id, applied: records.length, replay: false }, 201);
  } catch (error) {
    // A concurrent retry may already have committed. Verify the exact ordered payload.
    const { results } = await db
      .prepare(
        "SELECT zone,sku,delta FROM movements WHERE batch=? ORDER BY line",
      )
      .bind(id)
      .all();
    if (results.length) {
      const same =
        results.length === records.length &&
        results.every(
          ({ zone, sku, delta }, i) =>
            zone === records[i].zone &&
            sku === records[i].sku &&
            delta === records[i].delta,
        );
      return same
        ? json({ id, applied: 0, replay: true })
        : fail(409, "Batch ID already used for different changes.");
    }
    if (/CHECK constraint failed|stock_bounds/i.test(error.message))
      return fail(
        409,
        "Stock must stay between 0 and 999,999 units. No changes saved.",
      );
    throw error;
  }
}

// One bounded snapshot per Worker isolate. Revalidate against the shared DB on every read.
export function createApi() {
  let cached;
  return async function dispatch(request, db) {
    const path = new URL(request.url).pathname;
    const write = path === "/api/batches";
    if (!write && path !== "/api/inventory" && path !== "/api/health")
      return fail(404, "Unknown endpoint.");
    const method = write ? "POST" : "GET";
    if (request.method !== method)
      return json({ error: "Method not allowed." }, 405, { Allow: method });
    try {
      let body;
      if (write) {
        const origin = request.headers.get("origin");
        if (origin && origin !== new URL(request.url).origin)
          return fail(403, "Cross-origin request denied.");
        if (
          request.headers.get("content-type")?.split(";")[0].trim() !==
          "application/json"
        )
          return fail(415, "Use application/json.");
        body = await readBody(request);
        if (body === undefined) return fail(413, "Batch exceeds 8 KiB.");
        if (!validBatch(body))
          return fail(400, "Use a unique ID and 1–20 valid stock changes.");
      }
      const { revision } = await db.prepare(versionSQL).first();
      if (path === "/api/health") return json({ status: "ok", revision });
      if (!revision) await seed(db);
      if (write) {
        const receipt = await apply(db, body);
        cached = undefined;
        return receipt;
      }
      if (cached && revision && revision === cached.revision)
        return json(cached, 200, { "X-Cache": "HIT" });
      const [version, stock, moves] = await db.batch(
        [versionSQL, stockSQL, logSQL].map((sql) => db.prepare(sql)),
      );
      cached = {
        revision: version.results[0].revision,
        stock: stock.results,
        moves: moves.results,
      };
      return json(cached, 200, { "X-Cache": "MISS" });
    } catch {
      return fail(503, "Inventory unavailable. Retry with the same batch ID.");
    }
  };
}
