import { afterAll, vi } from "vitest";
import { closeTestDbs } from "./helpers/db";

// The same scrypt, only lighter, so tests don't spend their time on hashing.
// passwords.test.ts checks the real strength.
vi.mock("@/lib/auth/cost", () => ({ COST: { N: 1024, r: 8, p: 1 } }));

afterAll(closeTestDbs);
