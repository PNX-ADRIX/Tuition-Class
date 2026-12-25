import "server-only";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { cache } from "react";
import { getDb, type Db } from "@/db/client";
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
  if (token) await endSession(await getDb(), token);
  (await cookies()).delete(COOKIE);
}

/** For every page and action. A one-time password has to be changed before anything else. */
export async function signedIn(): Promise<Context> {
  const actor = await currentActor();
  if (!actor) redirect("/login");
  if (actor.mustChangePassword) redirect("/change-password");
  return { db: await getDb(), actor, today: todayInIndia() };
}

/** For office pages. Someone without the permission sees the same page as for a wrong address. */
export async function staffPage(permission?: Permission): Promise<Context> {
  const context = await signedIn();
  if (!isStaff(context.actor)) redirect("/home");
  if (permission && !can(context.actor, permission)) notFound();
  return context;
}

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
