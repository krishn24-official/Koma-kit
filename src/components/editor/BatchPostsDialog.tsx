import { Download, ImagePlus, PenLine, ScanFace, Trash2, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Field, TextInput } from '@/components/ui/Field';
import { HiddenFileInput } from '@/components/ui/HiddenFileInput';
import { IconButton } from '@/components/ui/IconButton';
import { Slider } from '@/components/ui/Slider';
import { getExactScale } from '@/constants/canvasSizes';
import { DEFAULT_TRANSFORM, EXPORT_MIME } from '@/constants/editor';
import { confirmFaceModel } from '@/store/faceActions';
import { getTemplateSnapshot } from '@/store/selectors';
import { useEditorStore } from '@/store/useEditorStore';
import { usePostSetStore } from '@/store/usePostSetStore';
import { useTemplatesStore } from '@/store/useTemplatesStore';
import { useUiStore } from '@/store/useUiStore';
import type { ImageTransform, TextElement } from '@/types';
import { numbered, postSnapshot, type BatchPost } from '@/utils/batchPosts';
import { cn } from '@/utils/cn';
import { canvasToBlob, downloadBlob, sanitizeFileName } from '@/utils/download';
import { clampTransform, getImageSize } from '@/utils/imageTransform';
import { getCellRects } from '@/utils/layoutMath';
import { loadImage, readMediaFile } from '@/utils/media';
import { renderStill, type TemplateSnapshot } from '@/utils/renderToCanvas';
import { captureDesign } from '@/utils/savedTemplates';

/** Most posts made at once (memory on phones). */
const MAX_POSTS = 30;
/** Width of the small previews, in px. */
const THUMB_WIDTH = 360;

const isPicture = (file: File) =>
  /^image\/(png|jpe?g|webp|avif|bmp)$/i.test(file.type) ||
  /\.(png|jpe?g|webp|avif|bmp)$/i.test(file.name);

const label = (text: TextElement) => {
  const t = text.text.replace(/\s+/g, ' ').trim();
  return t.length > 18 ? `${t.slice(0, 17)}…` : t || 'Text';
};

/**
 * One post per picture: the current design is the template. Each picked picture makes
 * a post with that picture in the chosen box; one text can change per post (numbers in
 * it count up). Each post can be zoomed and moved, or centred on faces. Download makes
 * every post at full size. The design itself isn't changed.
 */
