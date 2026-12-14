/**
 * "Also save in other sizes": the open design as a picture for several platforms at
 * once (X post, Story, header…). Boxes stretch to each shape and texts and stickers keep
 * their place (as fractions of the canvas), like switching the size by hand. A preview
 * of each shows what it will look like before saving.
 */
import { Check, Layers } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { EXPORT_MIME } from '@/constants/editor';
import { getTemplateSnapshot } from '@/store/selectors';
import { useEditorStore } from '@/store/useEditorStore';
import { usePlaybackStore } from '@/store/usePlaybackStore';
import { useUiStore } from '@/store/useUiStore';
import { cn } from '@/utils/cn';
import { canvasToBlob, downloadBlob } from '@/utils/download';
import { inSize, otherPresets, sizeFileName } from '@/utils/otherSizes';
import { renderStill } from '@/utils/renderToCanvas';

/** Previews are drawn this wide (px). */
const PREVIEW_WIDTH = 160;

export function OtherSizes({ format }: { format: 'png' | 'jpeg' }) {
  const canvasSize = useEditorStore((s) => s.canvasSize);
  const [open, setOpen] = useState(false);
  const [chosen, setChosen] = useState<Set<string>>(new Set());
  const [previews, setPreviews] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const presets = otherPresets(canvasSize.width, canvasSize.height);

  // Small previews, drawn once the section is opened.
  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    const urls: string[] = [];
    void (async () => {
      const snapshot = getTemplateSnapshot();
      const time = usePlaybackStore.getState().currentTime;
      for (const preset of otherPresets(canvasSize.width, canvasSize.height)) {
        if (cancelled) return;
        try {
          const canvas = await renderStill(
            await inSize(snapshot, preset),
            PREVIEW_WIDTH / 1080,
            time,
            time > 0,
          );
          const blob = await canvasToBlob(canvas, 'image/jpeg', 0.8);
          canvas.width = canvas.height = 0;
          const url = URL.createObjectURL(blob);
          urls.push(url);
          if (!cancelled) setPreviews((p) => ({ ...p, [preset.id]: url }));
        } catch {
          // No preview for this one.
        }
      }
    })();
    return () => {
      cancelled = true;
      urls.forEach((u) => URL.revokeObjectURL(u));
      setPreviews({});
    };
  }, [open, canvasSize.width, canvasSize.height]);

  const toggle = (id: string) =>
    setChosen((c) => {
      const next = new Set(c);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const save = async () => {
    const picked = presets.filter((p) => chosen.has(p.id));
    if (picked.length === 0) return;
    const ui = useUiStore.getState();
    const { fileName, quality } = useEditorStore.getState().exportOptions;
    const type = EXPORT_MIME[format];
    const ext = format === 'jpeg' ? 'jpg' : 'png';
    const snapshot = getTemplateSnapshot();
    const time = usePlaybackStore.getState().currentTime;
    setBusy(true);
    try {
      const files: File[] = [];
      for (const preset of picked) {
        // Exactly the platform's pixel size.
        const canvas = await renderStill(
          await inSize(snapshot, preset),
          preset.width / 1080,
          time,
          time > 0,
        );
        try {
          const blob = await canvasToBlob(canvas, type, format === 'jpeg' ? quality : undefined);
          files.push(new File([blob], sizeFileName(fileName, preset, ext), { type }));
        } finally {
          canvas.width = canvas.height = 0;
        }
      }
      if (files.length === 1) {
        downloadBlob(files[0]!, files[0]!.name);
        ui.showToast('Downloaded', 'success');
      } else {
        // Each file gets its own Save button: browsers block many downloads at once.
        ui.setReadyToShare(files);
      }
    } catch (error) {
      console.error(error);
      ui.showToast("Couldn't make the other sizes. Please try again", 'error');
    } finally {
      setBusy(false);
    }
  };

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex w-full items-center gap-2 rounded-xl border border-neutral-800 px-3 py-2.5 text-left text-sm text-neutral-200 hover:border-brand-500"
      >
        <Layers className="size-4 text-brand-400" aria-hidden />
        Also save in other sizes (X, Story, header…)
      </button>
    );
  }

  return (
    <section className="space-y-2 rounded-xl border border-neutral-800 p-3">
      <h3 className="flex items-center gap-2 text-sm font-medium text-neutral-200">
        <Layers className="size-4 text-brand-400" aria-hidden />
        Other sizes
      </h3>
      <p className="text-xs text-neutral-400">
        Boxes stretch to each shape. Texts and stickers keep their place, or move in if they'd be
        cut off. Check each preview.
      </p>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {presets.map((preset) => {
          const on = chosen.has(preset.id);
          return (
            <button
              key={preset.id}
              type="button"
              aria-pressed={on}
              onClick={() => toggle(preset.id)}
              className={cn(
                'relative flex flex-col gap-1.5 rounded-lg border p-2 text-left transition-colors',
                on
                  ? 'border-brand-500 bg-brand-500/10'
                  : 'border-neutral-800 hover:border-neutral-600',
              )}
            >
              <span
                className="flex w-full items-center justify-center overflow-hidden rounded bg-neutral-950"
                style={{ aspectRatio: '1 / 1' }}
              >
                {previews[preset.id] ? (
                  <img
                    src={previews[preset.id]}
                    alt=""
                    className="max-h-full max-w-full object-contain"
                  />
                ) : (
                  <span
                    className="animate-pulse rounded bg-neutral-800"
                    style={{
                      width:
                        preset.width >= preset.height
                          ? '90%'
                          : `${(90 * preset.width) / preset.height}%`,
                      aspectRatio: `${preset.width} / ${preset.height}`,
                    }}
                  />
                )}
              </span>
              <span className="text-xs leading-tight font-medium text-white">{preset.label}</span>
              <span className="text-[11px] text-neutral-400">{preset.hint}</span>
              {on && (
                <Check
                  className="absolute top-1.5 right-1.5 size-4 rounded-full bg-brand-500 p-0.5 text-white"
                  aria-hidden
                />
              )}
            </button>
          );
        })}
      </div>
      <Button
        fullWidth
        variant="primary"
        disabled={chosen.size === 0}
        loading={busy}
        onClick={() => void save()}
      >
        {chosen.size === 0
          ? 'Pick sizes to save'
          : `Save ${chosen.size} ${chosen.size === 1 ? 'size' : 'sizes'} as ${format === 'jpeg' ? 'JPG' : 'PNG'}`}
      </Button>
    </section>
  );
}
