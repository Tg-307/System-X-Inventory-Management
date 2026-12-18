export const zones = [
  ["A", "North Hub"],
  ["B", "East Depot"],
  ["C", "West Station"],
];
export const products = [
  ["NX-101", "Network switch", 40, 284, 191, 336],
  ["NX-102", "Wi-Fi access point", 25, 18, 128, 41],
  ["NX-103", "Rack server", 12, 64, 34, 8],
  ["NX-104", "Ethernet cable", 100, 680, 450, 782],
  ["NX-105", "Power supply", 30, 89, 23, 135],
  ["NX-106", "SSD drive", 45, 36, 164, 32],
  ["NX-107", "Cooling fan", 35, 117, 80, 164],
  ["NX-108", "Fiber module", 50, 160, 225, 284],
];

export function validBatch(body) {
  return (
    !!body &&
    typeof body.id === "string" &&
    /^[a-zA-Z0-9][a-zA-Z0-9_-]{7,63}$/.test(body.id) &&
    Object.keys(body).length === 2 &&
    Array.isArray(body.records) &&
    body.records.length >= 1 &&
    body.records.length <= 20 &&
    body.records.every(
      (r) =>
        r &&
        Object.keys(r).length === 3 &&
        zones.some((z) => z[0] === r.zone) &&
        products.some((p) => p[0] === r.sku) &&
        Number.isInteger(r.delta) &&
        r.delta !== 0 &&
        Math.abs(r.delta) <= 10000,
    )
  );
}

export function matches(row, zone, text) {
  return (
    (!zone || row.zone === zone) &&
    [row.name, row.sku, row.batch]
      .join(" ")
      .toLowerCase()
      .includes(text.trim().toLowerCase())
  );
}

export function summarize(rows) {
  return zones.map(([id, name]) => {
    const subset = rows.filter((r) => r.zone === id);
    return {
      id,
      name,
      units: subset.reduce((sum, r) => sum + r.units, 0),
      low: subset.filter((r) => r.units <= r.threshold).length,
    };
  });
}
