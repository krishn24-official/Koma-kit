import { Download, FileDown, ImagePlus, Trash2, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Field, TextInput } from '@/components/ui/Field';
import { HiddenFileInput } from '@/components/ui/HiddenFileInput';
import { IconButton } from '@/components/ui/IconButton';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { t as tNow, useT } from '@/i18n';
import { useUiStore } from '@/store/useUiStore';
import { downloadBlob } from '@/utils/download';
import { canSaveWebp, encodeToFit, type LossyType } from '@/utils/fitBytes';

const TARGETS = [20, 50, 100, 200, 500, 1024] as const;
const LONGEST: ReadonlyArray<{ value: number; label: string }> = [
  { value: 0, label: 'Same' },
  { value: 2048, label: '2048' },
  { value: 1280, label: '1280' },
  { value: 800, label: '800' },
];

const kb = (bytes: number) =>
  bytes >= 1024 * 1024
    ? `${(bytes / 1024 / 1024).toFixed(2)} MB`
    : `${Math.round(bytes / 1024)} KB`;

interface Item {
  id: number;
  file: File;
  image: ImageBitmap | null;
  /** The smaller file, once made. */
  result: { blob: Blob; width: number; height: number; kept: boolean } | null;
  error: string;
}

let nextId = 1;

/** Name for the smaller file: the same name with the new ending. */
function outName(name: string, type: LossyType, kept: boolean, original: File) {
  if (kept) return original.name;
  const base = name.replace(/\.[^.]+$/, '') || 'picture';
  return `${base}-small.${type === 'image/webp' ? 'webp' : 'jpg'}`;
}

/**
 * Compress images: each picture saved under a chosen file size (e.g. 100 KB), as JPG or
 * WebP, optionally fewer pixels too. Everything happens on the device.
 */
