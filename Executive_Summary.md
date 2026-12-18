System X gives operations managers a single view of inventory across three simulated branches. Managers can identify shortages, transfer stock between zones and trace each adjustment to its originating batch. The dashboard refreshes every 15 seconds and flags products at or below their reorder levels.

A responsive React interface connects to a Cloudflare Worker API backed by a normalized relational database. Each batch updates stock balances and records the corresponding movements in one transaction. If any adjustment would make stock negative, the entire batch rolls back. Unique identifiers prevent duplicate adjustments when clients retry interrupted requests.

The private deployment uses synthetic data. The API validates product and zone identifiers, limits payload sizes and binds query parameters to keep input separate from SQL. Before returning cached inventory, the service checks the latest committed revision.

In an isolated local benchmark, 20 concurrent clients submitted 240 batches. All 720 movements reconciled with final balances. No requests failed. At the 95th percentile, writes took 80.84 milliseconds and cached reads took 142.15 milliseconds.

All 26 automated tests passed, with 100% line coverage across measured interface, API and schema modules. Before wider deployment, we recommend testing sustained traffic and investigating the variation in cached read latency.
