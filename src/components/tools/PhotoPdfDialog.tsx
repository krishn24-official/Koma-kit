import {
  ArrowDown,
  ArrowUp,
  Download,
  FileText,
  ImagePlus,
  RotateCw,
  Share2,
  Trash2,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { HiddenFileInput } from '@/components/ui/HiddenFileInput';
import { IconButton } from '@/components/ui/IconButton';
import { ImageThumb } from '@/components/ui/ImageThumb';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { Slider } from '@/components/ui/Slider';
import { Toggle } from '@/components/ui/Toggle';
import { ToolDialog } from '@/components/ui/ToolDialog';
import { canShareFiles } from '@/hooks/useExport';
import { useT } from '@/i18n';
import { useUiStore } from '@/store/useUiStore';
import { downloadBlob } from '@/utils/download';
import { createId } from '@/utils/id';
import { loadImage } from '@/utils/media';
import type { PdfPageSource } from '@/utils/pdfPagesMake';
import type { PdfPageSize } from '@/utils/pdfWrite';
import type { ScanLook } from '@/utils/scanFilter';

const LOOKS: ReadonlyArray<{ value: ScanLook; label: string }> = [
  { value: 'clean', label: 'Clean scan' },
  { value: 'bw', label: 'Black & white' },
  { value: 'original', label: 'Original' },
];

const SIZES: ReadonlyArray<{ value: PdfPageSize; label: string }> = [
  { value: 'a4', label: 'A4' },
  { value: 'fit', label: 'Photo size' },
];

const MAX_PAGES = 50;

/** Photos of pages (documents, notes, forms) into one PDF, looking scanned. */
export function PhotoPdfDialog() {
  const open = useUiStore((s) => s.photoPdf);
  const t = useT();
  const [pages, setPages] = useState<PdfPageSource[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [look, setLook] = useState<ScanLook>('clean');
  const [size, setSize] = useState<PdfPageSize>('a4');
  const [small, setSmall] = useState(true);
  const [busy, setBusy] = useState('');
  const [canShare] = useState(canShareFiles);
  const inputRef = useRef<HTMLInputElement>(null);
  const previewRef = useRef<HTMLCanvasElement>(null);

  const page = pages.find((p) => p.id === selected) ?? pages[0] ?? null;

  // The chosen page as it will be in the PDF.
  useEffect(() => {
    const canvas = previewRef.current;
    if (!canvas || !page) return;
    let cancelled = false;
    void import('@/utils/pdfPagesMake').then(({ drawPage }) => {
      if (cancelled) return;
      const drawn = drawPage(page, 900, look);
      canvas.width = drawn.width;
      canvas.height = drawn.height;
      canvas.getContext('2d')!.drawImage(drawn, 0, 0);
      drawn.width = drawn.height = 0;
    });
    return () => {
      cancelled = true;
    };
  }, [page, look]);

  if (!open) return null;
  const { showToast, setReadyToShare, setPhotoPdf } = useUiStore.getState();

  const add = async (files: File[]) => {
    const room = MAX_PAGES - pages.length;
    if (files.length > room) showToast(t('Up to {n} pages', { n: MAX_PAGES }), 'info');
    const added: PdfPageSource[] = [];
    for (const file of files.slice(0, room)) {
      const url = URL.createObjectURL(file);
      try {
        const image = await loadImage(url);
        added.push({ id: createId(), image, turns: 0, tilt: 0 });
      } catch {
        showToast(t("Skipped {name}: couldn't open it", { name: file.name }), 'info');
      } finally {
        URL.revokeObjectURL(url);
      }
    }
    setPages((p) => [...p, ...added]);
    if (!selected && added[0]) setSelected(added[0].id);
  };

  const change = (id: string, patch: Partial<PdfPageSource>) =>
    setPages((list) => list.map((p) => (p.id === id ? { ...p, ...patch } : p)));
  const move = (id: string, by: number) =>
    setPages((list) => {
      const i = list.findIndex((p) => p.id === id);
      const j = i + by;
      if (i < 0 || j < 0 || j >= list.length) return list;
      const next = [...list];
      [next[i], next[j]] = [next[j]!, next[i]!];
      return next;
    });
  const remove = (id: string) => {
    setPages((list) => list.filter((p) => p.id !== id));
    if (selected === id) setSelected(null);
  };

  const make = async (action: 'download' | 'share') => {
    setBusy(t('Making the PDF…'));
    try {
      const { pagesToPdf } = await import('@/utils/pdfPagesMake');
      const blob = await pagesToPdf(pages, { look, size, small }, (p) =>
        setBusy(t('Making the PDF… {n}%', { n: Math.round(p * 100) })),
      );
      const file = new File([blob], 'scan.pdf', { type: 'application/pdf' });
      if (action === 'share') {
        try {
          await navigator.share({ files: [file] });
        } catch (error) {
          if (error instanceof DOMException && error.name === 'AbortError') return;
          setReadyToShare(file);
        }
        return;
      }
      downloadBlob(file, file.name);
      showToast(
        t('PDF saved: {n} pages, {kb} KB', {
          n: pages.length,
          kb: Math.ceil(blob.size / 1024),
        }),
        'success',
        file,
      );
    } catch (error) {
      console.error(error);
      showToast(t("Couldn't make the PDF"), 'error');
    } finally {
      setBusy('');
    }
  };

  const footer = pages.length > 0 && (
    <>
      {busy && (
        <p className="text-center text-sm text-neutral-400" aria-live="polite">
          {busy}
        </p>
      )}
      <div className="flex gap-2">
        {canShare && (
          <Button
            variant="primary"
            size="lg"
            fullWidth
            icon={<Share2 />}
            disabled={!!busy}
            onClick={() => void make('share')}
          >
            {t('Share')}
          </Button>
        )}
        <Button
          variant={canShare ? 'secondary' : 'primary'}
          size="lg"
          fullWidth
          icon={<Download />}
          disabled={!!busy}
          onClick={() => void make('download')}
        >
          {t('Save PDF')}
        </Button>
      </div>
    </>
  );

  return (
    <ToolDialog
      id="photo-pdf"
      title={t('Photos to PDF')}
      icon={<FileText />}
      busy={!!busy}
      onClose={() => setPhotoPdf(false)}
      footer={footer}
    >
      {page ? (
        <>
          <div className="flex justify-center rounded-lg bg-neutral-950 p-2">
            <canvas
              ref={previewRef}
              aria-label={t('Page preview')}
              className="block max-h-[38dvh] max-w-full rounded bg-white shadow-lg"
            />
          </div>
          <div className="flex items-end gap-2">
            <Slider
              label={t('Straighten')}
              value={page.tilt}
              min={-10}
              max={10}
              step={0.5}
              formatValue={(v) => `${v}°`}
              onChange={(tilt) => change(page.id, { tilt })}
            />
            <IconButton
              label={t('Turn the page')}
              icon={<RotateCw />}
              onClick={() => change(page.id, { turns: (page.turns + 1) % 4 })}
            />
          </div>
          <ol className="flex gap-2 overflow-x-auto pb-1" aria-label={t('Pages')}>
            {pages.map((p, i) => (
              <li key={p.id} className="shrink-0">
                <button
                  type="button"
                  aria-pressed={p.id === page.id}
                  aria-label={t('Page {n}', { n: i + 1 })}
                  onClick={() => setSelected(p.id)}
                  className={
                    'relative block h-20 w-16 overflow-hidden rounded border-2 ' +
                    (p.id === page.id ? 'border-brand-500' : 'border-neutral-800')
                  }
                >
                  <ImageThumb image={p.image} turns={p.turns} className="size-full object-cover" />
                  <span className="absolute bottom-0 left-0 rounded-tr bg-black/70 px-1 text-[10px] text-white">
                    {i + 1}
                  </span>
                </button>
              </li>
            ))}
            <li className="shrink-0">
              <button
                type="button"
                onClick={() => inputRef.current?.click()}
                aria-label={t('Add pages')}
                className="flex h-20 w-16 items-center justify-center rounded border-2 border-dashed border-neutral-700 text-neutral-400 hover:text-white [&_svg]:size-5"
              >
                <ImagePlus aria-hidden />
              </button>
            </li>
          </ol>
          <div className="flex gap-2">
            <Button size="sm" icon={<ArrowUp />} onClick={() => move(page.id, -1)}>
              {t('Earlier')}
            </Button>
            <Button size="sm" icon={<ArrowDown />} onClick={() => move(page.id, 1)}>
              {t('Later')}
            </Button>
            <Button size="sm" variant="danger" icon={<Trash2 />} onClick={() => remove(page.id)}>
              {t('Remove')}
            </Button>
          </div>
          <SegmentedControl
            ariaLabel={t('Look')}
            options={LOOKS.map((o) => ({ ...o, label: t(o.label) }))}
            value={look}
            onChange={setLook}
          />
          <SegmentedControl
            ariaLabel={t('Page size')}
            options={SIZES.map((o) => ({ ...o, label: t(o.label) }))}
            value={size}
            onChange={setSize}
          />
          <Toggle
            label={t('Smaller file (for uploading to forms)')}
            checked={small}
            onChange={setSmall}
          />
        </>
      ) : (
        <div className="space-y-2">
          <Button
            fullWidth
            size="lg"
            icon={<ImagePlus />}
            onClick={() => inputRef.current?.click()}
          >
            {t('Choose photos of pages')}
          </Button>
          <p className="text-center text-xs text-neutral-500">
            {t(
              'Documents, notes or forms. They become one PDF, cleaned up to look scanned. Nothing is uploaded.',
            )}
          </p>
        </div>
      )}
      <HiddenFileInput
        ref={inputRef}
        accept="image/*"
        multiple
        onFiles={(files) => void add(Array.from(files))}
      />
    </ToolDialog>
  );
}
