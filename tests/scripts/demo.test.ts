import { beforeAll, expect, test } from "vitest";
import { openDemo } from "@/db/client";
import { ROLES } from "@/db/schema";
import { demoToken, enterSample } from "@/features/account/sample";
import { getSettings } from "@/features/settings/service";
import { publicSite } from "@/features/website/public";
import { endSession, readSession } from "@/lib/auth/service";
import { demoCopy } from "../../scripts/demo-copy";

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
    const { token } = await enterSample(first, role, true);
    expect(token).toBe(demoToken(role));
    expect(await readSession(second, token)).toMatchObject({ role });
  }
});

test("signing out of the demo doesn't lock the door behind you", async () => {
  const db = await openDemo(copy);
  await endSession(db, (await enterSample(db, "owner", true)).token);
  const again = await enterSample(db, "owner", true);
  expect(await readSession(db, again.token)).toMatchObject({ role: "owner" });
});

test("a sample academy in a real database gives out secret tokens", async () => {
  const db = await openDemo(copy);
  const [one, two] = [await enterSample(db, "owner", false), await enterSample(db, "owner", false)];
  expect(one.token).not.toBe(two.token);
  expect(one.token).not.toBe(demoToken("owner"));
});
