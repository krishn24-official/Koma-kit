import { ClipboardPaste, Download, ImagePlus, MessageSquareQuote, Trash2 } from 'lucide-react';
import { useRef, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Field, TextArea, TextInput } from '@/components/ui/Field';
import { HiddenFileInput } from '@/components/ui/HiddenFileInput';
import { PanelSection } from '@/components/ui/PanelSection';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { Slider } from '@/components/ui/Slider';
import { Toggle } from '@/components/ui/Toggle';
import { createPost } from '@/constants/elements';
import { canReadClipboardText, pastePostLink } from '@/store/postActions';
import { useEditorStore } from '@/store/useEditorStore';
import { useUiStore } from '@/store/useUiStore';
import type { PostElement, PostPicture, PostTheme, PostVerified } from '@/types';
import { isVideoFile } from '@/utils/media';
import { clipFromBlob, importPost, pictureFromBlob } from '@/utils/postImport';
import { formatTime } from '@/utils/timeline';

type Update = (patch: Partial<PostElement>) => void;

const THEMES = [
  { value: 'light', label: 'Light' },
  { value: 'dim', label: 'Dim' },
  { value: 'dark', label: 'Dark' },
] as const satisfies ReadonlyArray<{ value: PostTheme; label: string }>;

const BADGES = [
  { value: 'none', label: 'None' },
  { value: 'blue', label: 'Blue' },
  { value: 'gold', label: 'Gold' },
  { value: 'gray', label: 'Gray' },
] as const satisfies ReadonlyArray<{ value: PostVerified; label: string }>;

const showError = (message: string) => useUiStore.getState().showToast(message, 'error');

/**
 * "Post card" in the Add section: an empty card to type in, and "Paste link", which
 * makes a filled-in card from a post link copied in the X app.
 */
export function PostAddButton() {
  const addElement = useEditorStore((s) => s.addElement);
  const [canPaste] = useState(canReadClipboardText);
  return (
    <div className={canPaste ? 'mt-2 grid grid-cols-2 gap-2' : 'mt-2'}>
      <Button
        size="sm"
        fullWidth
        icon={<MessageSquareQuote />}
        title="A post on X: import it from its link, or type it in"
        onClick={() => addElement(createPost())}
      >
        Post card
      </Button>
      {canPaste && (
        <Button
          size="sm"
          fullWidth
          icon={<ClipboardPaste />}
          title="Copy a post's link in X, then tap here"
          onClick={() => void pastePostLink()}
        >
          Paste link
        </Button>
      )}
    </div>
  );
}

