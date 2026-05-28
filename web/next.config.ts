import type { NextConfig } from 'next';
import createNextIntlPlugin from 'next-intl/plugin';

const withNextIntl = createNextIntlPlugin('./i18n/request.ts');

const nextConfig: NextConfig = {
  typedRoutes: true,
  images: {
    // Step D batch-2 R8 follow-up: list every host AgentAvatar may receive
    // from. Each entry lets next/image rewrite to webp / set srcset / lazy-
    // load. SSO providers are exhaustive; user-uploaded avatars currently
    // come from the same Vercel Blob domain (set in env at deploy time).
    remotePatterns: [
      { protocol: 'https', hostname: 'avatars.githubusercontent.com' },
      { protocol: 'https', hostname: 'lh3.googleusercontent.com' },
      { protocol: 'https', hostname: '**.vercel-storage.com' },
      { protocol: 'https', hostname: '**.public.blob.vercel-storage.com' },
    ],
  },
};

export default withNextIntl(nextConfig);
