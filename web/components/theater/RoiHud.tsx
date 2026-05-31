'use client';

import { useEffect, useState } from 'react';
import { useTheaterStore } from '@/lib/theater/store';
import { api } from '@/lib/api-client';
import { TrendingUp } from 'lucide-react';

type RoiData = {
  sessionCount: number;
  precedentAppliedCount: number;
  savedMinutes: number;
  savedAmountCny: number;
};

/**
 * M2 v4.11 — 协作成本 ROI HUD(右下角常驻轻量组件)
 *
 * 数据来源:GET /api/theater/roi(bootstrap 时拉一次)
 * 刷新:每次 SSE theater.meeting.completed 或 precedent_applied 后重拉
 *
 * 视觉:深色卡片右下角,显示 [本月节省 N 小时 / 估算价值 ¥XX]
 */
export function RoiHud() {
  const [roi, setRoi] = useState<RoiData | null>(null);
  const bootstrapped = useTheaterStore((s) => s.bootstrapped);

  useEffect(() => {
    if (!bootstrapped) return;
    let cancelled = false;
    const load = () => {
      api
        .get('/api/theater/roi')
        .then((data) => {
          if (!cancelled) setRoi(data as RoiData);
        })
        .catch(() => {});
    };
    load();
    // 监听 meeting completed → 重拉(简化:每 30s 重拉一次)
    const t = setInterval(load, 30_000);
    return () => {
      cancelled = true;
      clearInterval(t);
    };
  }, [bootstrapped]);

  if (!roi || roi.sessionCount === 0) return null;

  const hours = Math.round((roi.savedMinutes / 60) * 10) / 10;

  return (
    <div
      style={{
        position: 'fixed',
        bottom: 16,
        right: 16,
        zIndex: 6,
        background: 'var(--theater-bg-deepest, #0d0c0a)',
        border: '1px solid var(--theater-accent, #f4c430)',
        borderRadius: 8,
        padding: '8px 12px',
        color: 'var(--theater-ink, #f4f3ee)',
        fontFamily: 'Inter, "PingFang SC", "Microsoft YaHei", sans-serif',
        fontSize: 12,
        minWidth: 180,
        boxShadow: '0 4px 12px rgba(0,0,0,0.4)',
      }}
      title={`累计 ${roi.sessionCount} 场会议,${roi.precedentAppliedCount} 场命中先例直接对齐`}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 4 }}>
        <TrendingUp size={14} color="var(--theater-accent, #f4c430)" />
        <strong style={{ color: 'var(--theater-accent, #f4c430)' }}>协作成本节省</strong>
      </div>
      <div style={{ fontSize: 16, fontWeight: 600, marginBottom: 2 }}>
        {hours} <span style={{ fontSize: 11, opacity: 0.7 }}>小时 ≈ ¥{roi.savedAmountCny.toLocaleString()}</span>
      </div>
      <div style={{ fontSize: 10, opacity: 0.6 }}>
        {roi.precedentAppliedCount > 0 && (
          <span>{roi.precedentAppliedCount} 次复用先例 · </span>
        )}
        共 {roi.sessionCount} 场协商
      </div>
    </div>
  );
}
