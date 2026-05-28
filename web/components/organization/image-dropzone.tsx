'use client';

import { useCallback, useRef, useState } from 'react';
import Image from 'next/image';
import { Upload, X, ImageIcon, Loader2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import { compressImageForUpload, formatBytes } from '@/lib/utils/image';
import { cn } from '@/lib/utils';

const ACCEPTED = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'];
const MAX_INPUT_BYTES = 8 * 1024 * 1024;

export type CompressedImage = {
  dataUrl: string;
  width: number;
  height: number;
  bytes: number;
  type: string;
  originalName: string;
};

export function ImageDropzone({
  value,
  onChange,
  onError,
}: {
  value: CompressedImage | null;
  onChange: (img: CompressedImage | null) => void;
  onError: (msg: string | null) => void;
}) {
  const t = useTranslations('organization');
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [compressing, setCompressing] = useState(false);

  const handleFile = useCallback(
    async (file: File) => {
      onError(null);
      if (!ACCEPTED.includes(file.type)) {
        onError(t('imageInvalid'));
        return;
      }
      if (file.size > MAX_INPUT_BYTES) {
        onError(t('imageTooLarge'));
        return;
      }
      setCompressing(true);
      try {
        const compressed = await compressImageForUpload(file);
        onChange({ ...compressed, originalName: file.name });
      } catch (err) {
        onError(err instanceof Error ? err.message : String(err));
      } finally {
        setCompressing(false);
      }
    },
    [onChange, onError, t]
  );

  function onDrop(e: React.DragEvent) {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) void handleFile(file);
  }

  function openPicker() {
    inputRef.current?.click();
  }

  if (value) {
    return (
      <div className="flex items-start gap-3 rounded-md border bg-background p-3">
        <div className="relative h-24 w-32 shrink-0 overflow-hidden rounded border bg-muted">
          <Image
            src={value.dataUrl}
            alt={value.originalName}
            fill
            sizes="128px"
            className="object-contain"
            unoptimized
          />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5 text-sm">
            <ImageIcon className="size-3.5 shrink-0 text-primary" strokeWidth={1.75} />
            <span className="truncate font-medium">{value.originalName}</span>
          </div>
          <div className="mt-1 text-xs text-muted-foreground">
            {t('imageCompressed', { width: value.width, height: value.height, size: formatBytes(value.bytes) })}
          </div>
          <div className="mt-2 flex gap-1.5">
            <Button size="sm" variant="outline" onClick={openPicker} disabled={compressing}>
              {t('imageReplace')}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => onChange(null)}
              disabled={compressing}
              className="text-destructive"
            >
              <X className="size-3.5" strokeWidth={1.75} />
              {t('imageRemove')}
            </Button>
          </div>
        </div>
        <input
          ref={inputRef}
          type="file"
          accept={ACCEPTED.join(',')}
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void handleFile(f);
            e.target.value = '';
          }}
        />
      </div>
    );
  }

  return (
    <div
      onDragEnter={(e) => {
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={(e) => {
        e.preventDefault();
        setDragging(false);
      }}
      onDragOver={(e) => e.preventDefault()}
      onDrop={onDrop}
      onClick={openPicker}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          openPicker();
        }
      }}
      role="button"
      tabIndex={0}
      className={cn(
        'flex cursor-pointer flex-col items-center justify-center gap-2 rounded-md border-2 border-dashed bg-background px-6 py-10 text-center transition-colors',
        dragging ? 'border-primary bg-primary/5' : 'border-border hover:border-primary/60'
      )}
    >
      {compressing ? (
        <>
          <Loader2 className="size-5 animate-spin text-primary" strokeWidth={1.75} />
          <p className="text-sm text-muted-foreground">{t('imageCompressing')}</p>
        </>
      ) : (
        <>
          <Upload className="size-6 text-primary" strokeWidth={1.5} />
          <p className="text-sm font-medium">{t('imageDropTitle')}</p>
          <p className="text-xs text-muted-foreground">{t('imageDropHint')}</p>
        </>
      )}
      <input
        ref={inputRef}
        type="file"
        accept={ACCEPTED.join(',')}
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void handleFile(f);
          e.target.value = '';
        }}
      />
    </div>
  );
}
