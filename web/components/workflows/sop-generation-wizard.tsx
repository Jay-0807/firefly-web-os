'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  ReactFlow,
  Background,
  Handle,
  Position,
  ReactFlowProvider,
  type Node,
  type Edge,
  type NodeProps,
} from '@xyflow/react';
import {
  Loader2,
  ArrowLeft,
  ArrowRight,
  Sparkles,
  Users,
  AlertTriangle,
  CheckCircle2,
  CircleDashed,
  Mic,
  RotateCcw,
} from 'lucide-react';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from '@/components/ui/sheet';
import { ImageDropzone, type CompressedImage } from '@/components/organization/image-dropzone';
import { MultiStageProgress } from '@/components/shared/multi-stage-progress';
import type { SopGraph, SopNodeType } from '@/lib/db/schema/workflow';
import { cn } from '@/lib/utils';
import { api } from '@/lib/api-client';
import { humanizeError } from '@/lib/errors';

/**
 * SopGenerationWizard — replaces the old Dialog with a 3-step right-side
 * Sheet that drives intelligent SOP creation. ui.md §7.2.
 *
 * Step 1: name + description + (optional) hand-drawn flow image + "team
 *         discussion mode" checkbox.
 * Step 2: progress UI — single-agent spinner OR live SSE timeline of
 *         CEO/manager agents speaking, then synthesizing the graph.
 * Step 3: read-only mini React Flow preview + node/edge lists +
 *         {accept and open editor / regenerate / discard}.
 */

type Step = 'input' | 'generating' | 'preview';

type SpeechEntry = {
  id: string;
  speakerName: string;
  role: 'ceo' | 'manager';
  content: string;
  ts: number;
};

type GenerationResult = {
  graph: SopGraph;
  warnings: string[];
};

const MIN_DESCRIPTION = 30;

