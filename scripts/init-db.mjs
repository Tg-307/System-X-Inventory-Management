import { spawnSync } from "node:child_process";
const command = ["--file", "drizzle/0000_loud_nebula.sql"];
function run(args) {
  const result = spawnSync(
    process.execPath,
    [
      "--import",
      "./scripts/sites-env.mjs",
      "./node_modules/wrangler/bin/wrangler.js",
      "d1",
      "execute",
      "DB",
      "--local",
      "--config",
      "dist/server/wrangler.json",
      "--persist-to",
      ".wrangler/state",
      ...args,
    ],
    { encoding: "utf8" },
  );
  if (result.status !== 0) throw new Error(result.stderr || result.stdout);
  return result.stdout;
}
const check = run([
  "--command",
  "SELECT COUNT(*) AS n FROM sqlite_master WHERE name='zones'",
  "--json",
]);
if (JSON.parse(check)[0].results[0].n === 0) console.log(run(command));
else console.log("Local schema already installed.");
