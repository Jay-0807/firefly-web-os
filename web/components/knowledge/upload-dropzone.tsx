'use client';

import { useCallback, useRef, useState } from 'react';
import { CloudUpload, FileText, Loader2, RotateCw, X } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

// Upload dropzone with per-file progress bar + cancel (polish-plan §7
// contract hard requirement #1; ui.md §10.1).
//
// Why XHR and not fetch:
//   The Fetch API deliberately omits upload progress tracking. Chrome 105+
//   supports ReadableStream request bodies (HTTP/2 half-duplex only), but
//   Firefox does not. In April 2026 XMLHttpRequest + `xhr.upload.onprogress`
//   is still the only cross-browser way to render a real progress bar.
//   This is not a downgrade — it's the current reality. (See WebSearch
//   audit in docs/critique/knowledge.md implementation log.)
//
// Cancellation uses `xhr.abort()` which triggers the `abort` event and stops
// the in-flight upload immediately.

type Task = {
  id: string;
  file: File;
  percent: number;
  status: 'uploading' | 'done' | 'error' | 'aborted';
  error?: string;
  xhr?: XMLHttpRequest;
};

export type UploadedDoc = {
  id: string;
  namespace: 'company' | 'department' | 'project';
  title: string;
  createdAt: string;
  status: 'pending' | 'embedding' | 'ready' | 'failed';
};

