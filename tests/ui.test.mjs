import { test, after, before } from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
import { createElement, act } from "react";
import { products, zones } from "../core/inventory.mjs";
import Layout from "../coverage/layout.mjs";

const dom = new JSDOM('<div id="app"></div>', {
  url: "https://example.test",
  pretendToBeVisual: true,
});
const { window } = dom;
const { document, Event } = window;
globalThis.window = window;
globalThis.document = document;
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
globalThis.requestAnimationFrame = (callback) => queueMicrotask(callback);
window.HTMLDialogElement.prototype.showModal = function () {
  this.open = true;
};
let downloaded,
  root,
  mode = "normal",
  last,
  attempt = 0;
window.HTMLAnchorElement.prototype.click = function () {
  downloaded = this.download;
};
const stock = zones.flatMap(([zone], i) =>
  products.map(([sku, name, threshold, ...units]) => ({
    sku,
    name,
    threshold,
    zone,
    units: units[i],
  })),
);
const moves = [1, -1].map((delta, i) => ({
  zone: stock[i].zone,
  sku: stock[i].sku,
  name: stock[i].name,
  delta,
  created: 1,
  line: i + 1,
  batch: "test0001",
}));
const $ = (selector) => document.querySelector(selector);
const button = (label) =>
  [...document.querySelectorAll("button")].find(
    (el) => el.textContent.trim() === label,
  );
const click = async (el) =>
  act(async () => {
    assert.ok(el);
    el.click();
  });
const set = async (el, v) =>
  act(async () => {
    Object.getOwnPropertyDescriptor(
      Object.getPrototypeOf(el),
      "value",
    ).set.call(el, v);
    el.dispatchEvent(
      new Event(el.tagName === "SELECT" ? "change" : "input", {
        bubbles: true,
      }),
    );
  });
