import {
  ClipboardPaste,
  Download,
  ImagePlus,
  MessageSquareQuote,
  MessagesSquare,
  Plus,
  Quote,
  Trash2,
  X,
} from 'lucide-react';
import { useRef, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Field, TextArea, TextInput } from '@/components/ui/Field';
import { HiddenFileInput } from '@/components/ui/HiddenFileInput';
import { PanelSection } from '@/components/ui/PanelSection';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { Slider } from '@/components/ui/Slider';
import { Toggle } from '@/components/ui/Toggle';
import { createChat, createPost } from '@/constants/elements';
import { canReadClipboardText, pastePostLink } from '@/store/postActions';
import { useEditorStore } from '@/store/useEditorStore';
import { useUiStore } from '@/store/useUiStore';
import type {
  PostElement,
  PostPicture,
  PostPlatform,
  PostQuote,
  PostTheme,
  PostVerified,
} from '@/types';
import { MAX_POST_PHOTOS } from '@/utils/post';
import { isVideoFile } from '@/utils/media';
import { clipFromBlob, importPost, pictureFromBlob } from '@/utils/postImport';
import { formatTime } from '@/utils/timeline';

type Update = (patch: Partial<PostElement>) => void;

const THEMES = [
  { value: 'light', label: 'Light' },
  { value: 'dim', label: 'Dim' },
  { value: 'dark', label: 'Dark' },
] as const satisfies ReadonlyArray<{ value: PostTheme; label: string }>;
export const LIGHT_DARK = THEMES.filter((theme) => theme.value !== 'dim');

const PLATFORMS = [
  { value: 'x', label: 'X' },
  { value: 'instagram', label: 'Instagram' },
  { value: 'tiktok', label: 'TikTok' },
] as const satisfies ReadonlyArray<{ value: PostPlatform; label: string }>;

/** What each platform calls the counts it shows. */
const COUNTS: Record<
  PostPlatform,
  { title: string; fields: ReadonlyArray<['replies' | 'reposts' | 'likes' | 'saves', string]> }
> = {
  x: {
    title: 'Replies, reposts and likes',
    fields: [
      ['replies', 'Replies'],
      ['reposts', 'Reposts'],
      ['likes', 'Likes'],
    ],
  },
  instagram: {
    title: 'Buttons and counts',
    fields: [
      ['likes', 'Likes'],
      ['replies', 'Comments'],
      ['reposts', 'Shares'],
    ],
  },
  tiktok: {
    title: 'Buttons and counts',
    fields: [
      ['likes', 'Likes'],
      ['replies', 'Comments'],
      ['saves', 'Saves'],
      ['reposts', 'Shares'],
    ],
  },
};

const DATE_HINT: Record<PostPlatform, string> = {
  x: '10:14 AM · Mar 22, 2026',
  instagram: '2 hours ago',
  tiktok: '2h ago',
};

export const BADGES = [
  { value: 'none', label: 'None' },
  { value: 'blue', label: 'Blue' },
  { value: 'gold', label: 'Gold' },
  { value: 'gray', label: 'Gray' },
] as const satisfies ReadonlyArray<{ value: PostVerified; label: string }>;

const showError = (message: string) => useUiStore.getState().showToast(message, 'error');