export function BatchPostsDialog() {
  const open = useUiStore((s) => s.batchPosts);
  const close = () => useUiStore.getState().setBatchPosts(false);
  const [base, setBase] = useState<TemplateSnapshot | null>(null);
  const [posts, setPosts] = useState<BatchPost[]>([]);
  const [box, setBox] = useState(0);
  const [textId, setTextId] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [thumbs, setThumbs] = useState<Record<string, { key: string; url: string }>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  /** Every object URL made here (pictures and previews), let go when the dialog closes. */
  const urls = useRef<string[]>([]);

  // A fresh start each time it opens, from the design as it is now.
  useEffect(() => {
    if (!open) return;
    const snap = getTemplateSnapshot();
    setBase(snap);
    setPosts([]);
    setThumbs({});
    setSelected(null);
    setTextId(null);
    const sel = useEditorStore.getState().selection;
    setBox(sel?.kind === 'cell' && sel.index < snap.layout.cells.length ? sel.index : 0);
    return () => {
      urls.current.forEach((url) => URL.revokeObjectURL(url));
      urls.current = [];
    };
  }, [open]);

  const texts = useMemo(
    () =>
      (base?.elements ?? []).filter((el): el is TextElement => el.type === 'text' && !el.hidden),
    [base],
  );
  const boxCount = base?.layout.cells.length ?? 0;
  const keyOf = (post: BatchPost) =>
    JSON.stringify([post.transform, textId ? post.text : '', box, textId]);

  // Previews: drawn one at a time, again whenever a post changes.
  useEffect(() => {
    if (!base) return;
    const todo = posts.find((p) => thumbs[p.id]?.key !== keyOf(p));
    if (!todo) return;
    let cancelled = false;
    const key = keyOf(todo);
    renderStill(postSnapshot(base, todo, box, textId), THUMB_WIDTH / base.aspectRatio.width, 0)
      .then((canvas) => canvasToBlob(canvas, 'image/jpeg', 0.85))
      .then((blob) => {
        if (cancelled) return;
        const url = URL.createObjectURL(blob);
        urls.current.push(url);
        setThumbs((t) => ({ ...t, [todo.id]: { key, url } }));
      })
      .catch(() => {
        if (!cancelled) setThumbs((t) => ({ ...t, [todo.id]: { key, url: '' } }));
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- keyOf reads box/textId, listed
  }, [base, posts, thumbs, box, textId]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) useUiStore.getState().setBatchPosts(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, busy]);

  if (!open || !base) return null;
  const toast = useUiStore.getState().showToast;

  const addPictures = async (files: File[]) => {
    const pictures = files.filter(isPicture).slice(0, MAX_POSTS - posts.length);
    if (pictures.length === 0) {
      toast('Please choose pictures (PNG, JPG or WebP)', 'error');
      return;
    }
    setBusy('Opening the pictures…');
    const start = posts.length;
    const source = texts.find((t) => t.id === textId)?.text ?? '';
    const added: BatchPost[] = [];
    for (const [i, file] of pictures.entries()) {
      try {
        const media = await readMediaFile(file);
        urls.current.push(media.src);
        added.push({
          id: media.id,
          media,
          text: numbered(source, start + i),
          transform: { ...DEFAULT_TRANSFORM },
        });
      } catch {
        toast(`Couldn't open "${file.name}"`, 'error');
      }
    }
    setPosts((p) => [...p, ...added]);
    if (files.filter(isPicture).length > pictures.length) {
      toast(`Up to ${MAX_POSTS} posts at once`, 'info');
    }
    setBusy(null);
  };

  const pickText = (id: string | null) => {
    setTextId(id);
    const source = texts.find((t) => t.id === id)?.text ?? '';
    setPosts((p) => p.map((post, i) => ({ ...post, text: numbered(source, i) })));
  };

  const updatePost = (id: string, patch: Partial<BatchPost>) =>
    setPosts((p) => p.map((post) => (post.id === id ? { ...post, ...patch } : post)));
  /** Zoom and move, kept where the picture still fills the box (as the download would). */
  const moveTo = (post: BatchPost, change: Partial<ImageTransform>) => {
    const cell = getCellRects(base.layout.cells, base.aspectRatio, base.style, 1)[box];
    const next = { ...post.transform, ...change };
    updatePost(post.id, {
      transform: cell ? clampTransform(next, getImageSize(post.media), cell) : next,
    });
  };

  const centerOnFaces = async () => {
    if (!(await confirmFaceModel())) return;
    setBusy('Looking for faces…');
    try {
      const [{ findFaces }, { facesCenter, transformToShow }] = await Promise.all([
        import('@/utils/faceDetect'),
        import('@/utils/faceFocus'),
      ]);
      const cell = getCellRects(base.layout.cells, base.aspectRatio, base.style, 1)[box];
      if (!cell) return;
      let moved = 0;
      const next: BatchPost[] = [];
      for (const post of posts) {
        const image = await loadImage(post.media.src);
        const center = facesCenter(await findFaces(image, image.naturalWidth, image.naturalHeight));
        if (center) {
          moved += 1;
          next.push({ ...post, transform: transformToShow(post.media, cell, center) });
        } else {
          next.push(post);
        }
      }
      setPosts(next);
      toast(
        moved ? `Centered ${moved} of ${posts.length} on faces` : 'No faces found',
        moved ? 'success' : 'info',
      );
    } catch (error) {
      console.error(error);
      toast("Couldn't look for faces on this device", 'error');
    } finally {
      setBusy(null);
    }
  };

  /**
   * Opens the posts as a post set: each its own design in the editor, with every tool
   * (the bar above the canvas switches between them).
   */
  const editEach = () => {
    if (!base || posts.length === 0) return;
    const s = useEditorStore.getState();
    const list = posts.map((post) => {
      const snap = postSnapshot(base, post, box, textId);
      return {
        name: post.media.fileName.replace(/\.[^.]+$/, '') || 'Post',
        design: captureDesign({ ...s, cells: snap.cells, elements: snap.elements }, true),
      };
    });
    useTemplatesStore.getState().clearCurrent();
    usePostSetStore.getState().start(list);
    close();
    toast(`${list.length} posts open: tap a number above the picture to edit each`, 'success');
  };

  const downloadAll = async () => {
    const { canvasSize, exportOptions } = useEditorStore.getState();
    const jpeg = exportOptions.format === 'jpeg';
    const name = sanitizeFileName(exportOptions.fileName);
    const files: File[] = [];
    try {
      for (const [i, post] of posts.entries()) {
        setBusy(`Making post ${i + 1} of ${posts.length}…`);
        const canvas = await renderStill(
          postSnapshot(base, post, box, textId),
          getExactScale(canvasSize),
          0,
        );
        const type = jpeg ? EXPORT_MIME.jpeg : EXPORT_MIME.png;
        const blob = await canvasToBlob(canvas, type, jpeg ? exportOptions.quality : undefined);
        files.push(new File([blob], `${name}-${i + 1}.${jpeg ? 'jpg' : 'png'}`, { type }));
      }
      if (files.length === 1) {
        downloadBlob(files[0]!, files[0]!.name);
        toast('Post downloaded', 'success');
      } else {
        // Each file gets its own Save button: browsers block many downloads at once.
        useUiStore.getState().setReadyToShare(files);
      }
    } catch (error) {
      console.error(error);
      toast("Couldn't make the posts. Please try again", 'error');
    } finally {
      setBusy(null);
    }
  };

  const current = posts.find((p) => p.id === selected) ?? null;
  const currentIndex = current ? posts.indexOf(current) : -1;

  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-black/60 sm:items-center sm:p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="batch-posts-title"
        className="flex h-[94dvh] w-full flex-col rounded-t-2xl border border-neutral-800 bg-neutral-900 shadow-2xl sm:max-w-2xl sm:rounded-2xl"
      >
        <div className="flex shrink-0 items-center justify-between border-b border-neutral-800 px-4 py-3">
          <h2 id="batch-posts-title" className="font-semibold">
            One post per picture
          </h2>
          <IconButton label="Close" icon={<X />} disabled={busy !== null} onClick={close} />
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto overscroll-contain p-4">
          {posts.length === 0 ? (
            <div className="space-y-4 py-6 text-center">
              <p className="text-sm text-neutral-300">
                Your design becomes a template: pick pictures and each one gets its own post, with
                the same layout, text and style. Your design stays as it is.
              </p>
              <Button
                variant="primary"
                size="lg"
                icon={<ImagePlus />}
                loading={busy !== null}
                onClick={() => inputRef.current?.click()}
              >
                Pick pictures
              </Button>
            </div>
          ) : (
            <>
              {boxCount > 1 && (
                <ChipRow
                  label="Picture goes in"
                  options={Array.from({ length: boxCount }, (_, i) => ({
                    id: String(i),
                    label: `Box ${i + 1}`,
                  }))}
                  value={String(box)}
                  onChange={(v) => setBox(Number(v))}
                />
              )}
              {texts.length > 0 && (
                <ChipRow
                  label="Text that changes per post"
                  options={[
                    { id: '', label: 'None' },
                    ...texts.map((t) => ({ id: t.id, label: label(t) })),
                  ]}
                  value={textId ?? ''}
                  onChange={(v) => pickText(v || null)}
                />
              )}

              <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                {posts.map((post, i) => {
                  const thumb = thumbs[post.id];
                  const on = post.id === selected;
                  return (
                    <li key={post.id}>
                      <button
                        type="button"
                        aria-pressed={on}
                        aria-label={`Post ${i + 1}${on ? ', open' : ''}`}
                        onClick={() => setSelected(on ? null : post.id)}
                        className={cn(
                          'relative block w-full overflow-hidden rounded-lg border-2 bg-neutral-800',
                          on ? 'border-brand-500' : 'border-transparent',
                        )}
                        style={{
                          aspectRatio: `${base.aspectRatio.width} / ${base.aspectRatio.height}`,
                        }}
                      >
                        {thumb?.url ? (
                          <img src={thumb.url} alt="" className="size-full object-cover" />
                        ) : (
                          <span className="block size-full animate-pulse bg-neutral-800" />
                        )}
                        <span className="absolute top-1 left-1 rounded bg-black/70 px-1.5 py-0.5 text-[11px] text-white">
                          {i + 1}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>

              {current && (
                <div className="space-y-4 rounded-lg border border-neutral-800 p-3">
                  <div className="flex items-center justify-between">
                    <p className="text-sm font-semibold">Post {currentIndex + 1}</p>
                    <Button
                      size="sm"
                      variant="ghost"
                      icon={<Trash2 />}
                      onClick={() => {
                        setPosts((p) => p.filter((x) => x.id !== current.id));
                        setSelected(null);
                      }}
                    >
                      Remove
                    </Button>
                  </div>
                  {textId && (
                    <Field label="Text">
                      {(id) => (
                        <TextInput
                          id={id}
                          value={current.text}
                          onChange={(e) => updatePost(current.id, { text: e.target.value })}
                        />
                      )}
                    </Field>
                  )}
                  <Slider
                    label="Zoom"
                    min={1}
                    max={3}
                    step={0.05}
                    value={current.transform.scale}
                    onChange={(scale) => moveTo(current, { scale })}
                    formatValue={(v) => `${Math.round(v * 100)}%`}
                  />
                  <Slider
                    label="Left / right"
                    min={-0.5}
                    max={0.5}
                    step={0.01}
                    value={current.transform.offsetX}
                    onChange={(offsetX) => moveTo(current, { offsetX })}
                    formatValue={(v) => String(Math.round(v * 100))}
                  />
                  <Slider
                    label="Up / down"
                    min={-0.5}
                    max={0.5}
                    step={0.01}
                    value={current.transform.offsetY}
                    onChange={(offsetY) => moveTo(current, { offsetY })}
                    formatValue={(v) => String(Math.round(v * 100))}
                  />
                  <p className="text-xs text-neutral-500">
                    Zoom in to move the picture further: it always fills the box.
                  </p>
                </div>
              )}
            </>
          )}
          <HiddenFileInput
            ref={inputRef}
            multiple
            accept="image/*"
            onFiles={(f) => void addPictures(f)}
          />
        </div>

        {posts.length > 0 && (
          <div className="shrink-0 space-y-2 border-t border-neutral-800 p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
            {busy && <p className="text-center text-xs text-neutral-400">{busy}</p>}
            <div className="grid grid-cols-2 gap-2">
              <Button
                icon={<ImagePlus />}
                disabled={busy !== null || posts.length >= MAX_POSTS}
                onClick={() => inputRef.current?.click()}
              >
                Add pictures
              </Button>
              <Button
                icon={<ScanFace />}
                disabled={busy !== null}
                onClick={() => void centerOnFaces()}
              >
                Center on faces
              </Button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <Button size="lg" icon={<PenLine />} disabled={busy !== null} onClick={editEach}>
                Edit each
              </Button>
              <Button
                variant="primary"
                size="lg"
                icon={<Download />}
                loading={busy !== null}
                onClick={() => void downloadAll()}
              >
                Download {posts.length}
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function ChipRow({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: { id: string; label: string }[];
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <div>
      <p className="mb-1.5 text-sm text-neutral-300">{label}</p>
      <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-2">
        {options.map((o) => (
          <button
            key={o.id}
            type="button"
            role="radio"
            aria-checked={value === o.id}
            onClick={() => onChange(o.id)}
            className={cn(
              'h-9 rounded-full border px-3 text-sm transition-colors',
              value === o.id
                ? 'border-brand-500 bg-brand-500/15 text-white'
                : 'border-neutral-700 text-neutral-300',
            )}
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}
