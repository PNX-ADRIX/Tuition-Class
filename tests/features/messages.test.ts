import { eq } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { Db } from "@/db/client";
import { consents, messages, settings } from "@/db/schema";
import { listMessages, markSent, queueMessages, skipMessage, waitingMessage, withdrawMessages } from "@/features/messages/service";
import { enquiryText, loginText, receiptText, whatsappLink } from "@/features/messages/texts";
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
  it("can be listed by kind", async () => {
    const s = await addStudent(db, a);
    await queueMessages(db, [absent(s.student.id), { studentId: s.student.id, kind: "fee", eventKey: `fee:instalment:${s.student.id}:0`, body: () => "Fee due" }], today);
    const kinds = async (kind?: "fee" | "receipt") => (await listMessages(db, a.counsellor, "waiting", kind)).map((m) => m.kind);
    expect([await kinds(), await kinds("fee"), await kinds("receipt")]).toEqual([["absent", "fee"], ["fee"], []]);
  });
  it("can be found by the event they belong to, while they wait", async () => {
    const s = await addStudent(db, a);
    await queueMessages(db, [absent(s.student.id)], today);
    const found = await waitingMessage(db, a.counsellor, `absent:${s.student.id}`);
    expect(found).toMatchObject({ toPhone: s.parentPhone });
    const other = await addPerson(db, "counsellor", (await addBranch(db)).id);
    expect(await waitingMessage(db, other, `absent:${s.student.id}`)).toBeNull();
    await markSent(db, a.counsellor, found!.id);
    expect(await waitingMessage(db, a.counsellor, `absent:${s.student.id}`)).toBeNull();
  });
  it("open WhatsApp with the text ready", () => {
    expect(whatsappLink("9876543210", "Fee: ₹500 & more")).toBe("https://wa.me/919876543210?text=Fee%3A%20%E2%82%B9500%20%26%20more");
  });
});

describe("telling a family that their money came in", () => {
  const paid = { course: "JEE Main", amountPaise: 6000_00, receiptNo: "IA/2026-27/0001", receivedOn: today };
  const write = (balancePaise: number) => receiptText({ name: "Ingenious Academy", phone: "" }, { ...paid, balancePaise })({ parent: "Sunita", student: "Asha" });
  it("says what is still left for that course", () => {
    expect(write(12000_00)).toBe("Namaste Sunita ji, we received ₹6,000 for Asha on 25 Dec 2026. Receipt IA/2026-27/0001. ₹12,000 is left for JEE Main. Thank you. Ingenious Academy");
  });
  it("calls that course paid, not every fee, because there may be another course", () => {
    expect(write(0)).toContain("JEE Main is fully paid. Thank you.");
  });
});

describe("greeting a family that asked about a course", () => {
  const ask = { parent: "Sunita", student: "Asha", about: "Class 10 Maths and Science" };
  it("says who is writing and what they asked about", () => {
    expect(enquiryText({ name: "Ingenious Academy", phone: "" }, "Priya", ask)).toBe("Namaste Sunita ji, this is Priya from Ingenious Academy. Thank you for asking about Class 10 Maths and Science for Asha. When is a good time to call you?");
  });
  it("still reads well when only the student's name is known", () => {
    expect(enquiryText({ name: "Ingenious Academy", phone: "" }, "Priya", { ...ask, parent: "" })).toMatch(/^Namaste, this is Priya/);
  });
});

describe("sending a family its sign-ins", () => {
  const academy = { name: "Ingenious Academy", phone: "" };
  const child = { student: "Asha", admissionNo: "IA-2026-0062", studentPassword: "PLUM-4821" };
  it("tells a new parent how both of them sign in", () => {
    expect(loginText(academy, { ...child, parent: "Sunita", phone: "9000000001", parentPassword: "MINT-1203", site: "https://academy.example" })).toBe(
      "Namaste Sunita ji, Asha now studies at Ingenious Academy (IA-2026-0062). See attendance, marks and fees at https://academy.example/login\n\n"
      + "Your sign-in: 9000000001\nPassword: MINT-1203\n\nAsha's sign-in: IA-2026-0062\nPassword: PLUM-4821\n\nYou'll each choose your own password the first time.",
    );
  });
  it("doesn't ask a parent who already has a password to change it", () => {
    const text = loginText(academy, { ...child, parent: "Sunita", phone: "9000000001", parentPassword: null, site: "https://academy.example" });
    expect(text).toContain("Your sign-in: 9000000001, with the password you already use");
    expect(text).toContain("Asha will choose a new password the first time.");
  });
});
