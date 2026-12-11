import { Download, ImagePlus, Music, Pause, Play, Share2, Smartphone, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Field, TextArea } from '@/components/ui/Field';
import { HiddenFileInput } from '@/components/ui/HiddenFileInput';
import { ImageThumb } from '@/components/ui/ImageThumb';
import { Slider } from '@/components/ui/Slider';
import { ToolDialog } from '@/components/ui/ToolDialog';
import { canShareFiles } from '@/hooks/useExport';
import { useT } from '@/i18n';
import { useUiStore } from '@/store/useUiStore';
import { downloadBlob } from '@/utils/download';
import { createId } from '@/utils/id';
import { loadImage } from '@/utils/media';
import {
  drawStatusFrame,
  prepareSlide,
  releaseSlides,
  secondsEach,
  statusLength,
  STATUS_MAX_PHOTOS,
  statusPicture,
  statusVideo,
  type PreparedSlide,
} from '@/utils/statusVideo';

interface Photo {
  id: string;
  image: HTMLImageElement;
}

interface Song {
  name: string;
  url: string;
  buffer: AudioBuffer;
}

const PREVIEW = { width: 270, height: 480 };

/** Photos and a song as a 9:16 WhatsApp Status, up to 30 s (or one photo as a picture). */
export function StatusMakerDialog() {
  const open = useUiStore((s) => s.statusMaker);
  const t = useT();
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [wanted, setWanted] = useState(3);
  const [caption, setCaption] = useState('');
  const [song, setSong] = useState<Song | null>(null);
  const [from, setFrom] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [busy, setBusy] = useState('');
  const [canShare] = useState(canShareFiles);
  const photoInput = useRef<HTMLInputElement>(null);
  const songInput = useRef<HTMLInputElement>(null);
  const previewRef = useRef<HTMLCanvasElement>(null);
  const slidesRef = useRef<PreparedSlide[]>([]);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const stopRef = useRef<AbortController | null>(null);

  const each = secondsEach(photos.length, wanted);
  const length = statusLength(photos.length, wanted);

  // Small copies of the photos for the preview.
  useEffect(() => {
    slidesRef.current = photos.map((p) => prepareSlide(p.image, PREVIEW.width, PREVIEW.height));
    const canvas = previewRef.current;
    if (canvas) drawStatusFrame(canvas.getContext('2d')!, slidesRef.current, each, caption, 0);
    return () => releaseSlides(slidesRef.current);
    // Only new photos need new copies; caption and timing are redrawn by the next effect.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [photos]);

  useEffect(() => {
    const canvas = previewRef.current;
    if (!canvas || playing) return;
    drawStatusFrame(canvas.getContext('2d')!, slidesRef.current, each, caption, 0);
  }, [caption, each, playing, photos]);

  // Playing the preview, with the song.
  useEffect(() => {
    if (!playing) return;
    const canvas = previewRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d')!;
    const audio = song ? new Audio(song.url) : null;
    audioRef.current = audio;
    if (audio) {
      audio.currentTime = from;
      void audio.play().catch(() => undefined);
    }
    const start = performance.now();
    let frame = 0;
    const tick = () => {
      const time = (performance.now() - start) / 1000;
      if (time >= length) {
        setPlaying(false);
        return;
      }
      drawStatusFrame(ctx, slidesRef.current, each, caption, time);
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
      audio?.pause();
      audioRef.current = null;
    };
  }, [playing, song, from, each, caption, length]);

  // The song's address is let go when it changes or the dialog goes.
  useEffect(
    () => () => {
      if (song) URL.revokeObjectURL(song.url);
    },
    [song],
  );

  if (!open) return null;
  const { showToast, setReadyToShare, setStatusMaker } = useUiStore.getState();

  const addPhotos = async (files: File[]) => {
    const room = STATUS_MAX_PHOTOS - photos.length;
    if (files.length > room) showToast(t('Up to {n} photos', { n: STATUS_MAX_PHOTOS }), 'info');
    const added: Photo[] = [];
    for (const file of files.slice(0, room)) {
      const url = URL.createObjectURL(file);
      try {
        added.push({ id: createId(), image: await loadImage(url) });
      } catch {
        showToast(t("Skipped {name}: couldn't open it", { name: file.name }), 'info');
      } finally {
        URL.revokeObjectURL(url);
      }
    }
    setPlaying(false);
    setPhotos((list) => [...list, ...added]);
  };

  const pickSong = async (file: File) => {
    setBusy(t('Reading the song…'));
    try {
      const { readSoundFile } = await import('@/utils/stickerExport');
      const buffer = await readSoundFile(file);
      setPlaying(false);
      setSong({ name: file.name, url: URL.createObjectURL(file), buffer });
      setFrom(0);
    } catch (error) {
      console.error(error);
      showToast(t("Couldn't read a sound from {name}", { name: file.name }), 'error');
    } finally {
      setBusy('');
    }
  };

  const save = async (action: 'download' | 'share') => {
    setPlaying(false);
    const stop = new AbortController();
    stopRef.current = stop;
    setBusy(t('Making the Status…'));
    try {
      const images = photos.map((p) => p.image);
      const asPicture = images.length === 1 && !song;
      const blob = asPicture
        ? await statusPicture(images[0]!, caption)
        : await statusVideo(
            images,
            wanted,
            caption,
            song ? { buffer: song.buffer, from } : null,
            (p) => setBusy(t('Making the Status… {n}%', { n: Math.round(p * 100) })),
            stop.signal,
          );
      const name = asPicture ? 'status.jpg' : 'status.mp4';
      const file = new File([blob], name, { type: blob.type });
      if (action === 'share') {
        try {
          await navigator.share({ files: [file] });
        } catch (error) {
          if (error instanceof DOMException && error.name === 'AbortError') return;
          setReadyToShare(file);
        }
        return;
      }
      downloadBlob(file, name);
      showToast(asPicture ? t('Status picture saved') : t('Status video saved'), 'success', file);
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return;
      console.error(error);
      showToast(error instanceof Error ? t(error.message) : t("Couldn't make the Status"), 'error');
    } finally {
      stopRef.current = null;
      setBusy('');
    }
  };

  const songRoom = song ? Math.max(0, Math.floor(song.buffer.duration - length)) : 0;

  const footer = photos.length > 0 && (
    <>
      {busy && (
        <div className="flex items-center justify-center gap-3">
          <p className="text-sm text-neutral-400" aria-live="polite">
            {busy}
          </p>
          {stopRef.current && (
            <Button size="sm" onClick={() => stopRef.current?.abort()}>
              {t('Stop')}
            </Button>
          )}
        </div>
      )}
      <div className="flex gap-2">
        {canShare && (
          <Button
            variant="primary"
            size="lg"
            fullWidth
            icon={<Share2 />}
            disabled={!!busy}
            onClick={() => void save('share')}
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
          onClick={() => void save('download')}
        >
          {photos.length === 1 && !song ? t('Save picture') : t('Save video')}
        </Button>
      </div>
    </>
  );

  return (
    <ToolDialog
      id="status-maker"
      title={t('WhatsApp Status')}
      icon={<Smartphone />}
      busy={!!busy}
      onClose={() => {
        setPlaying(false);
        setStatusMaker(false);
      }}
      footer={footer}
    >
      {photos.length === 0 ? (
        <div className="space-y-2">
          <Button
            fullWidth
            size="lg"
            icon={<ImagePlus />}
            onClick={() => photoInput.current?.click()}
          >
            {t('Choose photos')}
          </Button>
          <p className="text-center text-xs text-neutral-500">
            {t(
              'Up to 10 photos and a song, as a Status video of up to 30 seconds. One photo with no song becomes a picture Status.',
            )}
          </p>
        </div>
      ) : (
        <>
          <div className="relative mx-auto w-fit">
            <canvas
              ref={previewRef}
              width={PREVIEW.width}
              height={PREVIEW.height}
              aria-label={t('Status preview')}
              className="block max-h-[42dvh] w-auto rounded-lg bg-black"
            />
            <button
              type="button"
              onClick={() => setPlaying((p) => !p)}
              aria-label={playing ? t('Pause') : t('Play')}
              className="absolute right-2 bottom-2 flex size-10 items-center justify-center rounded-full bg-black/70 text-white [&_svg]:size-5"
            >
              {playing ? <Pause aria-hidden /> : <Play aria-hidden />}
            </button>
          </div>
          <ol className="flex gap-2 overflow-x-auto pb-1" aria-label={t('Photos')}>
            {photos.map((p, i) => (
              <li key={p.id} className="relative shrink-0">
                <ImageThumb image={p.image} className="h-16 w-12 rounded object-cover" />
                <button
                  type="button"
                  aria-label={t('Remove photo {n}', { n: i + 1 })}
                  onClick={() => {
                    setPlaying(false);
                    setPhotos((list) => list.filter((x) => x.id !== p.id));
                  }}
                  className="absolute -top-1 -right-1 flex size-5 items-center justify-center rounded-full bg-black text-white [&_svg]:size-3"
                >
                  <X aria-hidden />
                </button>
              </li>
            ))}
            {photos.length < STATUS_MAX_PHOTOS && (
              <li className="shrink-0">
                <button
                  type="button"
                  onClick={() => photoInput.current?.click()}
                  aria-label={t('Add photos')}
                  className="flex h-16 w-12 items-center justify-center rounded border-2 border-dashed border-neutral-700 text-neutral-400 hover:text-white [&_svg]:size-5"
                >
                  <ImagePlus aria-hidden />
                </button>
              </li>
            )}
          </ol>
          {photos.length > 1 && (
            <Slider
              label={t('Seconds for each photo')}
              value={wanted}
              min={2}
              max={6}
              step={0.5}
              formatValue={() =>
                t('{s} s · {total} s in all', {
                  s: Number(each.toFixed(1)),
                  total: Number(length.toFixed(1)),
                })
              }
              onChange={setWanted}
            />
          )}
          <Field label={t('Caption (optional)')}>
            {(id) => (
              <TextArea
                id={id}
                rows={2}
                maxLength={90}
                value={caption}
                onChange={(e) => setCaption(e.target.value)}
                placeholder={t('e.g. Happy birthday Maa ❤️')}
              />
            )}
          </Field>
          {song ? (
            <div className="space-y-2 rounded-lg border border-neutral-800 p-3">
              <div className="flex items-center gap-2 text-sm text-neutral-200">
                <Music className="size-4 shrink-0" aria-hidden />
                <span className="min-w-0 flex-1 truncate">{song.name}</span>
                <Button
                  size="sm"
                  onClick={() => {
                    setPlaying(false);
                    setSong(null);
                  }}
                >
                  {t('Remove')}
                </Button>
              </div>
              {songRoom > 0 && (
                <Slider
                  label={t('Start the song at')}
                  value={Math.min(from, songRoom)}
                  min={0}
                  max={songRoom}
                  step={1}
                  formatValue={(v) => `${Math.floor(v / 60)}:${String(v % 60).padStart(2, '0')}`}
                  onChange={(v) => {
                    setPlaying(false);
                    setFrom(v);
                  }}
                />
              )}
            </div>
          ) : (
            <Button
              fullWidth
              icon={<Music />}
              disabled={!!busy}
              onClick={() => songInput.current?.click()}
            >
              {t('Add a song (from your phone)')}
            </Button>
          )}
        </>
      )}
      <HiddenFileInput
        ref={photoInput}
        accept="image/*"
        multiple
        onFiles={(files) => void addPhotos(Array.from(files))}
      />
      <HiddenFileInput
        ref={songInput}
        accept="audio/*,video/*"
        onFiles={(files) => files[0] && void pickSong(files[0])}
      />
    </ToolDialog>
  );
}
