import "server-only";
import { notFound } from "next/navigation";
import { cache } from "react";
import { childrenOf } from "@/features/family/service";
import { signedIn } from "./session";

/** For every page of one child. Another family's child shows the same page as a wrong address. */
export const familyPage = cache(async (id: string) => {
  const context = await signedIn();
  const children = await childrenOf(context.db, context.actor);
  const child = children.find((row) => String(row.id) === id);
  if (!child) notFound();
  return { ...context, children, child, base: `/home/${child.id}` };
});
