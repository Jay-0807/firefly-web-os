'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BookOpen, Pencil, Plus, Loader2, RotateCw, Save, Trash2, Search } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { ConfirmDialog } from '@/components/organization/confirm-dialog';
import { KnowledgeStatusBadge, type KnowledgeStatus } from '@/components/knowledge/status-badge';
import { UploadDropzone, type UploadedDoc } from '@/components/knowledge/upload-dropzone';
import { MarkdownPreview } from '@/components/skills/markdown-preview';
import { cn, formatRelativeTime } from '@/lib/utils';
import { api } from '@/lib/api-client';
import { humanizeError } from '@/lib/errors';

type KnowledgeDoc = {
  id: string;
  namespace: 'company' | 'department' | 'project';
  title: string;
  content: string;
  createdAt: string;
  status: KnowledgeStatus;
  errorMessage: string | null;
  retrievalCount: number;
  lastRetrievedAt: string | null;
  updatedAt: string;
};

type SearchHit = { id: string; title: string; snippet: string; score: number; namespace: string };

type Namespace = 'all' | 'company' | 'department' | 'project';

export default function KnowledgePage() {
  const t = useTranslations('knowledge');
  const tErr = useTranslations('errors');
  const [ns, setNs] = useState<Namespace>('company');
  const [docs, setDocs] = useState<KnowledgeDoc[]>([]);
  const [loading, setLoading] = useState(true);
  const [createOpen, setCreateOpen] = useState(false);
  const [editDoc, setEditDoc] = useState<KnowledgeDoc | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<SearchHit[] | null>(null);
  const [searching, setSearching] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    const url = ns === 'all' ? '/api/knowledge' : `/api/knowledge?namespace=${ns}`;
    try {
      const data = await api.get<KnowledgeDoc[]>(url);
      setDocs(data);
    } catch {
      /* keep last good list */
    } finally {
      setLoading(false);
    }
  }, [ns]);

  useEffect(() => void load(), [load]);

  // Two-phase embedding polling (design.md §4.7.1). Any doc in `pending` or
  // `embedding` status gets refreshed every 1.5s until it transitions to a
  // terminal state (`ready` / `failed`). Polling pauses while the tab is
  // hidden so we don't burn quota in background tabs.
  const pollingRef = useRef<ReturnType<typeof setInterval> | null>(null);
  useEffect(() => {
    function tick() {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      const pending = docs.filter((d) => d.status === 'pending' || d.status === 'embedding');
      if (pending.length === 0) return;
      // Refresh each pending row individually — cheap GETs, no new endpoint.
      Promise.all(
        pending.map(async (d) => {
          try {
            return await api.get<KnowledgeDoc>(`/api/knowledge/${d.id}`);
          } catch {
            return null;
          }
        }),
      ).then((results) => {
        const updates = results.filter((r): r is KnowledgeDoc => r !== null);
        if (updates.length === 0) return;
        setDocs((prev) =>
          prev.map((d) => {
            const u = updates.find((x) => x.id === d.id);
            return u ? { ...d, ...u } : d;
          }),
        );
      });
    }
    const hasPending = docs.some((d) => d.status === 'pending' || d.status === 'embedding');
    if (hasPending && !pollingRef.current) {
      pollingRef.current = setInterval(tick, 1500);
    } else if (!hasPending && pollingRef.current) {
      clearInterval(pollingRef.current);
      pollingRef.current = null;
    }
    return () => {
      if (pollingRef.current) {
        clearInterval(pollingRef.current);
        pollingRef.current = null;
      }
    };
  }, [docs]);

  async function reindex(docId: string) {
    try {
      await api.post(`/api/knowledge/${docId}/reindex`);
      toast.success(t('reindexStarted'));
      // Flip status locally so the polling loop picks it up immediately.
      setDocs((prev) =>
        prev.map((d) => (d.id === docId ? { ...d, status: 'pending', errorMessage: null } : d)),
      );
    } catch (e) {
      toast.error(t('reindexError'), { description: tErr(humanizeError(e)) });
    }
  }

  async function runSearch() {
    if (!searchQuery.trim()) {
      setSearchResults(null);
      return;
    }
    setSearching(true);
    try {
      const data = await api.post<SearchHit[]>('/api/knowledge/search', {
        query: searchQuery,
        namespace: ns === 'all' ? undefined : ns,
        topK: 10,
      });
      setSearchResults(data);
    } catch {
      /* keep previous results on error */
    } finally {
      setSearching(false);
    }
  }

  // Fix for critique §2 P1: cross-namespace search results used to call
  // `docs.find(d => d.id === id)` which silently returned undefined when the
  // match lived in a namespace not currently loaded. We now fetch the full
  // doc by id on click, so opening a search hit always works.
  async function openDocById(docId: string) {
    try {
      const data = await api.get<KnowledgeDoc>(`/api/knowledge/${docId}`);
      setEditDoc(data);
    } catch (e) {
      toast.error(t('openError'), { description: tErr(humanizeError(e)) });
    }
  }

  function onUploaded(doc: UploadedDoc) {
    // Optimistically prepend a skeleton row — full fields will arrive via the
    // polling loop. This gives the user instant feedback that their upload
    // landed, without waiting for the list to refetch.
    setDocs((prev) => [
      {
        id: doc.id,
        namespace: doc.namespace,
        title: doc.title,
        content: '',
        createdAt: doc.createdAt,
        status: doc.status,
        errorMessage: null,
        retrievalCount: 0,
        lastRetrievedAt: null,
        updatedAt: doc.createdAt,
      },
      ...prev,
    ]);
    toast.success(t('uploadQueued', { name: doc.title }));
  }

  return (
    <div className="flex h-full flex-col">
      <header className="flex h-14 shrink-0 items-center justify-between border-b bg-card px-6">
        <div className="min-w-0">
          <h1 className="font-serif text-lg leading-tight tracking-tight">{t('title')}</h1>
          <p className="truncate text-[11px] text-muted-foreground">{t('subtitle')}</p>
        </div>
        <Button variant="outline" onClick={() => setCreateOpen(true)}>
          <Pencil className="size-4" strokeWidth={1.75} /> {t('writeManually')}
        </Button>
      </header>

      <div className="flex items-center gap-2 border-b bg-card/60 px-4 py-2">
        {(['all', 'company', 'department', 'project'] as Namespace[]).map((v) => (
          <Button
            key={v}
            variant="ghost"
            size="sm"
            onClick={() => {
              setNs(v);
              setSearchResults(null);
            }}
            className={cn(
              'h-7 capitalize text-xs',
              ns === v ? 'bg-secondary text-foreground' : 'text-muted-foreground',
            )}
          >
            {t(`tab${v.charAt(0).toUpperCase() + v.slice(1)}` as 'tabAll' | 'tabCompany' | 'tabDepartment' | 'tabProject')}
          </Button>
        ))}
        <div className="relative ml-auto w-80">
          <Search
            className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground"
            strokeWidth={1.75}
          />
          <Input
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={t('searchPlaceholder')}
            className="h-7 pl-8 text-sm"
            onKeyDown={(e) => {
              if (e.key === 'Enter') void runSearch();
            }}
          />
        </div>
        <Button
          size="sm"
          variant={searchResults ? 'default' : 'outline'}
          onClick={() => (searchResults ? setSearchResults(null) : runSearch())}
          disabled={searching}
          className="h-7"
        >
          {searching ? (
            <Loader2 className="size-3.5 animate-spin" strokeWidth={1.75} />
          ) : searchResults ? (
            t('backToList')
          ) : (
            t('runSearch')
          )}
        </Button>
      </div>

      {/* Upload strip — contract hard requirement (polish-plan §7) */}
      <div className="border-b bg-card/30 px-6 py-3">
        <UploadDropzone
          namespace={ns === 'all' ? 'company' : ns}
          onUploaded={onUploaded}
        />
      </div>

      <div className="flex-1 overflow-auto p-6">
        {searchResults ? (
          <SearchResultList results={searchResults} onOpen={openDocById} />
        ) : loading ? (
          <div className="flex items-center justify-center py-20 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" strokeWidth={1.75} />
          </div>
        ) : docs.length === 0 ? (
          <EmptyState onCreate={() => setCreateOpen(true)} />
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {docs.map((d) => (
              <DocCard key={d.id} doc={d} onOpen={() => setEditDoc(d)} onRetry={() => reindex(d.id)} />
            ))}
          </div>
        )}
      </div>

      <CreateDoc
        open={createOpen}
        defaultNamespace={ns === 'all' ? 'company' : ns}
        onOpenChange={setCreateOpen}
        onCreated={(newDoc) => {
          setCreateOpen(false);
          // Prepend the new row optimistically so the user sees it land with
          // the `pending` badge instead of waiting for a full list refetch.
          setDocs((prev) => [newDoc, ...prev]);
          toast.success(t('saveQueued'));
        }}
      />
      <EditDoc
        open={!!editDoc}
        doc={editDoc}
        onOpenChange={(v) => {
          if (!v) setEditDoc(null);
        }}
        onSaved={(updated) => {
          // Merge the returned fields (status flipped to pending if content
          // changed) into the local list so the polling loop can take over.
          setDocs((prev) => prev.map((d) => (d.id === updated.id ? { ...d, ...updated } : d)));
          setEditDoc(null);
          toast.success(t('saveSuccess'));
        }}
        onDeleted={(id) => {
          setDocs((prev) => prev.filter((d) => d.id !== id));
          setEditDoc(null);
          toast.success(t('deleteSuccess'));
        }}
      />
    </div>
  );
}

