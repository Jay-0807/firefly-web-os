'use client';

import { useState } from 'react';
import Image from 'next/image';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { cn } from '@/lib/utils';

type AgentStatus = 'draft' | 'active' | 'paused' | 'archived';

const STATUS_COLORS: Record<AgentStatus, string> = {
  draft: 'bg-firefly-gray-mid',
  active: 'bg-[color:var(--color-accent-green)]',
  paused: 'bg-[color:var(--color-accent-amber)]',
  archived: 'bg-[color:var(--color-firefly-gray-light)]',
};

const SIZE_MAP = {
  sm: { avatar: 'h-7 w-7 text-xs', dot: 'h-2 w-2', px: 28 },
  md: { avatar: 'h-10 w-10 text-sm', dot: 'h-2.5 w-2.5', px: 40 },
  lg: { avatar: 'h-14 w-14 text-base', dot: 'h-3 w-3', px: 56 },
};

type Props = {
  employeeName: string;
  employeeAvatarUrl?: string | null;
  agentStatus?: AgentStatus;
  size?: keyof typeof SIZE_MAP;
  className?: string;
};

// Step D batch-2 P10 (+ R8 follow-up): render avatar via next/image for
// explicit width/height (kills CLS), native lazy-loading, AND on-the-fly
// webp/avif optimization. We bypass Radix's onLoadingStatusChange fallback
// machinery — which only fires for the AvatarImage primitive — and drive
// the image-vs-fallback toggle ourselves via local `imgFailed` state.
// remotePatterns in next.config.ts enumerates every avatar host (GitHub /
// Google SSO + Vercel Blob for user uploads); fall back to unoptimized only
// if a URL slips through onError (acts as a safety net).
export function AgentAvatar({
  employeeName,
  employeeAvatarUrl,
  agentStatus = 'active',
  size = 'md',
  className,
}: Props) {
  const initials = employeeName
    .split(' ')
    .map((n) => n[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();

  const sizes = SIZE_MAP[size];
  const [imgFailed, setImgFailed] = useState(false);
  const showImage = !!employeeAvatarUrl && !imgFailed;

  return (
    <div className={cn('relative shrink-0', className)}>
      <Avatar className={sizes.avatar}>
        {showImage ? (
          <Image
            src={employeeAvatarUrl}
            alt={employeeName}
            width={sizes.px}
            height={sizes.px}
            onError={() => setImgFailed(true)}
            className="aspect-square h-full w-full object-cover"
          />
        ) : (
          <AvatarFallback>{initials || 'NA'}</AvatarFallback>
        )}
      </Avatar>
      <span
        aria-hidden
        className={cn(
          'absolute -bottom-0.5 -right-0.5 rounded-full ring-2 ring-background',
          STATUS_COLORS[agentStatus],
          sizes.dot
        )}
      />
    </div>
  );
}
