'use client';

import { useEffect } from 'react';

/**
 * 全局通知桥 — 在所有 (app) 页面挂载,启动 SSE 监听 employee.notification 事件,
 * 收到时调 sonner toast 弹全局提示。Theater 页面也会用这同一个 EventSource(singleton)。
 */
export function NotificationBridge() {
  useEffect(() => {
    let cleanup: (() => void) | undefined;
    void import('@/lib/theater/sse-client').then(({ startTheaterSSE, stopTheaterSSE }) => {
      cleanup = startTheaterSSE();
      void stopTheaterSSE; // 引用避免 tree-shake
    });
    return () => {
      cleanup?.();
    };
  }, []);
  return null;
}
