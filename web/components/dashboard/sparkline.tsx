'use client';

import { useCallback, useRef, useState } from 'react';

// Pure-SVG sparkline — zero deps. Contract: docs/plans/2026-04-24-e-commerce-mhma-os-ui.md §5.3.
// Width/height defaults match the 40×16 footprint specified for stat-card bottom-right.
//
// Step D Task 4 — hover tooltip:
// - Hover anywhere over the SVG → tooltip showing the nearest data point's value
//   plus a relative-day label.
// - Date direction assumption (matches app/api/dashboard/stats/route.ts §94):
//   the 7-day series is oldest → yesterday. Index 0 = 7 days ago, index 6 =
//   yesterday. There is no "today" bucket, so the latest label is "1d ago".
// - Tooltip is absolutely positioned above the svg inside a wrapping
//   <span class="relative inline-flex">. Parent stat-card uses
//   `pointer-events-none` on the wrapper around <Sparkline/>; we re-enable
//   pointer events on the inner span so hover works without changing the parent.
export function Sparkline({
  data,
  width = 56,
  height = 18,
  strokeColor,
  fillOpacity = 0.12,
  className,
}: {
  data: number[];
  width?: number;
  height?: number;
  strokeColor?: string;
  fillOpacity?: number;
  className?: string;
}) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [hoverIndex, setHoverIndex] = useState<number | null>(null);

  // Hooks must be unconditional. Early-return guards live below the hook calls.
  const handleMouseMove = useCallback(
    (e: React.MouseEvent<SVGSVGElement>) => {
      const svg = svgRef.current;
      if (!svg) return;
      const rect = svg.getBoundingClientRect();
      if (rect.width <= 0) return;
      const len = data?.length ?? 0;
      if (len < 2) return;
      const offset = e.clientX - rect.left;
      const ratio = Math.max(0, Math.min(1, offset / rect.width));
      const idx = Math.round(ratio * (len - 1));
      setHoverIndex(idx);
    },
    [data],
  );

  const handleMouseLeave = useCallback(() => {
    setHoverIndex(null);
  }, []);

  // Zero-baseline rule (ui.md §5.3): don't render if all zero — a flat line
  // looks broken.
  if (!data || data.length < 2) return null;
  const allZero = data.every((v) => v === 0);
  if (allZero) return null;

  const max = Math.max(...data);
  const min = Math.min(...data);
  const range = max - min || 1;
  const stepX = width / (data.length - 1);

  // y flipped because SVG origin is top-left. Leave 1px padding top/bottom
  // so the stroke doesn't clip.
  const toY = (v: number) => {
    const norm = (v - min) / range;
    return height - 1 - norm * (height - 2);
  };

  const points = data.map((v, i) => `${(i * stepX).toFixed(2)},${toY(v).toFixed(2)}`).join(' ');
  const areaPath = `M 0,${height} L ${points.split(' ').join(' L ')} L ${width},${height} Z`;

  // Use currentColor so the consumer can drive color via parent's text color
  // or a style override. `strokeColor` override is for when the card has
  // its own accent var.
  const stroke = strokeColor ?? 'currentColor';

  // index 0 = 7 days ago, index 6 = yesterday (see route.ts §94).
  // daysAgo for index i in a length-L series: L - i.
  const activeIdx =
    hoverIndex !== null && hoverIndex >= 0 && hoverIndex < data.length ? hoverIndex : null;
  const activeValue = activeIdx !== null ? data[activeIdx] : null;
  const daysAgo = activeIdx !== null ? data.length - activeIdx : null;
  const dateLabel =
    daysAgo === null ? '' : daysAgo === 1 ? 'yesterday' : `${daysAgo}d ago`;
  const activeX = activeIdx !== null ? activeIdx * stepX : 0;
  const activeY = activeIdx !== null ? toY(data[activeIdx]) : 0;

  return (
    <span
      className="relative inline-flex pointer-events-auto"
      style={{ width, height }}
    >
      <svg
        ref={svgRef}
        width={width}
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        className={className}
        aria-hidden
        role="presentation"
        onMouseMove={handleMouseMove}
        onMouseLeave={handleMouseLeave}
      >
        <path d={areaPath} fill={stroke} fillOpacity={fillOpacity} stroke="none" />
        <polyline
          points={points}
          fill="none"
          stroke={stroke}
          strokeWidth={1.25}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {activeIdx !== null ? (
          <circle
            cx={activeX}
            cy={activeY}
            r={2}
            fill={stroke}
            stroke="var(--color-card, #fff)"
            strokeWidth={0.75}
          />
        ) : null}
      </svg>
      {activeIdx !== null ? (
        <span
          // Tooltip floats above the sparkline. pointer-events-none so it doesn't
          // steal hover from the svg itself when the cursor is near the top edge.
          className="pointer-events-none absolute -top-7 right-0 z-10 whitespace-nowrap rounded border border-border bg-popover px-1.5 py-0.5 text-[10px] leading-tight text-popover-foreground shadow-sm"
          role="tooltip"
        >
          {activeValue} · {dateLabel}
        </span>
      ) : null}
    </span>
  );
}
