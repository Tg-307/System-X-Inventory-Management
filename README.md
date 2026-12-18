# System X | Inventory operations

A private demonstration of automated stock updates across **North Hub (A), East Depot (B) and West Station (C)**. Eight fictional infrastructure products have 24 zone balances, 4,525 opening units and five initial low-stock positions. The application uses synthetic records only. No connection to real branches, customer accounts or production inventory is required.

**Review materials** · [Executive summary](Executive_Summary.md) · [Deployment pipeline](DEPLOYMENT.md) · [Test report](evidence/tests.txt) · [Local benchmark](evidence/benchmark.json)

## Run on Windows, macOS or Linux

Use Node.js 24 LTS with npm, a recent browser and an internet connection for the initial dependency install. Extract the entire archive first. Open a terminal in the folder containing package.json. On Windows, Command Prompt also works if PowerShell blocks npm scripts.

```sh
npm ci
npm run build
npm run db:init
npm start
```

Open the loopback URL printed by Wrangler, normally http://127.0.0.1:8787. Leave the terminal running. Press Ctrl+C to stop. Run `npm start` again to reuse local inventory. The build must precede database initialization. Repeating the initialization preserves existing tables. No cloud login, API key, external database or manual import is needed for local review. For development after initialization, use `npm run dev`.

## Five-minute walkthrough

1. Confirm the three zone cards and select **Low stock**. The five initial rows are at or below their reorder levels.
2. Select **North Hub**. Click **Adjust** on Wi-Fi access point. Enter **7**. Its projected quantity increases from 18 to 25, still at the reorder level.
3. Choose **Add change** and set the same product in Zone B to **−7**. Apply the batch. Total stock stays constant. Open **Movements** to see two lines with the same batch ID.
4. Try to issue more stock than a zone holds. The editor blocks the change. Automated tests separately verify server rollback even when the first line was valid.
5. Search by name, SKU or movement ID. Export the filtered rows to CSV. The movement view is limited to the latest 100 lines, including opening balances. The database retains older lines.
6. Open a second tab. Make a change and return to the first. The dashboard refreshes when visible and polls every 15 seconds.

## Run verification

```sh
npm run verify
```

This runs TypeScript validation, ESLint, the production build, automated tests and a loopback concurrency benchmark. It creates fresh, disposable D1 databases independent of your review data. After building, use `npm test` or `npm run benchmark` individually. New reports appear under `coverage/` and leave the submitted run under `evidence/` unchanged. See the pipeline guide for coverage scope and interpretation.

## Architecture

| Layer | Implementation | Responsibility |
| --- | --- | --- |
| Browser | React 19, TypeScript, responsive CSS | Keyboard-accessible filters, labelled batch dialog, quantity previews, status messages, table and exports |
| HTTP | Vinext on a Cloudflare Worker, app/api/[action]/route.ts | Route GET and POST to one inventory service |
| Service | core/api.mjs and core/inventory.mjs | Bound queries, input validation, transactional writes, safe retry handling and cache checks |
| Storage | Drizzle schema, D1 relational database | Constraints, unique keys, audit history and persistent balances |
| Verification | Node test runner, jsdom and Miniflare | Exercise UI controls, service, migrations and compiled HTTP routes |

The stock primary key pairs a zone and SKU. Products hold one reorder level per SKU. A batch has a unique client ID and increasing revision. A movement references its batch and stock pair. The batch and line number identify one ordered movement. The seed transaction runs on first use and is safe under concurrent startup.

A read checks the latest committed revision before reusing the isolate's single cached snapshot. On a miss, one database batch reads the revision, stock and recent movements together. A successful write clears the local entry. Other instances check the revision on the next request. Every read still performs a small database lookup. Changes must go through the API for this protocol to remain valid.

## API contract

| Request | Successful result |
| --- | --- |
| GET /api/health | Database readiness and revision, without seeding |
| GET /api/inventory | Revision, stock and recent moves. X-Cache is HIT or MISS |
| POST /api/batches | 201 for a new commit, 200 for an identical replay |

Send JSON with Content-Type application/json. Use an alphanumeric first character and 7–63 additional letters, digits, hyphens or underscores for the ID. Send 1–20 records per request, up to 8 KiB. Each delta must be a nonzero integer between −10,000 and 10,000. Each intermediate balance must stay between 0 and 999,999 units. For example, a simulated transfer can use the following payload.

```json
{
  "id": "demo-001",
  "records": [
    {"zone": "A", "sku": "NX-102", "delta": 7},
    {"zone": "B", "sku": "NX-102", "delta": -7}
  ]
}
```

Repeat the identical payload after a lost response. The server checks all ordered lines before acknowledging a replay. Never generate a new ID for an uncertain submission. Reusing an ID with different content or violating stock bounds returns 409. Other responses include 400 for invalid data, 403 for a different browser origin, 404 for an unknown API action, 405 for the wrong method, 413 for excessive size, 415 for the wrong content type and 503 for unavailable storage.

The hosted demo relies on owner-only access. The local server binds to loopback. Origin checks alone do not authenticate API callers. Keep the application isolated and use fictional values only. If expanding beyond the demo, add user roles, service authentication, quotas and retention rules before granting access.