function DocCard({
  doc,
  onOpen,
  onRetry,
}: {
  doc: KnowledgeDoc;
  onOpen: () => void;
  onRetry: () => void;
}) {
  const t = useTranslations('knowledge');
  const retrieval = useMemo(() => {
    if (doc.retrievalCount <= 0) return t('notYetRetrieved');
    const when = doc.lastRetrievedAt ? formatRelativeTime(doc.lastRetrievedAt) : '';
    return t('retrievalLine', { count: doc.retrievalCount, when });
  }, [doc.retrievalCount, doc.lastRetrievedAt, t]);

  return (
    <Card
      className="cursor-pointer transition-colors hover:bg-secondary/60"
      onClick={onOpen}
    >
      <CardContent className="p-4">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <BookOpen className="size-4 text-primary" strokeWidth={1.75} />
              <h3 className="truncate font-medium">{doc.title}</h3>
            </div>
            <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">
              {doc.content ? doc.content.slice(0, 160) : t('contentLoading')}
            </p>
          </div>
          <div className="flex shrink-0 flex-col items-end gap-1">
            <KnowledgeStatusBadge status={doc.status} />
            <Badge variant="outline" className="px-1.5 py-0 text-[10px] capitalize">
              {doc.namespace}
            </Badge>
          </div>
        </div>
        <div className="mt-3 flex items-center justify-between gap-2 text-[11px] text-muted-foreground">
          <span>{formatRelativeTime(doc.createdAt)}</span>
          <span className="truncate">{retrieval}</span>
        </div>
        {doc.status === 'failed' ? (
          <div className="mt-2 flex items-start gap-2 rounded-md border border-destructive/40 bg-destructive/5 px-2 py-1.5 text-[11px]">
            <span className="line-clamp-2 flex-1 text-destructive">
              {doc.errorMessage ?? t('status.failed')}
            </span>
            <Button
              variant="outline"
              size="sm"
              className="h-6 shrink-0 px-2 text-[11px]"
              onClick={(e) => {
                e.stopPropagation();
                onRetry();
              }}
            >
              <RotateCw className="size-3" strokeWidth={1.75} /> {t('retry')}
            </Button>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}

function EmptyState({ onCreate }: { onCreate: () => void }) {
  const t = useTranslations('knowledge');
  return (
    <div className="flex flex-col items-center justify-center gap-3 py-20 text-center text-sm text-muted-foreground">
      <BookOpen className="size-8 text-primary" strokeWidth={1.5} />
      <p className="font-medium text-foreground">{t('emptyTitle')}</p>
      <p className="max-w-md text-xs">{t('emptyBody')}</p>
      <Button onClick={onCreate} className="mt-2" variant="outline">
        <Plus className="size-4" strokeWidth={1.75} /> {t('emptyCreate')}
      </Button>
    </div>
  );
}

function SearchResultList({
  results,
  onOpen,
}: {
  results: Array<{ id: string; title: string; snippet: string; score: number; namespace: string }>;
  onOpen: (id: string) => void;
}) {
  const t = useTranslations('knowledge');
  if (results.length === 0) {
    return <p className="py-20 text-center text-sm text-muted-foreground">{t('noResults')}</p>;
  }
  return (
    <ul className="space-y-2">
      {results.map((r) => (
        <li key={r.id}>
          <button
            onClick={() => onOpen(r.id)}
            className="w-full rounded-md border bg-card p-4 text-left transition-colors hover:bg-secondary/60"
          >
            <div className="flex items-center gap-2">
              <BookOpen className="size-4 text-primary" strokeWidth={1.75} />
              <h3 className="flex-1 truncate font-medium">{r.title}</h3>
              <Badge variant="outline" className="capitalize">
                {r.namespace}
              </Badge>
              <Badge variant="secondary">{t('relevance', { pct: Math.round(r.score * 100) })}</Badge>
            </div>
            <p className="mt-1 line-clamp-3 text-xs text-muted-foreground">{r.snippet}</p>
          </button>
        </li>
      ))}
    </ul>
  );
}

function CreateDoc({
  open,
  defaultNamespace,
  onOpenChange,
  onCreated,
}: {
  open: boolean;
  defaultNamespace: 'company' | 'department' | 'project';
  onOpenChange: (v: boolean) => void;
  onCreated: (doc: KnowledgeDoc) => void;
}) {
  const t = useTranslations('knowledge');
  const tCommon = useTranslations('common');
  const tErr = useTranslations('errors');
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [namespace, setNamespace] = useState<'company' | 'department' | 'project'>(defaultNamespace);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) setNamespace(defaultNamespace);
  }, [open, defaultNamespace]);

  async function save() {
    if (!title.trim() || !content.trim() || saving) return;
    setSaving(true);
    try {
      const row = await api.post<KnowledgeDoc>('/api/knowledge', { namespace, title, content });
      const optimistic: KnowledgeDoc = {
        id: row.id,
        namespace: row.namespace,
        title: row.title,
        content,
        createdAt: row.createdAt,
        status: row.status ?? 'pending',
        errorMessage: row.errorMessage ?? null,
        retrievalCount: row.retrievalCount ?? 0,
        lastRetrievedAt: row.lastRetrievedAt ?? null,
        updatedAt: row.updatedAt ?? row.createdAt,
      };
      setTitle('');
      setContent('');
      onCreated(optimistic);
    } catch (e) {
      toast.error(t('saveError'), { description: tErr(humanizeError(e)) });
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>{t('newTitle')}</DialogTitle>
          <DialogDescription>{t('newDesc')}</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1.5">
            <label className="text-sm font-medium">{t('namespace')}</label>
            <div className="flex gap-1.5">
              {(['company', 'department', 'project'] as const).map((v) => (
                <Button
                  key={v}
                  type="button"
                  size="sm"
                  variant={namespace === v ? 'default' : 'outline'}
                  onClick={() => setNamespace(v)}
                  className="capitalize"
                >
                  {t(`tab${v.charAt(0).toUpperCase() + v.slice(1)}` as 'tabCompany' | 'tabDepartment' | 'tabProject')}
                </Button>
              ))}
            </div>
          </div>
          <div className="space-y-1.5">
            <label className="text-sm font-medium">{t('docTitle')}</label>
            <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder={t('docTitlePlaceholder')} />
          </div>
          <div className="space-y-1.5">
            <label className="text-sm font-medium">{t('content')}</label>
            <ContentEditor content={content} setContent={setContent} />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {tCommon('cancel')}
          </Button>
          <Button onClick={save} disabled={!title.trim() || !content.trim() || saving}>
            <Save className="size-3.5" strokeWidth={1.75} /> {saving ? t('creating') : tCommon('create')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function EditDoc({
  open,
  doc,
  onOpenChange,
  onSaved,
  onDeleted,
}: {
  open: boolean;
  doc: KnowledgeDoc | null;
  onOpenChange: (v: boolean) => void;
  onSaved: (updated: KnowledgeDoc) => void;
  onDeleted: (id: string) => void;
}) {
  const t = useTranslations('knowledge');
  const tCommon = useTranslations('common');
  const tErr = useTranslations('errors');
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);

  useEffect(() => {
    if (doc) {
      setTitle(doc.title);
      setContent(doc.content);
    }
  }, [doc]);

  if (!doc) return null;

  async function save() {
    if (!doc || saving) return;
    setSaving(true);
    try {
      const row = await api.patch<KnowledgeDoc>(`/api/knowledge/${doc.id}`, { title, content });
      onSaved({
        ...doc,
        title: row.title,
        content,
        status: row.status ?? doc.status,
        errorMessage: row.errorMessage ?? null,
        updatedAt: row.updatedAt ?? new Date().toISOString(),
      });
    } catch (e) {
      toast.error(t('saveError'), { description: tErr(humanizeError(e)) });
    } finally {
      setSaving(false);
    }
  }
  async function remove() {
    if (!doc || deleting) return;
    setDeleting(true);
    try {
      await api.delete(`/api/knowledge/${doc.id}`);
      onDeleted(doc.id);
    } catch (e) {
      toast.error(t('deleteError'), { description: tErr(humanizeError(e)) });
    } finally {
      setDeleting(false);
      setConfirmDeleteOpen(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <BookOpen className="size-4 text-primary" strokeWidth={1.75} /> {t('editTitle')}
          </DialogTitle>
          <DialogDescription className="flex items-center gap-2">
            <Badge variant="outline" className="capitalize">
              {doc.namespace === 'company' ? t('tabCompany') : doc.namespace === 'department' ? t('tabDepartment') : t('tabProject')}
            </Badge>
            <KnowledgeStatusBadge status={doc.status} />
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <Input value={title} onChange={(e) => setTitle(e.target.value)} />
          <ContentEditor content={content} setContent={setContent} />
        </div>
        <DialogFooter>
          <Button
            variant="outline"
            onClick={() => setConfirmDeleteOpen(true)}
            disabled={deleting}
            className="text-destructive"
          >
            <Trash2 className="size-3.5" strokeWidth={1.75} /> {deleting ? tCommon('deleting') : tCommon('delete')}
          </Button>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {tCommon('close')}
          </Button>
          <Button onClick={save} disabled={saving}>
            <Save className="size-3.5" strokeWidth={1.75} /> {saving ? t('saving') : tCommon('save')}
          </Button>
        </DialogFooter>

        <ConfirmDialog
          open={confirmDeleteOpen}
          onOpenChange={setConfirmDeleteOpen}
          title={t('deleteTitle')}
          description={t('deleteBody', { title: doc.title })}
          confirmLabel={tCommon('delete')}
          cancelLabel={tCommon('cancel')}
          destructive
          onConfirm={remove}
        />
      </DialogContent>
    </Dialog>
  );
}

// Edit / Preview tabs (critique §4 P1 #4). The preview uses the same
// lightweight markdown renderer the skills editor uses, so users see the
// same chunk boundaries agents will get during RAG retrieval.
function ContentEditor({
  content,
  setContent,
}: {
  content: string;
  setContent: (v: string) => void;
}) {
  const t = useTranslations('knowledge');
  return (
    <Tabs defaultValue="edit">
      <TabsList>
        <TabsTrigger value="edit">{t('editTab')}</TabsTrigger>
        <TabsTrigger value="preview">{t('previewTab')}</TabsTrigger>
      </TabsList>
      <TabsContent value="edit">
        <textarea
          rows={14}
          value={content}
          onChange={(e) => setContent(e.target.value)}
          className="w-full resize-none rounded-md border bg-background p-3 font-mono text-xs focus:outline-none focus:ring-2 focus:ring-ring"
        />
      </TabsContent>
      <TabsContent value="preview">
        <div className="max-h-[360px] min-h-[200px] overflow-auto rounded-md border bg-background p-3">
          {content.trim() ? (
            <MarkdownPreview source={content} />
          ) : (
            <p className="py-10 text-center text-xs text-muted-foreground">{t('previewEmpty')}</p>
          )}
        </div>
      </TabsContent>
    </Tabs>
  );
}
