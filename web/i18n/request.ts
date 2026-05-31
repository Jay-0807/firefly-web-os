import 'server-only';
import { cookies, headers } from 'next/headers';
import { getRequestConfig } from 'next-intl/server';
import { LOCALE_COOKIE, isLocale, matchLocale } from './config';

/**
 * Server-side locale resolution. Priority:
 *   1. The `orgnm_locale` cookie set by the UI's LanguageSwitcher — an
 *      explicit user choice always wins, so anyone who already picked a
 *      language keeps it.
 *   2. The request's `Accept-Language` header, matched against the supported
 *      locales — first-visit browser-language detection.
 *   3. DEFAULT_LOCALE ('en') as the final fallback (handled inside
 *      `matchLocale`).
 */
export default getRequestConfig(async () => {
  const cookieStore = await cookies();
  const cookieLocale = cookieStore.get(LOCALE_COOKIE)?.value;

  const locale = isLocale(cookieLocale)
    ? cookieLocale
    : matchLocale((await headers()).get('accept-language'));

  const messages = (await import(`./messages/${locale}.json`)).default;

  return {
    locale,
    messages,
  };
});