export function SopGenerationWizard({
  open,
  onOpenChange,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated: (sopId: string) => void;
}) {
  const t = useTranslations('workflows');
  const tCommon = useTranslations('common');
  const tErr = useTranslations('errors');
  const router = useRouter();

  const [step, setStep] = useState<Step>('input');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [image, setImage] = useState<CompressedImage | null>(null);
  const [imageError, setImageError] = useState<string | null>(null);
  const [discussionMode, setDiscussionMode] = useState(false);

  // Generation state
  const [generationError, setGenerationError] = useState<string | null>(null);
  const [speeches, setSpeeches] = useState<SpeechEntry[]>([]);
  const [meetingStarted, setMeetingStarted] = useState(false);
  const [synthesizing, setSynthesizing] = useState(false);
  const [participants, setParticipants] = useState<Array<{ ownerName: string; role: 'ceo' | 'manager'; title: string | null }>>(
    []
  );
  const [result, setResult] = useState<GenerationResult | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const abortRef = useRef<AbortController | null>(null);

  // Reset everything when sheet closes
  useEffect(() => {
    if (!open) {
      // Cancel any in-flight generation
      abortRef.current?.abort();
      abortRef.current = null;
      // Reset on next tick to avoid flashing during slide-out animation
      const t = setTimeout(() => {
        setStep('input');
        setName('');
        setDescription('');
        setImage(null);
        setImageError(null);
        setDiscussionMode(false);
        setGenerationError(null);
        setSpeeches([]);
        setMeetingStarted(false);
        setSynthesizing(false);
        setParticipants([]);
        setResult(null);
        setSubmitting(false);
      }, 220);
      return () => clearTimeout(t);
    }
  }, [open]);

  const canGenerate = name.trim().length > 0 && description.trim().length >= MIN_DESCRIPTION;

  const startGeneration = useCallback(async () => {
    if (!canGenerate) return;
    setStep('generating');
    setGenerationError(null);
    setSpeeches([]);
    setMeetingStarted(false);
    setSynthesizing(false);
    setResult(null);

    const ac = new AbortController();
    abortRef.current = ac;

    const body = {
      name: name.trim(),
      description: description.trim(),
      imageDataUrl: image?.dataUrl,
    };

    try {
      if (discussionMode) {
        // Team discussion: SSE. apiFetch can't handle streaming responses
        // (it parses res.json() eagerly), so we keep raw fetch here. The
        // server still returns a structured apiError JSON when the request
        // is rejected before the stream starts, which we surface manually.
        const res = await fetch('/api/sops/generate-from-prompt/discuss', {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
          signal: ac.signal,
        });
        if (!res.ok) {
          throw new Error(`HTTP ${res.status}`);
        }
        if (!res.body) throw new Error('No SSE stream returned');

        await consumeSse(res.body, ac.signal, {
          onMeetingStart: (parts, _topic) => {
            setMeetingStarted(true);
            setParticipants(parts);
          },
          onSpeech: (s) => {
            setSpeeches((prev) => [
              ...prev,
              {
                id: `${s.speakerAgentId}-${Date.now()}-${prev.length}`,
                speakerName: s.speakerName,
                role: s.role,
                content: s.content,
                ts: Date.now(),
              },
            ]);
          },
          onSynthesisStart: () => setSynthesizing(true),
          onComplete: (graph, warnings) => {
            setResult({ graph, warnings });
            setStep('preview');
          },
          onError: (msg) => {
            setGenerationError(msg);
          },
        });
      } else {
        // Single-agent: one POST
        const data = await api.post<GenerationResult>(
          '/api/sops/generate-from-prompt',
          body,
          { signal: ac.signal },
        );
        setResult(data);
        setStep('preview');
      }
    } catch (err) {
      if ((err as Error).name === 'AbortError') return;
      setGenerationError(tErr(humanizeError(err)));
    }
  }, [canGenerate, name, description, image, discussionMode, tErr]);

  const acceptAndCreate = useCallback(async () => {
    if (!result) return;
    setSubmitting(true);
    try {
      const data = await api.post<{ id: string }>('/api/sops', {
        name: name.trim(),
        description: description.trim(),
        graph: result.graph,
      });
      toast.success(t('wizardCreatedToast'));
      onCreated(data.id);
      onOpenChange(false);
      router.push(`/workflows/${data.id}`);
    } catch (err) {
      toast.error(t('wizardCreateError'), { description: tErr(humanizeError(err)) });
    } finally {
      setSubmitting(false);
    }
  }, [result, name, description, onCreated, onOpenChange, router, t, tErr]);

  const regenerate = useCallback(() => {
    setResult(null);
    setStep('input');
  }, []);

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        className="flex w-full flex-col p-0 sm:max-w-[640px]"
        onEscapeKeyDown={(e) => {
          // Don't close mid-generation
          if (step === 'generating') e.preventDefault();
        }}
        onInteractOutside={(e) => {
          if (step === 'generating') e.preventDefault();
        }}
      >
        <SheetHeader className="flex flex-row items-center justify-between gap-4">
          <div>
            <SheetTitle>{t('wizardTitle')}</SheetTitle>
            <SheetDescription>
              <StepIndicator step={step} />
            </SheetDescription>
          </div>
        </SheetHeader>

        <div className="flex-1 overflow-y-auto p-6">
          {step === 'input' && (
            <StepInput
              name={name}
              onNameChange={setName}
              description={description}
              onDescriptionChange={setDescription}
              image={image}
              onImageChange={setImage}
              imageError={imageError}
              onImageError={setImageError}
              discussionMode={discussionMode}
              onDiscussionModeChange={setDiscussionMode}
              minDescription={MIN_DESCRIPTION}
            />
          )}
          {step === 'generating' && (
            <StepGenerating
              discussionMode={discussionMode}
              meetingStarted={meetingStarted}
              participants={participants}
              speeches={speeches}
              synthesizing={synthesizing}
              error={generationError}
              onRetry={() => void startGeneration()}
              onBack={() => {
                abortRef.current?.abort();
                setStep('input');
              }}
            />
          )}
          {step === 'preview' && result && (
            <StepPreview graph={result.graph} warnings={result.warnings} sopName={name} />
          )}
        </div>

        <div className="border-t bg-card p-4">
          {step === 'input' && (
            <div className="flex justify-between">
              <Button variant="outline" onClick={() => onOpenChange(false)}>
                {tCommon('cancel')}
              </Button>
              <Button onClick={() => void startGeneration()} disabled={!canGenerate}>
                <Sparkles className="size-4" strokeWidth={1.75} />
                {t('wizardNext')}
                <ArrowRight className="size-4" strokeWidth={1.75} />
              </Button>
            </div>
          )}
          {step === 'preview' && (
            <div className="flex justify-between gap-2">
              <Button variant="outline" onClick={regenerate} disabled={submitting}>
                <RotateCcw className="size-4" strokeWidth={1.75} />
                {t('wizardRegenerate')}
              </Button>
              <div className="flex gap-2">
                <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={submitting}>
                  {tCommon('cancel')}
                </Button>
                <Button onClick={() => void acceptAndCreate()} disabled={submitting}>
                  {submitting ? (
                    <Loader2 className="size-4 animate-spin" strokeWidth={1.75} />
                  ) : (
                    <CheckCircle2 className="size-4" strokeWidth={1.75} />
                  )}
                  {submitting ? tCommon('creating') : t('wizardAccept')}
                </Button>
              </div>
            </div>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}

// ---- Sub-components ------------------------------------------------------

function StepIndicator({ step }: { step: Step }) {
  const t = useTranslations('workflows');
  const labels: Record<Step, string> = {
    input: t('wizardStep1'),
    generating: t('wizardStep2'),
    preview: t('wizardStep3'),
  };
  const order: Step[] = ['input', 'generating', 'preview'];
  const idx = order.indexOf(step);
  return (
    <span className="flex items-center gap-2 text-xs">
      {order.map((s, i) => (
        <span key={s} className="flex items-center gap-1.5">
          <span
            className={cn(
              'inline-flex size-4 items-center justify-center rounded-full text-[10px] font-medium',
              i <= idx ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground'
            )}
          >
            {i + 1}
          </span>
          <span className={cn(i === idx ? 'font-medium text-foreground' : 'text-muted-foreground')}>
            {labels[s]}
          </span>
          {i < order.length - 1 && <span className="text-muted-foreground">→</span>}
        </span>
      ))}
    </span>
  );
}

function StepInput({
  name,
  onNameChange,
  description,
  onDescriptionChange,
  image,
  onImageChange,
  imageError,
  onImageError,
  discussionMode,
  onDiscussionModeChange,
  minDescription,
}: {
  name: string;
  onNameChange: (v: string) => void;
  description: string;
  onDescriptionChange: (v: string) => void;
  image: CompressedImage | null;
  onImageChange: (img: CompressedImage | null) => void;
  imageError: string | null;
  onImageError: (msg: string | null) => void;
  discussionMode: boolean;
  onDiscussionModeChange: (v: boolean) => void;
  minDescription: number;
}) {
  const t = useTranslations('workflows');
  const descLen = description.trim().length;
  const descShort = descLen > 0 && descLen < minDescription;
  return (
    <div className="space-y-5">
      <div className="space-y-1.5">
        <label className="text-sm font-medium">{t('name')}<span className="text-destructive"> *</span></label>
        <Input
          value={name}
          onChange={(e) => onNameChange(e.target.value)}
          placeholder={t('namePlaceholder')}
          maxLength={200}
        />
      </div>

      <div className="space-y-1.5">
        <label className="text-sm font-medium">
          {t('description')}<span className="text-destructive"> *</span>
        </label>
        <textarea
          value={description}
          onChange={(e) => onDescriptionChange(e.target.value)}
          placeholder={t('wizardDescriptionPlaceholder')}
          rows={5}
          maxLength={2000}
          className="w-full resize-y rounded-md border bg-background px-3 py-2 text-sm placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring"
        />
        <div className="flex justify-between text-[11px]">
          <span className={cn('text-muted-foreground', descShort && 'text-destructive')}>
            {t('wizardDescriptionMin', { min: minDescription, count: descLen })}
          </span>
          <span className="text-muted-foreground">{descLen} / 2000</span>
        </div>
      </div>

      <div className="space-y-1.5">
        <label className="text-sm font-medium">{t('wizardImageLabel')}</label>
        <p className="text-xs text-muted-foreground">{t('wizardImageHint')}</p>
        <ImageDropzone value={image} onChange={onImageChange} onError={onImageError} />
        {imageError ? (
          <p className="text-xs text-destructive">{imageError}</p>
        ) : null}
      </div>

      <label className="flex cursor-pointer items-start gap-3 rounded-md border bg-secondary/30 p-3 transition-colors hover:bg-secondary/50">
        <input
          type="checkbox"
          checked={discussionMode}
          onChange={(e) => onDiscussionModeChange(e.target.checked)}
          className="mt-0.5 size-4 cursor-pointer accent-primary"
        />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5 text-sm font-medium">
            <Users className="size-4 text-primary" strokeWidth={1.75} />
            {t('wizardDiscussionLabel')}
          </div>
          <p className="mt-0.5 text-xs text-muted-foreground">{t('wizardDiscussionHint')}</p>
        </div>
      </label>
    </div>
  );
}

function StepGenerating({
  discussionMode,
  meetingStarted,
  participants,
  speeches,
  synthesizing,
  error,
  onRetry,
  onBack,
}: {
  discussionMode: boolean;
  meetingStarted: boolean;
  participants: Array<{ ownerName: string; role: 'ceo' | 'manager'; title: string | null }>;
  speeches: SpeechEntry[];
  synthesizing: boolean;
  error: string | null;
  onRetry: () => void;
  onBack: () => void;
}) {
  const t = useTranslations('workflows');

  if (error) {
    return (
      <div className="space-y-4">
        <div className="flex items-start gap-3 rounded-md border border-destructive/40 bg-destructive/10 p-4">
          <AlertTriangle className="mt-0.5 size-5 shrink-0 text-destructive" strokeWidth={1.75} />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium text-destructive">{t('wizardGenerationFailed')}</p>
            <p className="mt-1 break-words text-xs text-destructive/90">{error}</p>
          </div>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={onBack}>
            <ArrowLeft className="size-4" strokeWidth={1.75} />
            {t('wizardBack')}
          </Button>
          <Button onClick={onRetry}>
            <RotateCcw className="size-4" strokeWidth={1.75} />
            {t('wizardRetry')}
          </Button>
        </div>
      </div>
    );
  }

  if (!discussionMode) {
    const stages = [
      { key: 's1', label: t('wizardStage1'), estMs: 2500 },
      { key: 's2', label: t('wizardStage2'), estMs: 4000 },
      { key: 's3', label: t('wizardStage3'), estMs: 3500 },
      { key: 's4', label: t('wizardStage4'), estMs: 3500 },
      { key: 's5', label: t('wizardStage5'), estMs: 2500 },
      { key: 's6', label: t('wizardStage6'), estMs: 2000 },
      { key: 's7', label: t('wizardStage7'), estMs: 2000 },
    ];
    return (
      <div className="flex min-h-[320px] flex-col items-center justify-center gap-4 px-4 py-6">
        <MultiStageProgress stages={stages} title={t('wizardStageTitle')} />
        <p className="max-w-md text-center text-[11px] text-muted-foreground">{t('wizardSingleHint')}</p>
      </div>
    );
  }

  // Discussion mode timeline
  return (
    <div className="space-y-4">
      <div className="rounded-md border bg-secondary/40 p-3">
        <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">
          <Mic className="size-3.5 text-primary" strokeWidth={1.75} />
          {t('wizardMeetingLive')}
        </div>
        {meetingStarted ? (
          <p className="mt-2 text-xs text-muted-foreground">
            {t('wizardParticipants', { count: participants.length })}
            {participants.length > 0
              ? `: ${participants.map((p) => `${p.ownerName} (${p.role})`).join(', ')}`
              : ''}
          </p>
        ) : (
          <p className="mt-2 flex items-center gap-1.5 text-xs text-muted-foreground">
            <Loader2 className="size-3 animate-spin" strokeWidth={1.75} />
            {t('wizardConvening')}
          </p>
        )}
      </div>

      <ol className="space-y-2">
        {speeches.map((s) => (
          <li
            key={s.id}
            className="rounded-md border bg-card p-3 animate-in fade-in slide-in-from-left-2 duration-300"
          >
            <div className="flex items-center gap-1.5 text-xs">
              <CheckCircle2 className="size-3.5 text-[color:var(--color-accent-green)]" strokeWidth={1.75} />
              <span className="font-medium">{s.speakerName}</span>
              <Badge variant={s.role === 'ceo' ? 'default' : 'secondary'} className="capitalize">
                {s.role}
              </Badge>
            </div>
            <p className="mt-1.5 text-sm text-foreground">{s.content}</p>
          </li>
        ))}
        {meetingStarted && !synthesizing && speeches.length < participants.length - 1 && (
          <li className="flex items-center gap-2 rounded-md border border-dashed p-3 text-xs text-muted-foreground">
            <Loader2 className="size-3.5 animate-spin text-primary" strokeWidth={1.75} />
            {t('wizardSpeakerThinking')}
          </li>
        )}
        {synthesizing && (
          <li className="flex items-center gap-2 rounded-md border border-primary/40 bg-primary/5 p-3 text-xs text-primary animate-in fade-in duration-300">
            <Loader2 className="size-3.5 animate-spin" strokeWidth={1.75} />
            {t('wizardSynthesizing')}
          </li>
        )}
        {!meetingStarted && (
          <li className="flex items-center gap-2 rounded-md border border-dashed p-3 text-xs text-muted-foreground">
            <CircleDashed className="size-3.5" strokeWidth={1.75} />
            {t('wizardWaitingMeeting')}
          </li>
        )}
      </ol>
    </div>
  );
}

const PREVIEW_TYPE_TONE: Record<SopNodeType, string> = {
  start: 'border-[color:var(--color-accent-green)]',
  end: 'border-[color:var(--color-accent-red)]',
  serial: 'border-border',
  parallel: 'border-[color:var(--color-accent-blue)]',
  race: 'border-[color:var(--color-accent-blue)]',
  review_gate: 'border-primary',
  approval_gate: 'border-primary',
};

function PreviewNode({ data, type }: NodeProps<Node<{ label: string; agentCount: number }>>) {
  const nodeType = (type ?? 'serial') as SopNodeType;
  return (
    <div className={cn('min-w-[140px] rounded-md border bg-card px-2 py-1.5 text-xs shadow-xs', PREVIEW_TYPE_TONE[nodeType])}>
      {nodeType !== 'start' ? <Handle type="target" position={Position.Top} className="!h-1.5 !w-1.5 !bg-primary" /> : null}
      <div className="font-medium">{data.label}</div>
      {data.agentCount > 0 ? (
        <div className="text-[10px] text-muted-foreground">{data.agentCount} agent</div>
      ) : null}
      {nodeType !== 'end' ? <Handle type="source" position={Position.Bottom} className="!h-1.5 !w-1.5 !bg-primary" /> : null}
    </div>
  );
}

const PREVIEW_NODE_TYPES = {
  start: PreviewNode,
  end: PreviewNode,
  serial: PreviewNode,
  parallel: PreviewNode,
  race: PreviewNode,
  review_gate: PreviewNode,
  approval_gate: PreviewNode,
} as const;

function StepPreview({ graph, warnings, sopName }: { graph: SopGraph; warnings: string[]; sopName: string }) {
  const t = useTranslations('workflows');
  const nodes = useMemo<Node[]>(
    () =>
      graph.nodes.map((n) => ({
        id: n.id,
        type: n.type,
        position: n.position,
        data: { label: n.data.label, agentCount: n.data.assignedAgentIds?.length ?? 0 },
      })),
    [graph.nodes]
  );
  const edges = useMemo<Edge[]>(
    () =>
      graph.edges.map((e) => ({
        id: e.id,
        source: e.source,
        target: e.target,
        label: e.label,
        type: 'smoothstep',
        labelBgPadding: [4, 2],
        labelBgBorderRadius: 4,
        labelBgStyle: { fill: 'var(--color-card)' },
        labelStyle: { fontSize: 10 },
      })),
    [graph.edges]
  );

  return (
    <div className="space-y-4">
      <div className="rounded-md border bg-secondary/30 p-3">
        <p className="text-xs uppercase tracking-wide text-muted-foreground">{t('wizardSopName')}</p>
        <p className="mt-0.5 text-sm font-medium">{sopName}</p>
      </div>

      {warnings.length > 0 && (
        <div className="flex items-start gap-2 rounded-md border border-amber-300/50 bg-amber-50 p-3 dark:bg-amber-950/30">
          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-700 dark:text-amber-400" strokeWidth={1.75} />
          <ul className="min-w-0 flex-1 space-y-0.5 text-xs text-amber-900 dark:text-amber-200">
            {warnings.map((w, i) => (
              <li key={i}>{w}</li>
            ))}
          </ul>
        </div>
      )}

      <div className="h-[320px] overflow-hidden rounded-md border">
        <ReactFlowProvider>
          <ReactFlow
            nodes={nodes}
            edges={edges}
            nodeTypes={PREVIEW_NODE_TYPES}
            fitView
            nodesDraggable={false}
            nodesConnectable={false}
            elementsSelectable={false}
            proOptions={{ hideAttribution: true }}
            defaultEdgeOptions={{ type: 'smoothstep' }}
          >
            <Background gap={16} color="rgba(176, 174, 165, 0.2)" />
          </ReactFlow>
        </ReactFlowProvider>
      </div>

      <div className="space-y-2">
        <p className="text-xs uppercase tracking-wide text-muted-foreground">
          {t('wizardNodesList', { count: graph.nodes.length })}
        </p>
        <ul className="space-y-1.5 text-xs">
          {graph.nodes.map((n) => (
            <li key={n.id} className="flex items-center gap-2 rounded-md border bg-card px-2 py-1.5">
              <Badge variant="outline" className="text-[10px] capitalize">
                {n.type.replace('_', ' ')}
              </Badge>
              <span className="min-w-0 flex-1 truncate font-medium">{n.data.label}</span>
              <span className="text-muted-foreground">{n.data.assignedAgentIds?.length ?? 0} agent</span>
            </li>
          ))}
        </ul>
      </div>

      <div className="space-y-2">
        <p className="text-xs uppercase tracking-wide text-muted-foreground">
          {t('wizardEdgesList', { count: graph.edges.length })}
        </p>
        <ul className="space-y-1 text-xs text-muted-foreground">
          {graph.edges.map((e) => (
            <li key={e.id} className="font-mono">
              {e.source} → {e.target}
              {e.label ? <span className="ml-2 italic">[{e.label}]</span> : null}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

// ---- SSE consumer --------------------------------------------------------

type SseHandlers = {
  onMeetingStart: (
    participants: Array<{ ownerName: string; role: 'ceo' | 'manager'; title: string | null }>,
    topic: string
  ) => void;
  onSpeech: (speech: { speakerAgentId: string; speakerName: string; role: 'ceo' | 'manager'; content: string }) => void;
  onSynthesisStart: () => void;
  onComplete: (graph: SopGraph, warnings: string[]) => void;
  onError: (message: string) => void;
};

async function consumeSse(stream: ReadableStream<Uint8Array>, signal: AbortSignal, handlers: SseHandlers) {
  const reader = stream.getReader();
  const decoder = new TextDecoder('utf-8');
  let buffer = '';

  try {
    while (true) {
      if (signal.aborted) return;
      const { done, value } = await reader.read();
      if (done) return;
      buffer += decoder.decode(value, { stream: true });

      // SSE frames are separated by \n\n
      let sep = buffer.indexOf('\n\n');
      while (sep !== -1) {
        const frame = buffer.slice(0, sep);
        buffer = buffer.slice(sep + 2);
        sep = buffer.indexOf('\n\n');
        const parsed = parseFrame(frame);
        if (!parsed) continue;
        dispatch(parsed.event, parsed.data, handlers);
      }
    }
  } finally {
    try {
      reader.releaseLock();
    } catch {
      /* */
    }
  }
}

function parseFrame(raw: string): { event: string; data: unknown } | null {
  const lines = raw.split('\n');
  let event = 'message';
  const dataLines: string[] = [];
  for (const line of lines) {
    if (line.startsWith('event:')) event = line.slice(6).trim();
    else if (line.startsWith('data:')) dataLines.push(line.slice(5).trim());
  }
  if (dataLines.length === 0) return null;
  try {
    return { event, data: JSON.parse(dataLines.join('\n')) };
  } catch {
    return null;
  }
}

function dispatch(event: string, data: unknown, handlers: SseHandlers) {
  const d = data as Record<string, unknown>;
  switch (event) {
    case 'meeting_start':
      handlers.onMeetingStart(
        (d.participants as Array<{ ownerName: string; role: 'ceo' | 'manager'; title: string | null }>) ?? [],
        (d.topic as string) ?? ''
      );
      return;
    case 'agent_speech':
      handlers.onSpeech({
        speakerAgentId: (d.speakerAgentId as string) ?? '',
        speakerName: (d.speakerName as string) ?? '',
        role: (d.role as 'ceo' | 'manager') ?? 'manager',
        content: (d.content as string) ?? '',
      });
      return;
    case 'ceo_synthesis_start':
      handlers.onSynthesisStart();
      return;
    case 'complete':
      handlers.onComplete((d.graph as SopGraph) ?? { nodes: [], edges: [] }, (d.warnings as string[]) ?? []);
      return;
    case 'error':
      handlers.onError((d.message as string) ?? 'Unknown error');
      return;
  }
}
