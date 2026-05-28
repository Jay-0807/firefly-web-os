'use server';

import { cookies } from 'next/headers';
import { revalidatePath } from 'next/cache';
import { isLocale, LOCALE_COOKIE } from '@/i18n/config';

/**
 * Switch the UI language by writing a cookie that `i18n/request.ts` reads
 * on the next server render. Revalidates the root so every route picks up
 * the new locale immediately.
 */
export async function setLocale(next: string) {
  if (!isLocale(next)) return;
  const store = await cookies();
  store.set(LOCALE_COOKIE, next, {
    path: '/',
    maxAge: 60 * 60 * 24 * 365, // 1 year
    sameSite: 'lax',
  });
  revalidatePath('/', 'layout');
}
