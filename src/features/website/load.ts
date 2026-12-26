import "server-only";
import { connection } from "next/server";
import { cache } from "react";
import { getDb, readyAtBuild } from "@/db/client";
import { todayInIndia } from "@/lib/dates";
import { publicSite } from "./public";

/** The website is prepared ahead, so it opens at once. Built without a database, it waits for the first visitor instead. */
export async function siteDb() {
  if (!readyAtBuild()) await connection();
  return getDb();
}

/** Read once for each page: the title, the menu, the page and the footer all need it. */
export const readSite = cache(async () => publicSite(await siteDb(), todayInIndia()));
