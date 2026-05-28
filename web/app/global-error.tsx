'use client';

import { useEffect } from 'react';

/**
 * Step D batch-2 U10: global error boundary. This is the only one that runs
 * when root layout itself throws — so it must include its own <html><body>
 * and CANNOT use next-intl (provider is inside layout). Bilingual hardcoded
 * copy keeps it usable regardless of which locale was loading.
 */
export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error('[app/global-error]', error);
  }, [error]);

  return (
    <html lang="zh">
      <body
        style={{
          minHeight: '100vh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          fontFamily: 'system-ui, -apple-system, sans-serif',
          background: '#faf9f5',
          color: '#141413',
          padding: '24px',
        }}
      >
        <div
          style={{
            maxWidth: 480,
            textAlign: 'center',
            background: '#ffffff',
            border: '1px solid #e8e6dc',
            borderRadius: 8,
            padding: '32px',
          }}
        >
          <h1 style={{ fontSize: 22, marginBottom: 8 }}>页面无法加载 / Page failed to load</h1>
          <p style={{ fontSize: 14, color: '#6b6960', marginBottom: 24 }}>
            出现了一个意外错误，请重试。 / An unexpected error occurred. Please retry.
          </p>
          {error.digest ? (
            <p style={{ fontSize: 12, color: '#9a9890', marginBottom: 16, fontFamily: 'monospace' }}>
              错误编号 / Ref: {error.digest}
            </p>
          ) : null}
          <button
            type="button"
            onClick={reset}
            style={{
              background: '#d97757',
              color: '#faf9f5',
              border: 'none',
              padding: '8px 20px',
              borderRadius: 6,
              fontSize: 14,
              cursor: 'pointer',
            }}
          >
            重试 / Retry
          </button>
        </div>
      </body>
    </html>
  );
}
