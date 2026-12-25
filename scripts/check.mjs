// Runs the tests, the type check and the style check side by side: npm run check
import { spawn } from "node:child_process";

const jobs = {
  tests: ["vitest/vitest.mjs", "run"],
  types: ["typescript/bin/tsc", "--noEmit"],
  style: ["eslint/bin/eslint.js", "src", "tests", "scripts", "--max-warnings", "0"],
};

const started = Date.now();
const results = await Promise.all(Object.entries(jobs).map(([name, [file, ...args]]) => new Promise((resolve) => {
  let output = "";
  const job = spawn(process.execPath, [`node_modules/${file}`, ...args], { env: { ...process.env, FORCE_COLOR: "0" } });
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
