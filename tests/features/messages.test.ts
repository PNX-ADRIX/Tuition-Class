import { eq } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { Db } from "@/db/client";
import { consents, messages, settings } from "@/db/schema";
import { listMessages, markSent, queueMessages, skipMessage, whatsappLink, withdrawMessages } from "@/features/messages/service";
import { addStudent, smallAcademy, type Academy } from "../helpers/academy";
import { testDb } from "../helpers/db";
import { addBranch, addPerson } from "../helpers/people";

let db: Db;
let a: Academy;
const today = "2026-12-25";
beforeAll(async () => { db = await testDb(); await db.insert(settings).values({}); });
beforeEach(async () => { a = await smallAcademy(db); });

const absent = (studentId: number, key = `absent:${studentId}`) =>
  ({ studentId, kind: "absent" as const, eventKey: key, body: (to: { parent: string; student: string }) => `Namaste ${to.parent} ji, ${to.student} was absent.` });

describe("WhatsApp messages", () => {
  it("are written to the main parent, once for each event", async () => {
    const s = await addStudent(db, a, { name: "Asha", parentName: "Sunita" });
    await queueMessages(db, [absent(s.student.id)], today);
    await queueMessages(db, [absent(s.student.id)], today);
    const list = await listMessages(db, a.counsellor, "waiting");
    expect(list.map((m) => [m.toName, m.toPhone, m.body])).toEqual([["Sunita", s.parentPhone, "Namaste Sunita ji, Asha was absent."]]);
  });
  it("are never written without consent, or after it's withdrawn", async () => {
    const none = await addStudent(db, a, { whatsapp: false });
    const withdrawn = await addStudent(db, a);
    await db.update(consents).set({ withdrawnOn: today }).where(eq(consents.studentId, withdrawn.student.id));
    await queueMessages(db, [absent(none.student.id), absent(withdrawn.student.id)], today);
    expect(await listMessages(db, a.counsellor, "waiting")).toHaveLength(0);
  });
  it("can be withdrawn before they're sent, and written again later", async () => {
    const s = await addStudent(db, a);
    const key = `absent:${s.student.id}`;
    await queueMessages(db, [absent(s.student.id)], today);
    expect(await withdrawMessages(db, [key])).toEqual([]);
    expect(await listMessages(db, a.counsellor, "waiting")).toHaveLength(0);
    await queueMessages(db, [absent(s.student.id)], today);
    expect(await listMessages(db, a.counsellor, "waiting")).toHaveLength(1);
  });
  it("say which ones had already gone out when withdrawn too late", async () => {
    const s = await addStudent(db, a);
    await queueMessages(db, [absent(s.student.id)], today);
    const [message] = await listMessages(db, a.counsellor, "waiting");
    await markSent(db, a.counsellor, message.id);
    expect(await withdrawMessages(db, [`absent:${s.student.id}`])).toEqual([`absent:${s.student.id}`]);
    const [row] = await db.select().from(messages).where(eq(messages.id, message.id));
    expect(row).toMatchObject({ status: "sent", sentBy: a.counsellor.id });
  });
  it("can be skipped, and stay inside the branch", async () => {
    const s = await addStudent(db, a);
    await queueMessages(db, [absent(s.student.id)], today);
    const [message] = await listMessages(db, a.counsellor, "waiting");
    const other = await addPerson(db, "counsellor", (await addBranch(db)).id);
    expect(await listMessages(db, other, "waiting")).toHaveLength(0);
    await expect(markSent(db, other, message.id)).rejects.toThrow("Not found");
    await skipMessage(db, a.counsellor, message.id);
    expect(await listMessages(db, a.counsellor, "waiting")).toHaveLength(0);
  });
  it("open WhatsApp with the text ready", () => {
    expect(whatsappLink("9876543210", "Fee: ₹500 & more")).toBe("https://wa.me/919876543210?text=Fee%3A%20%E2%82%B9500%20%26%20more");
  });
});
