import { expect, test } from "vitest";
import { whichDatabase } from "@/db/client";

const live = { NODE_ENV: "production" } as const;

test("a connected database always wins", () => {
  expect(whichDatabase({ ...live, DATABASE_URL: "postgres://db", LOCAL_DATABASE: "1" }, true)).toBe("server");
  expect(whichDatabase({ NODE_ENV: "development", DATABASE_URL: "postgres://db" }, true)).toBe("server");
});

test("a release without a database shows the made-up academy it carries", () => {
  expect(whichDatabase(live, true)).toBe("demo");
});

test("a release with neither refuses to open, so records are never written to a disk that gets wiped", () => {
  expect(whichDatabase(live, false)).toBe("none");
});

test("a developer's computer and a single computer keep their own files", () => {
  expect(whichDatabase({ NODE_ENV: "development" }, true)).toBe("local");
  expect(whichDatabase({ ...live, LOCAL_DATABASE: "1" }, true)).toBe("local");
});