/**
 * "Post card" in the Add section: an empty card to type in, "Paste link", which makes a
 * filled-in card from a post link copied in the X app, and "Chat", a made-up chat.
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
        title="A post on X, Instagram or TikTok: type it in, or import one from X"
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
      <div className={canPaste ? 'col-span-2' : 'mt-2'}>
        <Button
          size="sm"
          fullWidth
          icon={<MessagesSquare />}
          title="A made-up chat: WhatsApp, Instagram, X or phone messages"
          onClick={() => addElement(createChat())}
        >
          Chat
        </Button>
      </div>
    </div>
  );
}

/** Upload / replace / remove one of the card's pictures. */
export function PictureField({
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

/** The grid's 2nd to 4th photos: add more (several at once) or take one out. */
function MorePhotosField({ post, update }: { post: PostElement; update: Update }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const photos = post.photos ?? [];
  const room = MAX_POST_PHOTOS - 1 - photos.length;
  const add = async (files: File[]) => {
    try {
      const added = await Promise.all(files.slice(0, room).map((file) => pictureFromBlob(file)));
      update({ photos: [...photos, ...added] });
      if (files.length > room) showError(`A post shows up to ${MAX_POST_PHOTOS} photos`);
    } catch {
      showError("Couldn't open that picture");
    }
  };
  return (
    <div>
      <p className="mb-1.5 text-sm text-neutral-300">
        More photos ({photos.length + 1} of {MAX_POST_PHOTOS} in the post)
      </p>
      <div className="flex flex-wrap items-center gap-2">
        {photos.map((photo, i) => (
          <div key={photo.src} className="relative">
            <img
              src={photo.src}
              alt={`Photo ${i + 2}`}
              draggable={false}
              className="size-10 rounded-md bg-neutral-800 object-cover"
            />
            <button
              type="button"
              aria-label={`Remove photo ${i + 2}`}
              onClick={() => update({ photos: photos.filter((_, j) => j !== i) })}
              className="absolute -top-1.5 -right-1.5 flex size-5 items-center justify-center rounded-full bg-neutral-950 text-neutral-200 ring-1 ring-neutral-700 hover:text-white"
            >
              <X className="size-3" aria-hidden />
            </button>
          </div>
        ))}
        {room > 0 && (
          <Button size="sm" icon={<Plus />} onClick={() => inputRef.current?.click()}>
            {photos.length ? 'Add' : 'Add photos'}
          </Button>
        )}
      </div>
      <HiddenFileInput
        ref={inputRef}
        accept="image/*"
        multiple
        onFiles={(files) => files.length && void add(files)}
      />
    </div>
  );
}

const EMPTY_QUOTE: PostQuote = {
  name: 'Name',
  handle: 'handle',
  verified: 'none',
  avatar: null,
  text: 'The quoted post.',
  media: null,
  date: '',
};

/** The post it quotes: a smaller box under the card's own. */
function QuoteSection({ post, update }: { post: PostElement; update: Update }) {
  const quote = post.quote;
  if (!quote) {
    return (
      <PanelSection title="Quoted post">
        <Button size="sm" fullWidth icon={<Quote />} onClick={() => update({ quote: EMPTY_QUOTE })}>
          Add a quoted post
        </Button>
      </PanelSection>
    );
  }
  const set = (patch: Partial<PostQuote>) => update({ quote: { ...quote, ...patch } });
  return (
    <PanelSection title="Quoted post">
      <div className="space-y-3">
        <div className="grid grid-cols-2 gap-2">
          <Field label="Name">
            {(id) => (
              <TextInput
                id={id}
                value={quote.name}
                onChange={(e) => set({ name: e.target.value })}
              />
            )}
          </Field>
          <Field label="Handle">
            {(id) => (
              <TextInput
                id={id}
                value={quote.handle}
                onChange={(e) => set({ handle: e.target.value.replace(/^@+/, '') })}
              />
            )}
          </Field>
        </div>
        <div>
          <p className="mb-1.5 text-sm text-neutral-300">Check mark</p>
          <SegmentedControl
            ariaLabel="Quoted post's check mark"
            options={BADGES}
            value={quote.verified}
            onChange={(verified) => set({ verified })}
          />
        </div>
        <Field label="Text">
          {(id) => (
            <TextArea
              id={id}
              rows={3}
              value={quote.text}
              onChange={(e) => set({ text: e.target.value })}
            />
          )}
        </Field>
        <Field label="Date">
          {(id) => (
            <TextInput
              id={id}
              value={quote.date}
              placeholder="Mar 22"
              onChange={(e) => set({ date: e.target.value })}
            />
          )}
        </Field>
        <PictureField
          label="Its profile picture"
          picture={quote.avatar}
          onChange={(avatar) => set({ avatar })}
        />
        <PictureField
          label="Its picture"
          picture={quote.media}
          onChange={(media) => set({ media })}
        />
        <Button
          size="sm"
          variant="ghost"
          fullWidth
          icon={<Trash2 />}
          onClick={() => update({ quote: null })}
        >
          Remove quoted post
        </Button>
      </div>
    </PanelSection>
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
              onClick={() =>
                clip
                  ? update({ clip: null, media: null })
                  : // The grid's next photo takes the first one's place.
                    update({ media: post.photos?.[0] ?? null, photos: post.photos?.slice(1) ?? [] })
              }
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
  const [percent, setPercent] = useState<number | null>(null);
  const platform = post.platform ?? 'x';
  const counts = COUNTS[platform];

  const setPlatform = (next: PostPlatform) => {
    if (next === platform) return;
    update({
      platform: next,
      // Instagram and TikTok always show their buttons, and have no "dim".
      ...(next !== 'x' && platform === 'x' ? { showStats: true } : {}),
      ...(next !== 'x' && post.theme === 'dim' ? { theme: 'dark' as const } : {}),
    });
  };

  const runImport = async () => {
    setImporting(true);
    setPercent(null);
    try {
      const { patch, warning } = await importPost(link, (fraction) =>
        setPercent(Math.floor(fraction * 100)),
      );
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
      <PanelSection title="Style">
        <SegmentedControl
          ariaLabel="Post style"
          options={PLATFORMS}
          value={platform}
          onChange={setPlatform}
        />
        {platform !== 'x' && (
          <p className="mt-2 text-xs text-neutral-400">
            Add your own saved video or picture below, and type in the name and caption.
          </p>
        )}
      </PanelSection>

      {platform === 'x' && (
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
              {!importing
                ? 'Import post'
                : percent === null
                  ? 'Importing…'
                  : `Getting the video… ${percent}%`}
            </Button>
            <p className="text-xs text-neutral-400">
              Fills in the name, profile picture, text, picture or video, date, views, replies,
              reposts and likes. Any of them can be changed below.
            </p>
          </form>
        </PanelSection>
      )}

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
          {platform !== 'tiktok' && post.media && !post.clip && (
            <MorePhotosField post={post} update={update} />
          )}
          <Field label="Date">
            {(id) => (
              <TextInput
                id={id}
                value={post.date}
                placeholder={DATE_HINT[platform]}
                onChange={(e) => update({ date: e.target.value })}
              />
            )}
          </Field>
          {platform === 'x' && (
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
          )}
          <Toggle
            label={counts.title}
            checked={post.showStats}
            onChange={(showStats) => update({ showStats })}
          />
          {post.showStats && (
            <div
              className={
                platform === 'tiktok' ? 'grid grid-cols-2 gap-2' : 'grid grid-cols-3 gap-2'
              }
            >
              {counts.fields.map(([key, label]) => (
                <Field key={key} label={label}>
                  {(id) => (
                    <TextInput
                      id={id}
                      value={post[key] ?? ''}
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

      {platform === 'x' && <QuoteSection post={post} update={update} />}

      <LookSection
        post={post}
        update={update}
        themes={platform === 'x' ? THEMES : platform === 'instagram' ? LIGHT_DARK : null}
      />
    </>
  );
}

/** Colors, size, corners and shadow of a post or chat card. */
export function LookSection({
  post,
  update,
  themes,
}: {
  post: PostElement;
  update: Update;
  /** Null when the style has only one look. */
  themes: ReadonlyArray<{ value: PostTheme; label: string }> | null;
}) {
  return (
    <PanelSection title="Look">
      <div className="space-y-4">
        {themes && (
          <SegmentedControl
            ariaLabel="Card color"
            options={themes}
            value={post.theme}
            onChange={(theme) => update({ theme })}
          />
        )}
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
  );
}
