import { getDb } from "@/db/client";
import { createOwner } from "@/features/setup/first-owner";
import { UserError } from "@/lib/errors";

// Makes the owner's account, or gives an owner a new password: npm run db:owner -- "Full name" 9876543210
const [name = "", phone = ""] = process.argv.slice(2);
try {
  const made = await createOwner(await getDb(), { name, phone });
  console.log(`${made.isNew ? "Account made for" : "New password for"} ${made.name}.`);
  console.log(`Sign in with ${made.loginId} and this one-time password: ${made.password}`);
  process.exit(0);
} catch (error) {
  const { code } = ((error as Error).cause ?? {}) as { code?: string };
  // 42P01 is a missing table. Only on a server, because the local database makes its own.
  if (code === "42P01") console.error("Run npm run db:migrate first.");
  else console.error(error instanceof UserError ? `${error.message}\nUse it like this: npm run db:owner -- "Full name" 9876543210` : error);
  process.exit(1);
}
