import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const strength = "tests/lib/passwords.test.ts";

export default defineConfig({
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  test: {
    globalSetup: ["tests/global-setup.ts"],
    setupFiles: ["tests/setup.ts"],
    testTimeout: 20_000,
    hookTimeout: 30_000,
    // Each worker holds a whole database, so more of them only slow each other down.
    maxWorkers: 6,
    projects: [
      // Every file makes its own database, so files can safely share a worker.
      { extends: true, test: { name: "rules", include: ["tests/**/*.test.ts"], exclude: [strength], isolate: false } },
      // Tests the real hashing strength, which the other files make lighter.
      { extends: true, test: { name: "passwords", include: [strength] } },
    ],
  },
});
