/** OWASP's scrypt setting for 32 MB of memory. It's saved with each hash, so it can be raised at any time. */
export const COST = { N: 32_768, r: 8, p: 3 };
