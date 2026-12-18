import { sql } from "drizzle-orm";
import {
  sqliteTable,
  integer,
  text,
  primaryKey,
  check,
  foreignKey,
  index,
} from "drizzle-orm/sqlite-core";

export const zones = sqliteTable("zones", {
  id: text().primaryKey(),
  name: text().notNull().unique(),
});
export const products = sqliteTable(
  "products",
  {
    sku: text().primaryKey(),
    name: text().notNull().unique(),
    threshold: integer().notNull(),
  },
  (t) => [check("valid_min", sql`${t.threshold} >= 0`)],
);
export const stock = sqliteTable(
  "stock",
  {
    zone: text()
      .notNull()
      .references(() => zones.id),
    sku: text()
      .notNull()
      .references(() => products.sku),
    units: integer().notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.zone, t.sku] }),
    check(
      "stock_bounds",
      sql`typeof(${t.units}) = 'integer' AND ${t.units} BETWEEN 0 AND 999999`,
    ),
  ],
);
export const batches = sqliteTable("batches", {
  revision: integer().primaryKey({ autoIncrement: true }),
  id: text().notNull().unique(),
  created: integer().notNull(),
});
export const movements = sqliteTable(
  "movements",
  {
    batch: text()
      .notNull()
      .references(() => batches.id),
    line: integer().notNull(),
    zone: text().notNull(),
    sku: text().notNull(),
    delta: integer().notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.batch, t.line] }),
    foreignKey({
      columns: [t.zone, t.sku],
      foreignColumns: [stock.zone, stock.sku],
    }),
    check(
      "delta_bounds",
      sql`typeof(${t.delta}) = 'integer' AND abs(${t.delta}) BETWEEN 1 AND 10000`,
    ),
    index("movements_by_stock").on(t.zone, t.sku),
  ],
);
