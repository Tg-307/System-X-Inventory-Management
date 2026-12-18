"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  Boxes,
  History,
  Plus,
  RefreshCw,
  Search,
  Server,
  Router,
  Wifi,
  Cable,
  PlugZap,
  HardDrive,
  Fan,
  Cpu,
  ChevronsUpDown,
  ChevronLeft,
  ChevronRight,
  FlaskConical,
  Download,
  SlidersHorizontal,
  TriangleAlert,
  CircleCheck,
} from "lucide-react";
import { zones, matches, summarize } from "../core/inventory.mjs";
import { Facility } from "./Facility";
import { Batch, type Change, type Item } from "./Batch";

type Move = Change & {
  batch: string;
  created: number;
  line: number;
  name: string;
};
type Snapshot = { stock: Item[]; moves: Move[]; revision: number };
const icons = [Router, Wifi, Server, Cable, PlugZap, HardDrive, Fan, Cpu];
const fmt = (value: number) => value.toLocaleString("en-US");
const zoneName = (id: string) => zones.find(([z]) => z === id)![1];

export function exportRows(rows: (Move | Item)[], activity: boolean) {
  const columns = activity
    ? ["Batch", "Line", "Time (UTC)", "SKU", "Item", "Zone", "Unit change"]
    : ["SKU", "Item", "Zone", "On hand", "Reorder level"];
  const data = rows.map((r) =>
    "batch" in r
      ? [
          r.batch,
          r.line,
          new Date(r.created).toISOString(),
          r.sku,
          r.name,
          r.zone,
          r.delta,
        ]
      : [r.sku, r.name, r.zone, r.units, r.threshold],
  );
  const url = URL.createObjectURL(
    new Blob([[columns, ...data].map((row) => row.join(",")).join("\r\n")], {
      type: "text/csv",
    }),
  );
  const link = document.createElement("a");
  link.download = activity ? "movements.csv" : "inventory.csv";
  link.href = url;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export default function Home() {
  const [data, setData] = useState<Snapshot>({
    stock: [],
    moves: [],
    revision: 0,
  });
  const [activity, setActivity] = useState(false);
  const [zone, setZone] = useState("");
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(0);
  const [sort, setSort] = useState(0);
  const [draft, setDraft] = useState<Change | null>(null);
  const [notice, setNotice] = useState("");
  const [offline, setOffline] = useState(false);
  const [busy, setBusy] = useState(false);
  const seq = useRef(0);
  const sync = useCallback(async (explicit = false) => {
    const index = ++seq.current;
    if (explicit) setBusy(true);
    try {
      const res = await fetch("/api/inventory", {
        signal: AbortSignal.timeout(12000),
      });
      if (!res.ok) throw Error();
      const next = (await res.json()) as Snapshot;
      if (index === seq.current) {
        setData(next);
        setOffline(false);
        if (explicit) setNotice("Inventory refreshed.");
      }
    } catch {
      if (index === seq.current) setOffline(true);
    } finally {
      if (index === seq.current) setBusy(false);
    }
  }, []);
  useEffect(() => {
    const refresh = () => {
      if (!document.hidden) void sync();
    };
    refresh();
    const timer = setInterval(refresh, 15000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [sync]);
  useEffect(() => {
    if (notice) {
      const timeout = setTimeout(() => setNotice(""), 4200);
      return () => clearTimeout(timeout);
    }
  }, [notice]);
  const filtered = (activity ? data.moves : data.stock).filter(
    (r) =>
      matches(r, zone, query) &&
      (!status ||
        ("units" in r
          ? r.units <= r.threshold
            ? "low"
            : "ok"
          : r.delta > 0
            ? "in"
            : "out") === status),
  );
  if (sort && !activity)
    filtered.sort((a, b) => sort * ((a as Item).units - (b as Item).units));
  const pages = Math.ceil(filtered.length / 8);
  const current = Math.max(0, Math.min(page, pages - 1));
  const start = current * 8;
  const clear = () => {
    setStatus("");
    setQuery("");
    setZone("");
    setPage(0);
    setSort(0);
  };
  const ready = data.revision !== 0;
  return (
    <>
      <a className="skip" href="#list">
        Skip to records
      </a>
      <header>
        <div className="wrap nav">
          <div className="brand">
            <svg width="33" height="33" viewBox="0 0 40 40" aria-hidden="true">
              <rect width="40" height="40" rx="10" fill="#6259f5" />
              <path
                fill="white"
                d="M5 8h9l20 24h-9zm20 0h9l-9 10-4-5zM5 32l10-11 4 5-5 6z"
              />
            </svg>
            System X
          </div>
          <nav aria-label="Workspace">
            {["Inventory", "Movements"].map((label, i) => (
              <button
                key={label}
                aria-current={activity === !!i ? "page" : undefined}
                onClick={() => {
                  clear();
                  setActivity(!!i);
                }}
              >
                {i ? <History /> : <Boxes />}
                {label}
              </button>
            ))}
          </nav>
          <span className="sandbox">
            <FlaskConical />
            Sandbox
          </span>
        </div>
      </header>
      <main className="wrap">
        <div className="top row">
          <div>
            <h1>{activity ? "Stock movements" : "Inventory overview"}</h1>
            <div className="sub">
              {activity
                ? "Latest 100 changes across all zones"
                : ready
                  ? `${fmt(data.stock.reduce((n, r) => n + r.units, 0))} units across 3 zones`
                  : "Loading inventory…"}
              <span className={offline ? "offline" : "online"}>
                {offline ? "Offline" : ready ? "Live" : "Connecting"}
              </span>
            </div>
          </div>
          <div className="tools">
            <button
              aria-label="Refresh inventory"
              title="Refresh inventory"
              className="refresh"
              disabled={busy}
              onClick={() => sync(true)}
            >
              <RefreshCw className={busy ? "spin" : ""} />
            </button>
            <button
              className="primary"
              disabled={!ready || offline}
              onClick={() =>
                setDraft({ zone: zone || "A", sku: "NX-101", delta: 1 })
              }
            >
              <Plus />
              New batch
            </button>
          </div>
        </div>
        {offline && (
          <p role="alert">
            Unable to sync. {ready ? "Showing the last saved snapshot." : ""}{" "}
            Use Refresh to reconnect.
          </p>
        )}
        <section className="cards" aria-label="Filter by zone">
          {summarize(data.stock).map((z) => (
            <button
              key={z.id}
              className={"card " + z.id}
              aria-pressed={zone === z.id}
              onClick={() => {
                setZone(zone === z.id ? "" : z.id);
                setPage(0);
              }}
            >
              <span className="zone-title">
                <span className="zone-tag">Zone {z.id}</span>
                {z.name}
              </span>
              <span className="total">
                {ready ? fmt(z.units) : "—"} <small>units</small>
              </span>
              <span className={z.low ? "alert" : "good"}>
                {z.low ? <TriangleAlert /> : <CircleCheck />}
                {!ready
                  ? "Loading"
                  : z.low
                    ? `${z.low} low stock item${z.low === 1 ? "" : "s"}`
                    : "All items stocked"}
              </span>
              <Facility zone={z.id} />
            </button>
          ))}
        </section>
        <section className="panel" id="list" aria-labelledby="table-title">
          <div className="bar">
            <h2 id="table-title">
              {activity ? "Movement log" : "Stock levels"}
              <span className="count">{filtered.length}</span>
            </h2>
            <div className="filters">
              <label className="search">
                <Search />
                <input
                  type="search"
                  aria-label="Search items"
                  placeholder={
                    activity ? "Item, SKU or batch" : "Search item or SKU"
                  }
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setPage(0);
                  }}
                />
              </label>
              <label className="filter">
                <SlidersHorizontal />
                <select
                  aria-label="Filter status"
                  value={status}
                  onChange={(e) => {
                    setStatus(e.target.value);
                    setPage(0);
                  }}
                >
                  <option value="">
                    {activity ? "All changes" : "All statuses"}
                  </option>
                  {activity ? (
                    <>
                      <option value="in">Received</option>
                      <option value="out">Issued</option>
                    </>
                  ) : (
                    <>
                      <option value="ok">In stock</option>
                      <option value="low">Low stock</option>
                    </>
                  )}
                </select>
              </label>
              <button
                disabled={!filtered.length}
                onClick={() => exportRows(filtered, activity)}
                title="Export filtered CSV"
                aria-label="Export filtered CSV"
              >
                <Download />
              </button>
            </div>
          </div>
          {zone && (
            <div className="selected">
              Zone {zone} · {zoneName(zone)}{" "}
              <button
                className="link"
                onClick={() => {
                  setZone("");
                  setPage(0);
                }}
              >
                Show all zones
              </button>
            </div>
          )}
          <table className={activity ? "movement" : ""}>
            <thead>
              <tr>
                <th>Item</th>
                <th>Zone</th>
                {activity ? (
                  <>
                    <th>Unit change</th>
                    <th>Batch ID</th>
                    <th>Time (local)</th>
                  </>
                ) : (
                  <>
                    <th
                      aria-sort={
                        sort === 1
                          ? "ascending"
                          : sort === -1
                            ? "descending"
                            : "none"
                      }
                    >
                      <button
                        className="sort"
                        onClick={() => {
                          setSort(sort === 1 ? -1 : 1);
                          setPage(0);
                        }}
                      >
                        On hand
                        <ChevronsUpDown />
                      </button>
                    </th>
                    <th>Reorder level</th>
                    <th>Status</th>
                    <th>
                      <span className="sr">Actions</span>
                    </th>
                  </>
                )}
              </tr>
            </thead>
            <tbody>
              {filtered.slice(start, start + 8).map((r) => {
                const Icon = icons[Number(r.sku.slice(-1)) - 1];
                return (
                  <tr
                    key={"batch" in r ? r.batch + ":" + r.line : r.zone + r.sku}
                  >
                    <td>
                      <div className="item">
                        <span className="itemicon">
                          <Icon />
                        </span>
                        <div>
                          {r.name}
                          <small>{r.sku}</small>
                        </div>
                      </div>
                    </td>
                    <td>
                      <span className={"zonecell " + r.zone}>
                        <i />
                        Zone {r.zone}
                      </span>
                    </td>
                    {"batch" in r ? (
                      <>
                        <td className={r.delta > 0 ? "good" : "alert"}>
                          {r.delta > 0 ? "+" : ""}
                          {fmt(r.delta)}
                        </td>
                        <td className="code">{r.batch}</td>
                        <td>
                          {new Date(r.created).toLocaleString("en-GB", {
                            day: "numeric",
                            month: "short",
                            hour: "2-digit",
                            minute: "2-digit",
                            second: "2-digit",
                          })}
                        </td>
                      </>
                    ) : (
                      <>
                        <td className="number">{fmt(r.units)}</td>
                        <td className="level">{fmt(r.threshold)}</td>
                        <td>
                          <span
                            className={
                              "badge " +
                              (r.units <= r.threshold ? "alert" : "good")
                            }
                          >
                            <i />
                            {r.units <= r.threshold ? "Low stock" : "In stock"}
                          </span>
                        </td>
                        <td>
                          <button
                            className="link adjust"
                            disabled={offline}
                            aria-label={`Adjust ${r.name} in zone ${r.zone}`}
                            onClick={() =>
                              setDraft({ zone: r.zone, sku: r.sku, delta: 1 })
                            }
                          >
                            Adjust
                          </button>
                        </td>
                      </>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
          {!filtered.length && (
            <div className="empty">
              {ready ? (
                <>
                  No matching records.
                  <button className="link" onClick={clear}>
                    Clear filters
                  </button>
                </>
              ) : offline ? (
                "Check your connection."
              ) : (
                "Loading records…"
              )}
            </div>
          )}
          {!!filtered.length && (
            <div className="row pager">
              <span>
                {start + 1}–{Math.min(start + 8, filtered.length)} of{" "}
                {filtered.length} records
              </span>
              <div className="tools">
                <button
                  aria-label="Previous page"
                  disabled={!current}
                  onClick={() => setPage(current - 1)}
                >
                  <ChevronLeft />
                </button>
                Page {current + 1} of {pages}
                <button
                  aria-label="Next page"
                  disabled={current + 1 >= pages}
                  onClick={() => setPage(current + 1)}
                >
                  <ChevronRight />
                </button>
              </div>
            </div>
          )}
        </section>
        <footer>Simulated inventory · Auto-refresh every 15 seconds</footer>
        <div role="status" className={notice ? "toast" : ""}>
          {notice}
        </div>
        {draft && (
          <Batch
            initial={draft}
            stock={data.stock}
            close={() => setDraft(null)}
            saved={(msg) => {
              setDraft(null);
              setNotice(msg);
              void sync();
            }}
          />
        )}
      </main>
    </>
  );
}
