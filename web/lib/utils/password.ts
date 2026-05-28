import 'server-only';
import { randomBytes } from 'node:crypto';

/**
 * Generate a readable 10-char initial password:
 *   - guaranteed 1 lower + 1 upper + 1 digit + 1 symbol
 *   - no visually-confusing characters (O/0, l/1, I/i)
 *   - meets Better Auth's 8-char minimum by construction
 *
 * Returned in plaintext so the admin can hand it to the employee once.
 * The password is hashed by Better Auth before storage; we never persist
 * the cleartext.
 */
export function generateInitialPassword(): string {
  const lower = 'abcdefghjkmnpqrstuvwxyz'; // removed l, i, o
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ'; // removed I, O
  const digits = '23456789'; // removed 0, 1
  const symbols = '!@#$%^&*';
  const all = lower + upper + digits + symbols;

  const buf = randomBytes(24);
  const chars: string[] = [
    lower[buf[0] % lower.length],
    upper[buf[1] % upper.length],
    digits[buf[2] % digits.length],
    symbols[buf[3] % symbols.length],
  ];
  for (let i = 4; i < 10; i++) chars.push(all[buf[i] % all.length]);

  // Fisher-Yates shuffle using the remaining entropy
  for (let i = chars.length - 1; i > 0; i--) {
    const j = buf[10 + i] % (i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join('');
}
