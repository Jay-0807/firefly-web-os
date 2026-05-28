/**
 * Client-side initial password generator for the /organization draft workflow.
 *
 * Runs in the browser (no `server-only` guard) so the admin can see the
 * generated password while editing the org chart, BEFORE the save call hits
 * Better Auth. The server accepts this password verbatim via POST /api/org/save
 * and hashes it through signUpEmail.
 *
 * Guarantees:
 * - 12 characters total
 * - at least 1 lowercase, 1 uppercase, 1 digit, 1 symbol
 * - no visually-ambiguous characters (O/0, l/1, I/i)
 * - uses crypto.getRandomValues for entropy (Web Crypto API, CSPRNG)
 */

const LOWER = 'abcdefghjkmnpqrstuvwxyz'; // removed l, i, o
const UPPER = 'ABCDEFGHJKLMNPQRSTUVWXYZ'; // removed I, O
const DIGITS = '23456789'; // removed 0, 1
const SYMBOLS = '!@#$%^&*';
const ALL = LOWER + UPPER + DIGITS + SYMBOLS;

const LENGTH = 12;

function randByte(): number {
  const buf = new Uint8Array(1);
  crypto.getRandomValues(buf);
  return buf[0];
}

function pick(set: string): string {
  // Rejection-sample to avoid modulo bias on the last byte range.
  const max = 256 - (256 % set.length);
  for (;;) {
    const b = randByte();
    if (b < max) return set[b % set.length];
  }
}

export function generateDraftPassword(): string {
  const chars: string[] = [pick(LOWER), pick(UPPER), pick(DIGITS), pick(SYMBOLS)];
  while (chars.length < LENGTH) chars.push(pick(ALL));

  // Fisher-Yates shuffle with fresh entropy
  for (let i = chars.length - 1; i > 0; i--) {
    const j = randByte() % (i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join('');
}