const text = () => document.body.textContent;
before(async () => {
  const { createRoot } = await import("react-dom/client");
  const { default: Home } = await import("../coverage/page.mjs");
  globalThis.fetch = async (path, opts) => {
    if (path === "/api/inventory") {
      if (mode === "offline") return new Response("", { status: 503 });
      return Response.json({ stock, moves, revision: 1 });
    }
    assert.equal(path, "/api/batches");
    last = JSON.parse(opts.body);
    attempt++;
    if (mode === "uncertain") return Response.json({}, { status: 503 });
    if (mode === "conflict")
      return Response.json({ error: "Conflict" }, { status: 409 });
    return Response.json({ replay: mode === "replay" });
  };
  root = createRoot($("#app"));
  await act(async () => root.render(createElement(Home)));
});
after(async () => {
  await act(async () => root.unmount());
  window.close();
});
test("React layout, totals, pagination and sorting", async () => {
  assert.equal(Layout({ children: "Home" }).props.lang, "en");
  assert.match(text(), /4,525 units/);
  await click($('[aria-label="Next page"]'));
  assert.match(text(), /Page 2/);
  await click($('[aria-label="Previous page"]'));
  await click(button("On hand"));
  assert.equal($(".number").textContent, "8");
  await click(button("On hand"));
  assert.equal($(".number").textContent, "782");
});
test("zone, status, search, clear filters and export", async () => {
  await click($(".card.B"));
  assert.match(text(), /East Depot/);
  await set($(".filter select"), "low");
  assert.equal($(".count").textContent, "1");
  await click(button("Show all zones"));
  assert.equal($(".count").textContent, "5");
  await click($(".card.A"));
  await click($(".card.A"));
  await set($("input"), "missing");
  await click(button("Clear filters"));
  await click($('[aria-label="Export filtered CSV"]'));
  assert.equal(downloaded, "inventory.csv");
});
test("modal handles invalid quantities, add/remove and transactional edits", async () => {
  await click($(".adjust"));
  await set($("dialog input"), "");
  await set($("dialog input"), "0");
  await click(button("Apply batch"));
  assert.match(text(), /whole change/);
  await set($("dialog input"), "-400");
  await click(button("Apply batch"));
  assert.match(text(), /outside/);
  await set($("dialog input"), "-2");
  await set($("dialog select"), "C");
  await set($("dialog label:nth-child(2) select"), "NX-102");
  await click(button("Add change"));
  await click($('[aria-label="Remove change 2"]'));
  await click(button("Add change"));
  await set($("fieldset:last-child input"), "4");
  mode = "conflict";
  await click(button("Apply batch"));
  assert.match(text(), /Conflict/);
  mode = "normal";
  await click(button("Apply batch"));
  assert.match(text(), /Saved 2/);
  assert.deepEqual(last.records[0], { zone: "C", sku: "NX-102", delta: -2 });
});
test("retry after uncertainty reuses the original batch ID", async () => {
  await click(button("New batch"));
  mode = "uncertain";
  await click(button("Apply batch"));
  const id = last.id;
  assert.ok($("fieldset").disabled);
  mode = "replay";
  await click(button("Retry batch"));
  assert.equal(last.id, id);
  assert.match(text(), /already recorded/);
  assert.equal(attempt, 4);
});
test("dialog cancellation, single line and reconnect", async () => {
  await click(button("New batch"));
  await click(button("Cancel"));
  await click(button("New batch"));
  await click($('[aria-label="Close"]'));
  await click(button("New batch"));
  await act(async () => {
    $("dialog").dispatchEvent(new Event("cancel", { cancelable: true }));
  });
  assert.equal($("dialog"), null);
  await click($(".card.B"));
  await click(button("New batch"));
  mode = "normal";
  await click(button("Apply batch"));
  assert.match(text(), /Saved 1 stock change\./);
  mode = "offline";
  await click($(".refresh"));
  assert.ok(button("New batch").disabled);
  mode = "normal";
  await click($(".refresh"));
  assert.match(text(), /refreshed/);
});
test("movement direction, CSV export and return to stock", async () => {
  await click(button("Movements"));
  assert.match(text(), /Movement log/);
  await set($(".filter select"), "out");
  assert.equal($(".count").textContent, "1");
  await click($('[aria-label="Export filtered CSV"]'));
  assert.equal(downloaded, "movements.csv");
  await click(button("Inventory"));
  assert.equal($(".count").textContent, "24");
});
test("a late response cannot overwrite a newer refresh", async () => {
  const original = globalThis.fetch;
  let deliver;
  globalThis.fetch = () =>
    new Promise((resolve) => {
      deliver = resolve;
    });
  await click($(".refresh"));
  globalThis.fetch = original;
  await act(async () => {
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await act(async () =>
    deliver(Response.json({ stock: [], moves: [], revision: 0 })),
  );
  assert.equal($(".count").textContent, "24");
});
test("a transient success message clears automatically", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  await click($(".adjust"));
  await click(button("Apply batch"));
  assert.ok($(".toast"));
  await act(async () => t.mock.timers.tick(4300));
  assert.equal($(".toast"), null);
  t.mock.timers.reset();
});
test("an outstanding write ignores a second submission", async () => {
  const original = globalThis.fetch;
  let respond,
    posts = 0;
  globalThis.fetch = (path, options) => {
    if (path === "/api/inventory") return original(path, options);
    posts++;
    return new Promise((resolve) => {
      respond = resolve;
    });
  };
  await click(button("New batch"));
  await click(button("Apply batch"));
  await act(async () => {
    $("form").dispatchEvent(
      new Event("submit", { cancelable: true, bubbles: true }),
    );
  });
  assert.equal(posts, 1);
  await act(async () => respond(Response.json({ replay: false })));
  globalThis.fetch = original;
});
test("first load offline, then recovery with healthy stock", async () => {
  const { default: Home } = await import("../coverage/page.mjs");
  mode = "offline";
  await act(async () => root.render(createElement(Home, { key: "new" })));
  assert.match(text(), /Check your connection/);
  mode = "normal";
  globalThis.fetch = async () =>
    Response.json({
      stock: stock.map((r) => ({ ...r, units: 250 })),
      moves,
      revision: 2,
    });
  await click($(".refresh"));
  assert.match(text(), /All items stocked/);
});
