import { ClipboardPaste, MessageSquareQuote, Sparkles } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Field, TextInput } from '@/components/ui/Field';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { ToolDialog } from '@/components/ui/ToolDialog';
import { createPost } from '@/constants/elements';
import { fromPreset, getCanvasPreset } from '@/constants/canvasSizes';
import { getPreset } from '@/constants/layouts';
import { useT } from '@/i18n';
import { openEditor, startNewDesign } from '@/store/navigation';
import { canReadClipboardText } from '@/store/postActions';
import { useEditorStore } from '@/store/useEditorStore';
import { useUiStore } from '@/store/useUiStore';
import { findPostLink, importPost } from '@/utils/postImport';

type Shape = 'story' | 'ig-post' | 'ig-square';

/**
 * "Video from an X post": paste a post's link, pick a shape, and a new design opens
 * with the post card (its text, picture or clip, and likes) ready to style and download.
 */
export function XPostDialog() {
  const t = useT();
  const open = useUiStore((s) => s.xPost);
  const close = () => useUiStore.getState().setXPost(false);
  const [link, setLink] = useState('');
  const [shape, setShape] = useState<Shape>('story');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [canPaste] = useState(canReadClipboardText);
  const found = findPostLink(link);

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

  const make = async () => {
    if (!found || busy) return;
    setBusy(true);
    setError(null);
    try {
      // Imported first: a wrong link or a missing post keeps the current design.
      const { patch, warning } = await importPost(found);
      const preset = getCanvasPreset(shape)!;
      startNewDesign(() => {
        const editor = useEditorStore.getState();
        editor.setCanvasSize(fromPreset(preset));
        // One box behind the card (add a picture or colour to it), no grid lines.
        const single = getPreset('single');
        useEditorStore.setState((s) => ({
          layoutRoot: single.root,
          presetId: single.id,
          style: { ...s.style, gap: 0, padding: 0, radius: 0 },
        }));
        editor.addElement(createPost(patch));
        setLink('');
        close();
        openEditor('elements');
        useUiStore
          .getState()
          .showToast(
            warning ?? (patch.clip ? t('Post added with its video') : t('Post added')),
            warning ? 'info' : 'success',
          );
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : t("Couldn't import that post"));
    } finally {
      setBusy(false);
    }
  };

  if (!open) return null;

  return (
    <ToolDialog
      id="x-post"
      title={t('Video from an X post')}
      icon={<MessageSquareQuote />}
      busy={busy}
      onClose={close}
      footer={
        <Button
          variant="primary"
          size="lg"
          fullWidth
          icon={<Sparkles />}
          disabled={!found || busy}
          onClick={() => void make()}
        >
          {busy ? t('Getting the post…') : t('Make it')}
        </Button>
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
    </ToolDialog>
  );
}
