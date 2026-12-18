import { spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { transformSync } from "esbuild";

mkdirSync("coverage", { recursive: true });
// Use the real React modules with JSX lowered for Node. Keep module boundaries in the report.
for (const name of ["page", "Batch", "Facility", "layout"]) {
  const source = readFileSync("app/" + name + ".tsx", "utf8")
    .replace('import "./globals.css";', "")
    .replaceAll('from "./Batch"', 'from "./Batch.mjs"')
    .replaceAll('from "./Facility"', 'from "./Facility.mjs"');
  const { code } = transformSync(source, {
    jsx: "automatic",
    loader: "tsx",
    format: "esm",
  });
  writeFileSync("coverage/" + name + ".mjs", code);
}
const result = spawnSync(
  process.execPath,
  [
    "--test",
    "--test-reporter=spec",
    "--experimental-test-coverage",
    "--test-coverage-include=core/*.mjs",
    "--test-coverage-include=db/schema.ts",
    "--test-coverage-include=app/api/*/route.ts",
    "--test-coverage-branches=100",
    "--test-coverage-functions=100",
    "--test-coverage-include=coverage/*.mjs",
    "--test-coverage-lines=100",
    "tests/core.test.mjs",
    "tests/http.test.mjs",
    "tests/ui.test.mjs",
  ],
  { encoding: "utf8", env: { ...process.env, NO_COLOR: "1" } },
);
console.log(result.stdout);
if (result.stderr) console.error(result.stderr);
writeFileSync("coverage/tests.txt", result.stdout + result.stderr);
process.exitCode = result.status ?? 1;
