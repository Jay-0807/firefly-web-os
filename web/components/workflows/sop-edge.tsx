'use client';

import { useEffect, useRef, useState } from 'react';
import {
  BaseEdge,
  EdgeLabelRenderer,
  getSmoothStepPath,
  type EdgeProps,
} from '@xyflow/react';
import { cn } from '@/lib/utils';

/**
 * SopEdge — custom React Flow edge with an editable label.
 *
 * Behavior (ui.md §7.3.2):
 *  - Static: label centered on the edge midpoint. If empty, shows a faint
 *    "+ add" hint on hover.
 *  - Double-click: switches to inline <input>, autofocus, blur/Enter commit,
 *    Esc cancel.
 *  - Persisted into SopGraph.edges[].label (no migration; jsonb).
 *
 * Edge data slot: `data: { label?: string; onLabelChange?: (next: string) => void }`
 * The editor injects onLabelChange when projecting display edges.
 */

type SopEdgeData = {
  label?: string;
  onLabelChange?: (next: string) => void;
};

export function SopEdge(props: EdgeProps) {
  const { id, sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition, markerEnd, style, data } = props;
  const edgeData = (data ?? {}) as SopEdgeData;
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(edgeData.label ?? '');
  const [hovered, setHovered] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setDraft(edgeData.label ?? '');
  }, [edgeData.label]);

  useEffect(() => {
    if (editing) {
      const t = setTimeout(() => inputRef.current?.focus(), 0);
      return () => clearTimeout(t);
    }
  }, [editing]);

  const [path, labelX, labelY] = getSmoothStepPath({
    sourceX,
    sourceY,
    sourcePosition,
    targetX,
    targetY,
    targetPosition,
  });

  function commit() {
    edgeData.onLabelChange?.(draft.trim());
    setEditing(false);
  }
  function cancel() {
    setDraft(edgeData.label ?? '');
    setEditing(false);
  }

  const hasLabel = (edgeData.label ?? '').length > 0;

  return (
    <>
      <BaseEdge id={id} path={path} markerEnd={markerEnd} style={style} />
      <EdgeLabelRenderer>
        <div
          style={{
            position: 'absolute',
            transform: `translate(-50%, -50%) translate(${labelX}px, ${labelY}px)`,
            pointerEvents: 'all',
          }}
          className="nodrag nopan"
          onMouseEnter={() => setHovered(true)}
          onMouseLeave={() => setHovered(false)}
          onDoubleClick={(e) => {
            e.stopPropagation();
            setEditing(true);
          }}
        >
          {editing ? (
            <input
              ref={inputRef}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onBlur={commit}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  commit();
                } else if (e.key === 'Escape') {
                  e.preventDefault();
                  cancel();
                }
              }}
              maxLength={40}
              className="h-6 w-32 rounded-sm border bg-card px-1.5 text-[10px] focus:outline-none focus:ring-2 focus:ring-ring"
            />
          ) : hasLabel ? (
            <span
              className={cn(
                'cursor-pointer rounded-sm border bg-card px-1.5 py-0.5 text-[10px] font-medium text-foreground shadow-xs',
                hovered && 'border-primary/60'
              )}
              title="Double-click to edit"
            >
              {edgeData.label}
            </span>
          ) : hovered ? (
            <span
              className="cursor-pointer rounded-sm border border-dashed bg-card/80 px-1.5 py-0.5 text-[10px] italic text-muted-foreground/80 shadow-xs"
              title="Double-click to add a label"
            >
              + add
            </span>
          ) : null}
        </div>
      </EdgeLabelRenderer>
    </>
  );
}