const ACCEPT = '.md,.markdown,.txt';
const MAX_BYTES = 5 * 1024 * 1024;

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(2)} MB`;
}

export function UploadDropzone({
  namespace,
  onUploaded,
}: {
  namespace: 'company' | 'department' | 'project';
  onUploaded: (doc: UploadedDoc) => void;
}) {
  const t = useTranslations('knowledge.upload');
  const inputRef = useRef<HTMLInputElement>(null);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [dragOver, setDragOver] = useState(false);

  const startUpload = useCallback(
    (file: File) => {
      if (file.size > MAX_BYTES) {
        toast.error(t('tooLarge', { name: file.name }));
        return;
      }
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      const xhr = new XMLHttpRequest();
      const fd = new FormData();
      fd.append('file', file);
      fd.append('namespace', namespace);

      setTasks((prev) => [...prev, { id, file, percent: 0, status: 'uploading', xhr }]);

      xhr.upload.onprogress = (e) => {
        if (!e.lengthComputable) return;
        const pct = Math.min(100, Math.round((e.loaded / e.total) * 100));
        setTasks((prev) => prev.map((tk) => (tk.id === id ? { ...tk, percent: pct } : tk)));
      };
      xhr.onload = () => {
        if (xhr.status >= 200 && xhr.status < 300) {
          try {
            const body = JSON.parse(xhr.responseText);
            if (body?.data) {
              setTasks((prev) =>
                prev.map((tk) => (tk.id === id ? { ...tk, status: 'done', percent: 100 } : tk)),
              );
              onUploaded(body.data as UploadedDoc);
              // Fade the row out of the dropzone after a beat so the list
              // shows the new card as the canonical signal.
              setTimeout(() => {
                setTasks((prev) => prev.filter((tk) => tk.id !== id));
              }, 1200);
              return;
            }
          } catch {
            /* fall through to error */
          }
        }
        // Try to surface the server error message; fall back to HTTP status.
        let errMsg = `HTTP ${xhr.status}`;
        try {
          const body = JSON.parse(xhr.responseText);
          if (body?.error?.message) errMsg = body.error.message;
        } catch {
          /* ignore */
        }
        setTasks((prev) =>
          prev.map((tk) => (tk.id === id ? { ...tk, status: 'error', error: errMsg } : tk)),
        );
      };
      xhr.onerror = () => {
        setTasks((prev) =>
          prev.map((tk) =>
            tk.id === id ? { ...tk, status: 'error', error: t('networkError') } : tk,
          ),
        );
      };
      xhr.onabort = () => {
        setTasks((prev) =>
          prev.map((tk) => (tk.id === id ? { ...tk, status: 'aborted' } : tk)),
        );
      };

      xhr.open('POST', '/api/knowledge/upload');
      xhr.withCredentials = true;
      xhr.send(fd);
    },
    [namespace, onUploaded, t],
  );

  const cancelTask = (id: string) => {
    setTasks((prev) => {
      const tk = prev.find((x) => x.id === id);
      if (tk?.xhr && tk.status === 'uploading') tk.xhr.abort();
      return prev.filter((x) => x.id !== id);
    });
  };

  const retryTask = (id: string) => {
    const tk = tasks.find((x) => x.id === id);
    if (!tk) return;
    setTasks((prev) => prev.filter((x) => x.id !== id));
    startUpload(tk.file);
  };

  const pickFiles = () => inputRef.current?.click();
  const onFiles = (files: FileList | null) => {
    if (!files) return;
    for (const f of Array.from(files)) startUpload(f);
    if (inputRef.current) inputRef.current.value = '';
  };

  return (
    <div className="space-y-2">
      <button
        type="button"
        onClick={pickFiles}
        onDragOver={(e) => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragOver(false);
          onFiles(e.dataTransfer.files);
        }}
        className={cn(
          'flex w-full items-center gap-3 rounded-md border border-dashed bg-card/40 px-4 py-3 text-left transition-colors',
          'hover:bg-secondary/60',
          dragOver && 'border-primary bg-primary/5',
        )}
      >
        <CloudUpload className="size-5 shrink-0 text-primary" strokeWidth={1.75} />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium">{t('title')}</p>
          <p className="truncate text-[11px] text-muted-foreground">{t('hint')}</p>
        </div>
        <span className="shrink-0 text-[11px] text-muted-foreground">{t('comingSoon')}</span>
      </button>
      <input
        ref={inputRef}
        type="file"
        accept={ACCEPT}
        multiple
        className="hidden"
        onChange={(e) => onFiles(e.target.files)}
      />

      {tasks.length > 0 ? (
        <ul className="space-y-1.5">
          {tasks.map((tk) => (
            <li
              key={tk.id}
              className={cn(
                'flex items-center gap-2 rounded-md border bg-card/40 px-3 py-2',
                tk.status === 'error' && 'border-destructive/50 bg-destructive/5',
              )}
            >
              <FileText className="size-3.5 shrink-0 text-muted-foreground" strokeWidth={1.75} />
              <div className="min-w-0 flex-1">
                <div className="flex items-baseline gap-2">
                  <span className="truncate text-xs font-medium">{tk.file.name}</span>
                  <span className="shrink-0 text-[10px] text-muted-foreground">
                    {formatSize(tk.file.size)}
                  </span>
                  {tk.status === 'uploading' ? (
                    <span className="ml-auto shrink-0 text-[10px] tabular-nums text-muted-foreground">
                      {tk.percent}%
                    </span>
                  ) : null}
                </div>
                {tk.status === 'uploading' ? (
                  <div className="mt-1 h-1 w-full overflow-hidden rounded-full bg-muted">
                    <div
                      className="h-full rounded-full bg-primary transition-[width]"
                      style={{ width: `${tk.percent}%` }}
                    />
                  </div>
                ) : null}
                {tk.status === 'error' ? (
                  <p className="mt-0.5 line-clamp-2 text-[10px] text-destructive">{tk.error}</p>
                ) : null}
              </div>
              {tk.status === 'uploading' ? (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => cancelTask(tk.id)}
                  className="h-7 shrink-0 px-2 text-[11px] text-muted-foreground hover:text-foreground"
                >
                  <X className="size-3" strokeWidth={1.75} /> {t('cancel')}
                </Button>
              ) : tk.status === 'error' ? (
                <div className="flex shrink-0 items-center gap-1">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => retryTask(tk.id)}
                    className="h-7 px-2 text-[11px]"
                  >
                    <RotateCw className="size-3" strokeWidth={1.75} /> {t('retry')}
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setTasks((prev) => prev.filter((x) => x.id !== tk.id))}
                    className="h-7 px-2 text-[11px] text-muted-foreground hover:text-foreground"
                  >
                    <X className="size-3" strokeWidth={1.75} />
                  </Button>
                </div>
              ) : tk.status === 'done' ? (
                <Loader2 className="size-3 shrink-0 animate-spin text-emerald-500" strokeWidth={2} />
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
