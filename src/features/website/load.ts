import "server-only";
import { cache } from "react";
import { getDb } from "@/db/client";
import { todayInIndia } from "@/lib/dates";
import { publicSite } from "./public";

/** Read once for each visit: the title, the menu, the page and the footer all need it. */
export const readSite = cache(async () => publicSite(await getDb(), todayInIndia()));
