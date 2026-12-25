// Runs the tests, the type check and the style check side by side.
//   npm run check            all three
//   npm test [part of name]  only the tests, or only matching test files
import { spawn } from "node:child_process";

const [only, ...rest] = process.argv.slice(2);
const jobs = {
  tests: ["vitest/vitest.mjs", "run", ...(only === "tests" ? rest : [])],
  types: ["typescript/bin/tsc", "--noEmit", "--incremental", "--tsBuildInfoFile", "node_modules/.cache/types.json"],
  style: ["eslint/bin/eslint.js", "src", "tests", "scripts", "--max-warnings", "0", "--cache", "--cache-strategy", "content", "--cache-location", "node_modules/.cache/eslint/"],
};
const chosen = Object.entries(jobs).filter(([name]) => !only || name === only);
const env = { ...process.env, FORCE_COLOR: "0", NO_COLOR: "1" };

const started = Date.now();
const results = await Promise.all(chosen.map(([name, [file, ...args]]) => new Promise((resolve) => {
  let output = "";
  const job = spawn(process.execPath, [`node_modules/${file}`, ...args], { env });
  job.stdout.on("data", (chunk) => (output += chunk));
  job.stderr.on("data", (chunk) => (output += chunk));
  job.on("close", (code) => {
    const seconds = ((Date.now() - started) / 1000).toFixed(1);
    const summary = name === "tests" ? output.match(/Tests .*/)?.[0] ?? "" : "";
    console.log(`${code === 0 ? "ok  " : "FAIL"} ${name} ${seconds}s ${summary}`);
    if (code !== 0) console.log(output.trim());
    resolve(code);
  });
})));
process.exit(results.some(Boolean) ? 1 : 0);
