import { randomBytes, randomInt, scrypt, timingSafeEqual } from "node:crypto";
import { UserError } from "@/lib/errors";
import { COST } from "./cost";

const KEY_BYTES = 32;
/** No 0/o, 1/l/i: people read these passwords aloud over the phone. */
const EASY_TO_READ = "abcdefghjkmnpqrstuvwxyz23456789";

function derive(password: string, salt: Buffer, { N, r, p }: typeof COST): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(password.normalize("NFKC"), salt, KEY_BYTES, { N, r, p, maxmem: 256 * N * r }, (error, key) => (error ? reject(error) : resolve(key)));
  });
}

/** "scrypt$N$r$p$salt$key": old hashes keep working when COST is raised. */
const written = (salt: Buffer, key: Buffer) => ["scrypt", COST.N, COST.r, COST.p, salt.toString("base64url"), key.toString("base64url")].join("$");

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  return written(salt, await derive(password, salt, COST));
}

/** No password fits this hash. Checking one against it takes as long as checking someone's own. */
export const NOBODYS_HASH = written(randomBytes(16), randomBytes(KEY_BYTES));

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [kind, N, r, p, salt, key] = stored.split("$");
  if (kind !== "scrypt" || !salt || !key) return false;
  const expected = Buffer.from(key, "base64url");
  const actual = await derive(password, Buffer.from(salt, "base64url"), { N: Number(N), r: Number(r), p: Number(p) });
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

export function newOneTimePassword(): string {
  return Array.from({ length: 8 }, () => EASY_TO_READ[randomInt(EASY_TO_READ.length)]).join("");
}

export function checkNewPassword(password: string): void {
  if (password.length < 8) throw new UserError("Use at least 8 characters.", "next");
  if (password.length > 200) throw new UserError("Use fewer than 200 characters.", "next");
}
