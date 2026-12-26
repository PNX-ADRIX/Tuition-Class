import "server-only";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { cache } from "react";
import { getDb, isDemo, type Db } from "@/db/client";
import { endSession, readSession, type SignedIn } from "@/lib/auth/service";
import { todayInIndia } from "@/lib/dates";
import { NotFoundError } from "@/lib/errors";
import { can, isStaff, type Actor, type Permission } from "@/lib/permissions";

const COOKIE = "ia_session";

export type Context = { db: Db; actor: Actor; today: string };

export async function sessionToken() {
  return (await cookies()).get(COOKIE)?.value ?? null;
}

/** Whoever is signed in, looked up once per request. */
export const currentActor = cache(async (): Promise<SignedIn | null> => {
  const token = await sessionToken();
  return token ? readSession(await getDb(), token) : null;
});

export async function keepSession(session: { token: string; expiresAt: Date }) {
  (await cookies()).set(COOKIE, session.token, {
    httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", expires: session.expiresAt,
  });
}

export async function dropSession() {
  const token = await sessionToken();
  // The demo's doors stay open: another copy of the program would let the same person in again.
  if (token && !isDemo()) await endSession(await getDb(), token);
  (await cookies()).delete(COOKIE);
}

/**
  Who may go where. Gives the person back when the page opens for them, or else says where they go instead.
  A one-time password has to be changed before anything else.
*/
export function letIn(actor: SignedIn | null, page: "any" | "office", permission?: Permission) {
  if (!actor) return "/login";
  if (actor.mustChangePassword) return "/change-password";
  if (page === "office" && !isStaff(actor)) return "/home";
  if (permission && !can(actor, permission)) return "not found";
  return actor;
}

async function open(page: "any" | "office", permission?: Permission): Promise<Context> {
  const answer = letIn(await currentActor(), page, permission);
  if (answer === "not found") notFound();
  if (typeof answer === "string") redirect(answer);
  return { db: await getDb(), actor: answer, today: todayInIndia() };
}

/** For every page and action. */
export const signedIn = () => open("any");

/** For office pages. Someone without the permission sees the same page as for a wrong address. */
export const staffPage = (permission?: Permission) => open("office", permission);

/** A record that isn't there, or isn't theirs, shows the not-found page. */
export async function orNotFound<T>(work: Promise<T>): Promise<T> {
  try {
    return await work;
  } catch (error) {
    if (error instanceof NotFoundError) notFound();
    throw error;
  }
}

/** Reads an id from the address, such as /students/12. */
export function idFrom(text: string): number {
  if (!/^[1-9]\d{0,8}$/.test(text)) notFound();
  return Number(text);
}

export type Query = Promise<Record<string, string | string[] | undefined>>;

/** One value from ?name=value. */
export function one(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] : value)?.trim() ?? "";
}
