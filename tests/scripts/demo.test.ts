import { beforeAll, expect, test } from "vitest";
import { openDemo } from "@/db/client";
import { ROLES, users } from "@/db/schema";
import { demoToken, enterSample } from "@/features/account/sample";
import { getSettings } from "@/features/settings/service";
import { publicSite } from "@/features/website/public";
import { readSession, signIn } from "@/lib/auth/service";
import { demoCopy } from "../../scripts/demo-copy";
import { SAMPLE_PASSWORD } from "../../scripts/sample-data";

const today = "2026-12-26";
let copy: Uint8Array;
beforeAll(async () => { copy = await demoCopy(today); }, 60_000);

test("the copy opens as the made-up academy, with its courses on the website", async () => {
  const db = await openDemo(copy);
  expect((await getSettings(db)).isSample).toBe(true);
  expect((await publicSite(db, today)).courses.length).toBeGreaterThan(0);
});

test("someone who looks around stays signed in when another copy of the program answers", async () => {
  const [first, second] = await Promise.all([openDemo(copy), openDemo(copy)]);
  for (const role of ROLES) {
    const { token } = await enterSample(first, role, true, today);
    expect(await readSession(second, token)).toMatchObject({ role });
  }
});

test("so does everyone who types their own number and password", async () => {
  const [first, second] = await Promise.all([openDemo(copy), openDemo(copy)]);
  const everyone = await first.select().from(users);
  for (const role of ROLES) {
    const person = everyone.findLast((one) => one.role === role && one.active)!;
    const { token } = await signIn(first, { login: person.loginId, password: SAMPLE_PASSWORD }, new Date(), demoToken);
    expect(await readSession(second, token)).toMatchObject({ id: person.id, role });
  }
});

test("a sample academy in a real database gives out secret tokens", async () => {
  const db = await openDemo(copy);
  const [one, two] = [await enterSample(db, "owner", false, today), await enterSample(db, "owner", false, today)];
  expect(one.token).not.toBe(two.token);
  expect(one.token).not.toMatch(/^demo-/);
});