/** Upload / replace / remove one of the card's pictures. */
function PictureField({
  label,
  picture,
  onChange,
}: {
  label: string;
  picture: PostPicture | null;
  onChange: (picture: PostPicture | null) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const pick = async (file: File) => {
    try {
      onChange(await pictureFromBlob(file));
    } catch {
      showError("Couldn't open that picture");
    }
  };
  return (
    <div>
      <p className="mb-1.5 text-sm text-neutral-300">{label}</p>
      <div className="flex items-center gap-2">
        {picture && (
          <img
            src={picture.src}
            alt=""
            draggable={false}
            className="size-10 shrink-0 rounded-md bg-neutral-800 object-cover"
          />
        )}
        <Button size="sm" icon={<ImagePlus />} onClick={() => inputRef.current?.click()}>
          {picture ? 'Replace' : 'Upload'}
        </Button>
        {picture && (
          <Button size="sm" variant="ghost" icon={<Trash2 />} onClick={() => onChange(null)}>
            Remove
          </Button>
        )}
      </div>
      <HiddenFileInput
        ref={inputRef}
        accept="image/*"
        onFiles={(files) => files[0] && void pick(files[0])}
      />
    </div>
  );
}

/** The post's picture or clip: upload either, replace or remove it, clip settings. */
function MediaField({ post, update }: { post: PostElement; update: Update }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [opening, setOpening] = useState(false);
  const { clip, media } = post;
  const pick = async (file: File) => {
    setOpening(true);
    try {
      if (isVideoFile(file)) update({ clip: await clipFromBlob(file), media: null });
      else update({ media: await pictureFromBlob(file), clip: null });
    } catch {
      showError(`Couldn't open that ${isVideoFile(file) ? 'video' : 'picture'}`);
    } finally {
      setOpening(false);
    }
  };
  return (
    <div className="space-y-3">
      <div>
        <p className="mb-1.5 text-sm text-neutral-300">Picture or clip in the post</p>
        <div className="flex items-center gap-2">
          {clip ? (
            <video
              src={clip.src}
              muted
              playsInline
              preload="metadata"
              className="size-10 shrink-0 rounded-md bg-neutral-800 object-cover"
            />
          ) : (
            media && (
              <img
                src={media.src}
                alt=""
                draggable={false}
                className="size-10 shrink-0 rounded-md bg-neutral-800 object-cover"
              />
            )
          )}
          <Button
            size="sm"
            icon={<ImagePlus />}
            loading={opening}
            onClick={() => inputRef.current?.click()}
          >
            {clip || media ? 'Replace' : 'Upload'}
          </Button>
          {(clip || media) && (
            <Button
              size="sm"
              variant="ghost"
              icon={<Trash2 />}
              onClick={() => update({ clip: null, media: null })}
            >
              Remove
            </Button>
          )}
        </div>
        <HiddenFileInput
          ref={inputRef}
          accept="image/*,video/*"
          onFiles={(files) => files[0] && void pick(files[0])}
        />
      </div>
      {clip && (
        <>
          <p className="text-xs text-neutral-400">
            Clip, {formatTime(clip.duration)} long. It plays from when the card appears; press play
            to watch it.
          </p>
          <Toggle
            label="Sound"
            checked={!clip.muted}
            onChange={(on) => update({ clip: { ...clip, muted: !on } })}
          />
          <Toggle
            label="Repeat until the end"
            checked={clip.loop}
            onChange={(loop) => update({ clip: { ...clip, loop } })}
          />
        </>
      )}
    </div>
  );
}

/** Settings of a selected post card. */
export function PostFields({ post, update }: { post: PostElement; update: Update }) {
  const [link, setLink] = useState(post.sourceUrl);
  const [importing, setImporting] = useState(false);

  const runImport = async () => {
    setImporting(true);
    try {
      const { patch, warning } = await importPost(link);
      // A new import replaces the picture or clip of the previous one.
      update({ media: null, clip: null, ...patch });
      if (warning) useUiStore.getState().showToast(warning, 'info');
      else {
        useUiStore
          .getState()
          .showToast(patch.clip ? 'Post imported with its clip' : 'Post imported', 'success');
      }
    } catch (error) {
      showError(error instanceof Error ? error.message : "Couldn't import that post");
    } finally {
      setImporting(false);
    }
  };

  return (
    <>
      <PanelSection title="Import from X">
        <form
          className="space-y-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (link.trim()) void runImport();
          }}
        >
          <TextInput
            type="url"
            inputMode="url"
            aria-label="Link to a post on X"
            placeholder="Paste a link: x.com/…/status/…"
            value={link}
            onChange={(e) => setLink(e.target.value)}
          />
          <Button
            type="submit"
            fullWidth
            variant="primary"
            icon={<Download />}
            disabled={!link.trim() || importing}
            loading={importing}
          >
            {importing ? 'Importing…' : 'Import post'}
          </Button>
          <p className="text-xs text-neutral-400">
            Fills in the name, profile picture, text, picture, date, replies and likes. X doesn't
            share views or reposts: type them below if you want them.
          </p>
        </form>
      </PanelSection>

      <PanelSection title="Post">
        <div className="space-y-4">
          <Field label="Name">
            {(id) => (
              <TextInput
                id={id}
                value={post.name}
                onChange={(e) => update({ name: e.target.value })}
              />
            )}
          </Field>
          <Field label="Handle">
            {(id) => (
              <TextInput
                id={id}
                value={post.handle}
                placeholder="without the @"
                onChange={(e) => update({ handle: e.target.value.replace(/^@+/, '') })}
              />
            )}
          </Field>
          <div>
            <p className="mb-1.5 text-sm text-neutral-300">Check mark</p>
            <SegmentedControl
              ariaLabel="Check mark"
              options={BADGES}
              value={post.verified}
              onChange={(verified) => update({ verified })}
            />
          </div>
          <Field label="Text">
            {(id) => (
              <TextArea
                id={id}
                rows={4}
                value={post.text}
                placeholder="What's happening?"
                onChange={(e) => update({ text: e.target.value })}
              />
            )}
          </Field>
          <PictureField
            label="Profile picture"
            picture={post.avatar}
            onChange={(avatar) => update({ avatar })}
          />
          <MediaField post={post} update={update} />
          <Field label="Date">
            {(id) => (
              <TextInput
                id={id}
                value={post.date}
                placeholder="10:14 AM · Mar 22, 2026"
                onChange={(e) => update({ date: e.target.value })}
              />
            )}
          </Field>
          <Field label="Views">
            {(id) => (
              <TextInput
                id={id}
                value={post.views}
                placeholder="e.g. 1.2M (empty = hidden)"
                onChange={(e) => update({ views: e.target.value })}
              />
            )}
          </Field>
          <Toggle
            label="Replies, reposts and likes"
            checked={post.showStats}
            onChange={(showStats) => update({ showStats })}
          />
          {post.showStats && (
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  ['replies', 'Replies'],
                  ['reposts', 'Reposts'],
                  ['likes', 'Likes'],
                ] as const
              ).map(([key, label]) => (
                <Field key={key} label={label}>
                  {(id) => (
                    <TextInput
                      id={id}
                      value={post[key]}
                      placeholder="0"
                      onChange={(e) => update({ [key]: e.target.value })}
                    />
                  )}
                </Field>
              ))}
            </div>
          )}
        </div>
      </PanelSection>

      <PanelSection title="Look">
        <div className="space-y-4">
          <SegmentedControl
            ariaLabel="Card color"
            options={THEMES}
            value={post.theme}
            onChange={(theme) => update({ theme })}
          />
          <Slider
            label="Width"
            min={200}
            max={2700}
            value={post.width}
            onChange={(width) => update({ width })}
            formatValue={(v) => String(Math.round(v))}
          />
          <Slider
            label="Text size"
            min={12}
            max={140}
            value={post.fontSize}
            onChange={(fontSize) => update({ fontSize })}
            formatValue={(v) => String(Math.round(v))}
          />
          <Slider
            label="Corner roundness"
            min={0}
            max={120}
            value={post.radius}
            onChange={(radius) => update({ radius })}
            formatValue={(v) => String(Math.round(v))}
          />
          <Slider
            label="Shadow"
            min={0}
            max={1}
            step={0.05}
            value={post.shadow}
            onChange={(shadow) => update({ shadow })}
            formatValue={(v) => `${Math.round(v * 100)}%`}
          />
        </div>
      </PanelSection>
    </>
  );
}
