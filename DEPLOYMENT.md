# System X deployment pipeline

**Target** · [Private System X deployment](https://system-x-zones-7q3m.tanishkgupta0823.chatgpt.site)  
**Dataset** · Synthetic stock only. Local testing and hosted review use separate databases.

## Release worksheet

| Stage | Action | Pass condition | Result |
| --- | --- | --- | --- |
| Dependencies | Node 24, locked npm dependency graph | Lockfile validation succeeds | Passed |
| Code checks | npm run check | TypeScript and ESLint report no errors | Passed |
| Build | npm run build | Worker, web assets and DB binding emitted | Passed |
| Migration | npm run db:init | Fresh local D1 accepts SQL, second invocation preserves schema | Passed |
| Database | Compare Drizzle definitions with installed SQL | Columns, foreign keys and checks match | Passed |
| Tests | npm test | All 26 cases pass, measured coverage gates reach 100% | Passed |
| Load | npm run benchmark | No failed requests, 720 ledger rows, balances reconciled, 120 cache hits | Passed |
| Interface | Browser walkthrough | Desktop batch and movement history work, 360 and 795 pixel frames fit | Passed |
| Private release | Publish built Worker and schema to owner-only hosting | Successful deployment with private access | Check hosting status for release details |

## Benchmark evidence

The reported run used Node 24.24.0 on Linux with the compiled application served over loopback HTTP by Miniflare. Each of 20 asynchronous clients sent 12 sequential POST requests in parallel with the other clients. Each batch increased NX-101 by one unit in each zone. The harness compared all 24 balances and counted ledger rows. It then ran six reads per client against the warmed snapshot. Two setup and reconciliation reads were outside the timed sample. Per-request timing includes HTTP and response decoding. Percentiles use nearest rank. There were no client retries.

| Phase | Requests | Median | p95 | p99 | Failures |
| --- | ---: | ---: | ---: | ---: | ---: |
| Batch POST | 240 | 53.44 ms | 80.84 ms | 91.93 ms | 0 |
| Warm inventory GET | 120 | 40.18 ms | 142.15 ms | 148.73 ms | 0 |

The write phase lasted 0.686 seconds, averaging 349.8 batches per second. All 120 measured GETs returned a cache hit. See [portable run](evidence/benchmark.json) and [another isolated run](evidence/benchmark-repeat.json). Warm GET p95 varied from 142.15 to 289.90 ms between these two runs. Each hit checks the database revision. Short local runs cannot establish sustained throughput, a cache speedup or hosted network latency. For capacity planning, run a longer mixed workload under controlled conditions and compare cold and warm reads.

## Coverage and reproducibility

The [test log](evidence/tests.txt) covers eight modules. The Node runner measures the HTTP adapter, inventory API, validation and presentation helpers, Drizzle schema, and four React modules transpiled by esbuild. JSX compilation can affect how lines are counted. Coverage excludes framework code, hosting scaffolding, CSS, build tools, test code and SQL text. The tests separately exercise the installed SQL and the compiled HTTP routes. Browser checks supplement these tests. No formal accessibility certification is claimed.

The workflow in `.github/workflows/verify.yml` runs verification on pushes, pull requests or manual dispatch in a GitHub copy. It uploads the fresh reports. The included results were recorded locally. The workflow does not require deployment credentials or publish code.

## Deployment and recovery

1. Review the changes, run `npm ci` and `npm run verify`, and inspect the two reports. Block release on a failed check or mismatch.
2. Keep the project private. Build the Worker from the verified revision and apply pending schema migrations through the hosting platform. The logical D1 binding is DB. The app inserts fictional balances on first inventory access. The ZIP contains no database file or cloud credentials.
3. From an authorized session, open the dashboard. Confirm the three zone cards, filter low stock and check GET /api/health. Use the local sandbox for destructive or performance tests.
4. For a regression, pause changes, redeploy the previous compatible build, and recheck health and ledger totals. Preserve all applied migrations. If schema compatibility changed, repair it with a forward migration before reopening writes.

An external reviewer can use the ZIP and README locally without access to the private site. The hosted Git remote requires authorized access and is not a public repository browser.
