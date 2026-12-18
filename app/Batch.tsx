import { useRef, useState, useEffect } from "react";
import { X, Plus, Trash2 } from "lucide-react";
import { products, zones, validBatch } from "../core/inventory.mjs";

export type Item = {
  zone: string;
  sku: string;
  name: string;
  units: number;
  threshold: number;
};
export type Change = { zone: string; sku: string; delta: number };
type Props = {
  initial: Change;
  stock: Item[];
  close: () => void;
  saved: (message: string) => void;
};

export function Batch({ initial, stock, close, saved }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [records, setRecords] = useState([initial]);
  const [id] = useState(() => crypto.randomUUID());
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [uncertain, setUncertain] = useState(false);
  useEffect(() => {
    dialog.current?.showModal();
  }, []);
  const projections = records.map((r, i) => {
    const current = stock.find(
      (s) => s.sku === r.sku && s.zone === r.zone,
    )!.units;
    const total = records
      .slice(0, i + 1)
      .reduce(
        (n, item) =>
          item.zone === r.zone && item.sku === r.sku ? n + item.delta : n,
        current,
      );
    return { current: total - r.delta, total };
  });
  function edit(index: number, patch: Partial<Change>) {
    setMessage("");
    setRecords(records.map((r, i) => (i === index ? { ...r, ...patch } : r)));
  }
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    if (!validBatch({ id, records }))
      return setMessage(
        "Enter a whole change from −10,000 to 10,000, excluding zero.",
      );
    if (!uncertain && projections.some((p) => p.total < 0 || p.total > 999999))
      return setMessage(
        "One or more changes would put inventory outside the allowed range.",
      );
    setBusy(true);
    try {
      const response = await fetch("/api/batches", {
        method: "POST",
        signal: AbortSignal.timeout(15000),
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, records }),
      });
      const result = (await response.json()) as {
        error: string;
        replay: boolean;
      };
      if (response.status >= 500) throw Error();
      if (!response.ok) {
        setMessage(result.error);
        setUncertain(false);
        return;
      }
      saved(
        result.replay
          ? "Batch already recorded."
          : `Saved ${records.length} stock change${records.length === 1 ? "" : "s"}.`,
      );
    } catch {
      setUncertain(true);
      setMessage(
        "Could not confirm this batch. Retry here with the same ID, or check Movements before making another change.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <dialog
      ref={dialog}
      aria-labelledby="batch-heading"
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) close();
      }}
    >
      <form onSubmit={submit}>
        <div className="row">
          <h2 id="batch-heading">New batch</h2>
          <button
            type="button"
            className="icon"
            aria-label="Close"
            disabled={busy}
            onClick={close}
          >
            <X />
          </button>
        </div>
        <p>
          Enter a positive number to receive units or a negative number to issue
          them.
        </p>
        <div className="lines">
          {records.map((r, i) => (
            <fieldset key={i} disabled={busy || uncertain}>
              <legend>Change {i + 1}</legend>
              <div className="fields">
                <label>
                  Zone
                  <select
                    value={r.zone}
                    onChange={(e) => edit(i, { zone: e.target.value })}
                  >
                    {zones.map(([z, n]) => (
                      <option key={z} value={z}>
                        Zone {z} · {n}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Item
                  <select
                    value={r.sku}
                    onChange={(e) => edit(i, { sku: e.target.value })}
                  >
                    {products.map(([sku, n]) => (
                      <option key={sku} value={sku}>
                        {n}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Unit change
                  <input
                    type="number"
                    required
                    step="1"
                    min="-10000"
                    max="10000"
                    value={Number.isNaN(r.delta) ? "" : r.delta}
                    onChange={(e) => edit(i, { delta: e.target.valueAsNumber })}
                  />
                </label>
              </div>
              <div className="row">
                <span className="hint">
                  On hand {projections[i].current} · After change{" "}
                  {Number.isNaN(projections[i].total)
                    ? "—"
                    : projections[i].total}
                </span>
                {records.length > 1 && (
                  <button
                    type="button"
                    className="icon"
                    aria-label={`Remove change ${i + 1}`}
                    onClick={() => {
                      setMessage("");
                      setRecords(records.filter((_, k) => i !== k));
                    }}
                  >
                    <Trash2 />
                  </button>
                )}
              </div>
            </fieldset>
          ))}
        </div>
        <button
          className="link"
          type="button"
          disabled={busy || uncertain || records.length >= 20}
          onClick={() => {
            setRecords([...records, { ...initial }]);
            setMessage("");
            requestAnimationFrame(() =>
              (
                dialog.current?.querySelector(
                  "fieldset:last-child select",
                ) as HTMLSelectElement | null
              )?.focus(),
            );
          }}
        >
          <Plus />
          Add change
        </button>
        {message && <p role="alert">{message}</p>}
        <div className="actions">
          <button type="button" disabled={busy} onClick={close}>
            Cancel
          </button>
          <button className="primary" disabled={busy}>
            {busy ? "Saving…" : uncertain ? "Retry batch" : "Apply batch"}
          </button>
        </div>
      </form>
    </dialog>
  );
}
