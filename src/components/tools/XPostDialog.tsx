import { ClipboardPaste, MessageSquareQuote, Plus, Sparkles } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Field, TextInput } from '@/components/ui/Field';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { Toggle } from '@/components/ui/Toggle';
import { ToolDialog } from '@/components/ui/ToolDialog';
import { createPost } from '@/constants/elements';
import { useT } from '@/i18n';
import { designStarted, openEditor, startNewDesign } from '@/store/navigation';
import { canReadClipboardText, fillPostDesign, type PostShape } from '@/store/postActions';
import { useEditorStore } from '@/store/useEditorStore';
import { useUiStore } from '@/store/useUiStore';
import type { PostElement } from '@/types';
import { findPostLink, importPost, lookUpPost } from '@/utils/postImport';

/**
 * "Video from an X post": paste a post's link (or share it from the X app), pick a shape,
 * add a headline if you like, and a new design opens with the post card (its text,
 * picture or video, views and likes) over its own picture, blurred. Or add the card to
 * the design that's open.
 */
export function XPostDialog() {
  const t = useT();
  const open = useUiStore((s) => s.xPost);
  const sharedLink = useUiStore((s) => s.xPostLink);
  const close = () => useUiStore.getState().setXPost(false);
  const [link, setLink] = useState('');
  const [shape, setShape] = useState<PostShape>('story');
  const [headline, setHeadline] = useState('');
  const [blurBackground, setBlurBackground] = useState(true);
  const [busy, setBusy] = useState(false);
  /** How much of the post's video has come, in percent; null before it starts. */
  const [percent, setPercent] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [canPaste] = useState(canReadClipboardText);
  const [started, setStarted] = useState(designStarted);
  const found = findPostLink(link);

  // Each time it opens: whether there's a design to add to, and the shared link if any.
  useEffect(() => {
    if (!open) return;
    setStarted(designStarted());
    if (sharedLink) {
      setLink(sharedLink);
      setError(null);
    }
  }, [open, sharedLink]);

  // Looked up as soon as the link is there, so "Make it" only waits for the video.
  useEffect(() => {
    if (!open || !found) return;
    const timer = setTimeout(() => void lookUpPost(found).catch(() => undefined), 300);
    return () => clearTimeout(timer);
  }, [open, found]);

  const paste = async () => {
    try {
      const text = await navigator.clipboard.readText();
      setLink(findPostLink(text) ?? text.trim());
      setError(
        findPostLink(text) ? null : t('No link to a post on X in the clipboard. Copy one first'),
      );
    } catch {
      setError(t("Couldn't read the clipboard. Paste the link in the box"));
    }
  };

  /** Imports the post, then `putIn` puts it in. Errors stay in the window. */
  const run = async (putIn: (patch: Partial<PostElement>) => void) => {
    if (!found || busy) return;
    setBusy(true);
    setPercent(null);
    setError(null);
    try {
      // Imported first: a wrong link or a missing post keeps the current design.
      const { patch, warning } = await importPost(found, (fraction) =>
        setPercent(Math.floor(fraction * 100)),
      );
      putIn(patch);
      if (!useUiStore.getState().xPost) {
        useUiStore
          .getState()
          .showToast(
            warning ?? (patch.clip ? t('Post added with its video') : t('Post added')),
            warning ? 'info' : 'success',
          );
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : t("Couldn't import that post"));
    } finally {
      setBusy(false);
    }
  };

  const done = () => {
    setLink('');
    setHeadline('');
    close();
    openEditor('elements');
  };

  const make = () =>
    run((patch) =>
      startNewDesign(() => {
        fillPostDesign(patch, { shape, headline, blurBackground });
        done();
      }),
    );

  const addToDesign = () =>
    run((patch) => {
      useEditorStore.getState().addElement(createPost(patch));
      done();
    });

  if (!open) return null;

  return (
    <ToolDialog
      id="x-post"
      title={t('Video from an X post')}
      icon={<MessageSquareQuote />}
      busy={busy}
      onClose={close}
      footer={
        <>
          <Button
            variant="primary"
            size="lg"
            fullWidth
            icon={<Sparkles />}
            disabled={!found || busy}
            onClick={() => void make()}
          >
            {!busy
              ? t('Make it')
              : percent === null
                ? t('Getting the post…')
                : t('Getting the video… {p}%', { p: percent })}
          </Button>
          {started && (
            <Button
              size="sm"
              fullWidth
              icon={<Plus />}
              disabled={!found || busy}
              onClick={() => void addToDesign()}
            >
              {t('Add the card to my design instead')}
            </Button>
          )}
        </>
      }
    >
      <p className="text-sm text-neutral-400">
        {t(
          'Copy a post’s link in X (Share › Copy link) and paste it here. Its text, picture or video and likes come in as a card you can style.',
        )}
      </p>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void make();
        }}
      >
        <Field label={t('Link to the post')}>
          {(id) => (
            <div className="flex gap-2">
              <TextInput
                id={id}
                autoFocus
                inputMode="url"
                placeholder="x.com/…/status/…"
                value={link}
                onChange={(e) => {
                  setLink(e.target.value);
                  setError(null);
                }}
              />
              {canPaste && (
                <Button icon={<ClipboardPaste />} onClick={() => void paste()} disabled={busy}>
                  {t('Paste')}
                </Button>
              )}
            </div>
          )}
        </Field>
      </form>
      {link.trim() && !found && !error && (
        <p className="text-sm text-amber-300">
          {t("That doesn't look like a link to a post on X")}
        </p>
      )}
      {error && (
        <p role="alert" className="text-sm text-red-300">
          {error}
        </p>
      )}
      <SegmentedControl
        ariaLabel={t('Size')}
        options={[
          { value: 'story', label: t('Reel'), hint: '9:16' },
          { value: 'ig-post', label: t('Post'), hint: '4:5' },
          { value: 'ig-square', label: t('Square'), hint: '1:1' },
        ]}
        value={shape}
        onChange={setShape}
      />
      <Field label={t('Headline (optional)')}>
        {(id) => (
          <TextInput
            id={id}
            maxLength={40}
            placeholder={t('e.g. THOR')}
            value={headline}
            onChange={(e) => setHeadline(e.target.value)}
          />
        )}
      </Field>
      <Toggle
        label={t('Post’s picture behind, blurred')}
        checked={blurBackground}
        onChange={setBlurBackground}
      />
    </ToolDialog>
  );
}