export function CompressImageDialog() {
  const open = useUiStore((s) => s.compressImage);
  const t = useT();
  const [items, setItems] = useState<Item[]>([]);
  const [target, setTarget] = useState<number>(100);
  const [custom, setCustom] = useState('');
  const [type, setType] = useState<LossyType>('image/jpeg');
  const [longest, setLongest] = useState(0);
  const [working, setWorking] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const webp = useMemo(() => (open ? canSaveWebp() : false), [open]);
  // The newest list, for the loop below (which shouldn't restart when results arrive).
  const itemsRef = useRef(items);
  useEffect(() => {
    itemsRef.current = items;
  });

  const close = () => {
    items.forEach((i) => i.image?.close());
    setItems([]);
    useUiStore.getState().setCompressImage(false);
  };

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') useUiStore.getState().setCompressImage(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  // Pictures shared to the app start the list.
  const startFiles = useUiStore((s) => s.compressFiles);
  useEffect(() => {
    if (!open || !startFiles) return;
    useUiStore.setState({ compressFiles: null });
    const pictures = startFiles.filter((f) => f.type.startsWith('image/'));
    setItems((list) => [
      ...list,
      ...pictures.map((file) => ({ id: nextId++, file, image: null, result: null, error: '' })),
    ]);
  }, [open, startFiles]);

  const customKb = Number(custom);
  const maxKb = custom.trim() !== '' && customKb > 0 ? customKb : target;

  // Every picture is made again (one after another) when a setting changes.
  const pending = items.map((i) => i.id).join(',');
  useEffect(() => {
    if (!open || pending === '') return;
    let cancelled = false;
    const timer = window.setTimeout(() => {
      void (async () => {
        setWorking(true);
        const ids = pending.split(',').map(Number);
        for (const id of ids) {
          if (cancelled) return;
          const item = itemsRef.current.find((i) => i.id === id);
          if (!item) continue;
          try {
            const image =
              item.image ??
              (await createImageBitmap(item.file, { imageOrientation: 'from-image' }));
            const k = longest > 0 ? Math.min(1, longest / Math.max(image.width, image.height)) : 1;
            const size = {
              width: Math.max(1, Math.round(image.width * k)),
              height: Math.max(1, Math.round(image.height * k)),
            };
            const maxBytes = maxKb * 1024;
            const sameType = item.file.type === type;
            let result: Item['result'];
            if (sameType && k === 1 && item.file.size <= maxBytes) {
              // Already small enough: kept as it is.
              result = { blob: item.file, ...size, kept: true };
            } else {
              const fit = await encodeToFit(
                (w, h) => {
                  const canvas = document.createElement('canvas');
                  canvas.width = w;
                  canvas.height = h;
                  const ctx = canvas.getContext('2d')!;
                  // JPG has no see-through parts: white behind them.
                  if (type === 'image/jpeg') {
                    ctx.fillStyle = '#ffffff';
                    ctx.fillRect(0, 0, w, h);
                  }
                  ctx.imageSmoothingQuality = 'high';
                  ctx.drawImage(image, 0, 0, w, h);
                  return canvas;
                },
                size,
                type,
                maxBytes,
                0.92,
              );
              result = {
                blob: new Blob([fit.bytes], { type }),
                width: fit.width,
                height: fit.height,
                kept: false,
              };
            }
            if (cancelled) return;
            setItems((list) =>
              list.map((i) => (i.id === id ? { ...i, image, result, error: '' } : i)),
            );
          } catch (error) {
            if (cancelled) return;
            setItems((list) =>
              list.map((i) =>
                i.id === id
                  ? {
                      ...i,
                      result: null,
                      error:
                        error instanceof Error && /small enough/.test(error.message)
                          ? "Can't get this one that small"
                          : "Couldn't open this picture",
                    }
                  : i,
              ),
            );
          }
        }
        if (!cancelled) setWorking(false);
      })();
    }, 300);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      setWorking(false);
    };
  }, [open, pending, maxKb, type, longest]);

  if (!open) return null;

  const add = (files: File[]) => {
    const pictures = files.filter((f) => f.type.startsWith('image/'));
    if (pictures.length < files.length) {
      useUiStore.getState().showToast(tNow('Only pictures can be compressed here'), 'info');
    }
    setItems((list) => [
      ...list,
      ...pictures.map((file) => ({ id: nextId++, file, image: null, result: null, error: '' })),
    ]);
  };

  const remove = (id: number) =>
    setItems((list) => {
      list.find((i) => i.id === id)?.image?.close();
      return list.filter((i) => i.id !== id);
    });

  const files = items
    .filter((i) => i.result)
    .map(
      (i) =>
        new File([i.result!.blob], outName(i.file.name, type, i.result!.kept, i.file), {
          type: i.result!.blob.type,
        }),
    );

  const saveAll = () => {
    if (files.length === 1) downloadBlob(files[0]!, files[0]!.name);
    // Browsers block several downloads at once: each gets its own Save button.
    else if (files.length > 1) useUiStore.getState().setReadyToShare(files);
  };

  const before = items.reduce((sum, i) => sum + i.file.size, 0);
  const after = items.reduce((sum, i) => sum + (i.result?.blob.size ?? 0), 0);
  const allDone = items.length > 0 && items.every((i) => i.result || i.error);

  return (
    <div
      className="fixed inset-0 z-40 flex items-end justify-center bg-black/60 sm:items-center sm:p-4"
      onPointerDown={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="compress-image-title"
        className="flex max-h-[94dvh] w-full flex-col rounded-t-2xl border border-neutral-800 bg-neutral-900 shadow-2xl sm:max-h-[90dvh] sm:max-w-xl sm:rounded-2xl"
      >
        <div className="flex shrink-0 items-center justify-between border-b border-neutral-800 px-4 py-3">
          <h2 id="compress-image-title" className="flex items-center gap-2 font-semibold">
            <FileDown className="size-5 text-brand-400" aria-hidden />
            {t('Compress images')}
          </h2>
          <IconButton label={t('Close')} icon={<X />} onClick={close} />
        </div>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain p-4">
          <div className="space-y-2">
            <p className="text-sm font-medium text-neutral-200">{t('Make each picture under')}</p>
            <div
              role="radiogroup"
              aria-label={t('Largest file size')}
              className="grid grid-cols-3 gap-2"
            >
              {TARGETS.map((size) => {
                const active = custom.trim() === '' && target === size;
                return (
                  <button
                    key={size}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => {
                      setTarget(size);
                      setCustom('');
                    }}
                    className={
                      active
                        ? 'rounded-lg border border-brand-500 bg-brand-500/10 py-2 text-sm font-semibold text-neutral-100'
                        : 'rounded-lg border border-neutral-800 py-2 text-sm text-neutral-300 hover:bg-neutral-800'
                    }
                  >
                    {size >= 1024 ? `${size / 1024} MB` : `${size} KB`}
                  </button>
                );
              })}
            </div>
            <Field label={t('Or type a size (KB)')}>
              {(id) => (
                <TextInput
                  id={id}
                  type="number"
                  inputMode="numeric"
                  min={1}
                  placeholder={t('e.g. 30')}
                  value={custom}
                  onChange={(e) => setCustom(e.target.value)}
                />
              )}
            </Field>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <p className="mb-1.5 text-sm text-neutral-300">{t('Save as')}</p>
              <SegmentedControl
                ariaLabel={t('Save as')}
                options={
                  webp
                    ? [
                        { value: 'image/jpeg' as const, label: 'JPG' },
                        { value: 'image/webp' as const, label: 'WebP' },
                      ]
                    : [{ value: 'image/jpeg' as const, label: 'JPG' }]
                }
                value={type}
                onChange={setType}
              />
            </div>
            <div>
              <p className="mb-1.5 text-sm text-neutral-300">{t('Longest side (px)')}</p>
              <SegmentedControl
                ariaLabel={t('Longest side in pixels')}
                options={LONGEST.map((o) => ({ ...o, label: t(o.label) }))}
                value={longest}
                onChange={setLongest}
              />
            </div>
          </div>

          {items.length > 0 && (
            <ul className="space-y-2">
              {items.map((item) => (
                <li
                  key={item.id}
                  className="flex items-center gap-3 rounded-lg bg-neutral-800/40 p-2"
                >
                  <ItemThumb file={item.file} />
                  <div className="min-w-0 flex-1 text-sm">
                    <p className="truncate text-neutral-100">{item.file.name}</p>
                    <p className="text-xs text-neutral-400">
                      {kb(item.file.size)}
                      {item.result ? (
                        <>
                          {' → '}
                          <span className="font-semibold text-emerald-400">
                            {kb(item.result.blob.size)}
                          </span>
                          {' · '}
                          {item.result.width} × {item.result.height}
                          {item.result.kept && ` · ${t('already small')}`}
                        </>
                      ) : item.error ? (
                        <span className="text-red-400"> · {t(item.error)}</span>
                      ) : (
                        ' → …'
                      )}
                    </p>
                  </div>
                  {item.result && (
                    <IconButton
                      label={t('Download {name}', { name: item.file.name })}
                      icon={<Download />}
                      onClick={() =>
                        downloadBlob(
                          item.result!.blob,
                          outName(item.file.name, type, item.result!.kept, item.file),
                        )
                      }
                    />
                  )}
                  <IconButton
                    label={t('Remove {name}', { name: item.file.name })}
                    icon={<Trash2 />}
                    onClick={() => remove(item.id)}
                  />
                </li>
              ))}
            </ul>
          )}
          <Button
            fullWidth
            size={items.length === 0 ? 'lg' : 'md'}
            icon={<ImagePlus />}
            onClick={() => inputRef.current?.click()}
          >
            {items.length === 0 ? t('Choose pictures') : t('Add more')}
          </Button>
          <HiddenFileInput ref={inputRef} accept="image/*" multiple onFiles={(f) => add(f)} />
          <p className="text-center text-xs text-neutral-500">
            {t('Pictures are made smaller on your device. Nothing is uploaded.')}
          </p>
        </div>

        <div className="shrink-0 space-y-2 border-t border-neutral-800 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          {items.length > 0 && (
            <p className="text-center text-sm text-neutral-400" aria-live="polite">
              {allDone && !working
                ? t('{before} → {after} ({n}% smaller)', {
                    before: kb(before),
                    after: kb(after),
                    n: Math.max(0, Math.round((1 - after / Math.max(1, before)) * 100)),
                  })
                : t('Compressing…')}
            </p>
          )}
          <Button
            variant="primary"
            size="lg"
            fullWidth
            icon={<Download />}
            disabled={files.length === 0 || working}
            onClick={saveAll}
          >
            {files.length > 1 ? t('Download {n} pictures', { n: files.length }) : t('Download')}
          </Button>
        </div>
      </div>
    </div>
  );
}

/** A small preview of a picture file. */
function ItemThumb({ file }: { file: File }) {
  const [url, setUrl] = useState('');
  useEffect(() => {
    const u = URL.createObjectURL(file);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [file]);
  return url ? (
    <img src={url} alt="" className="size-12 shrink-0 rounded object-cover" />
  ) : (
    <span className="size-12 shrink-0 rounded bg-neutral-800" />
  );
}
