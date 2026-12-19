import { Download, LayoutGrid, Share2 } from 'lucide-react';
import { useState } from 'react';
import { PostTextBox } from '@/components/download/PostTextBox';
import { Button } from '@/components/ui/Button';
import { Field, TextInput } from '@/components/ui/Field';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { canShareFiles } from '@/hooks/useExport';
import { usePaste } from '@/hooks/usePaste';
import { useTierStore } from '@/store/useTierStore';
import { useUiStore } from '@/store/useUiStore';
import { canvasToBlob, downloadBlob, sanitizeFileName } from '@/utils/download';
import { tierAltText, tierPostText } from '@/utils/listText';
import { renderTierList } from '@/utils/tierList';

type Format = 'png' | 'jpeg';
const FORMATS = [
  { value: 'jpeg', label: 'JPG' },
  { value: 'png', label: 'PNG' },
] as const satisfies ReadonlyArray<{ value: Format; label: string }>;

const WIDTHS = [
  { value: 1080, label: '1080 px' },
  { value: 1600, label: '1600 px' },
  { value: 2048, label: '2048 px', hint: 'Sharpest on X' },
] as const;

/** Download the tier list, share it, or put it into a box of the design. */
export function TierDownloadOptions({ onDone }: { onDone: () => void }) {
  const rows = useTierStore((s) => s.rows);
  const showToast = useUiStore((s) => s.showToast);
  const { place } = usePaste();
  const [format, setFormat] = useState<Format>('jpeg');
  const [width, setWidth] = useState<(typeof WIDTHS)[number]['value']>(2048);
  const [fileName, setFileName] = useState('tier-list');
  const [busy, setBusy] = useState<'download' | 'share' | 'design' | null>(null);
  const [canShare] = useState(canShareFiles);
  const ranked = rows.reduce((n, r) => n + r.items.length, 0);

  const create = async (type: Format, size: number) => {
    const { rows: r, items, look } = useTierStore.getState();
    const canvas = await renderTierList({ rows: r, items, look }, size);
    const blob = await canvasToBlob(canvas, `image/${type}`, 0.92);
    canvas.width = canvas.height = 0; // free the memory right away (phones)
    return new File([blob], `${sanitizeFileName(fileName)}.${type === 'png' ? 'png' : 'jpg'}`, {
      type: blob.type,
    });
  };

  const run = async (action: 'download' | 'share' | 'design') => {
    setBusy(action);
    try {
      if (action === 'design') {
        const file = await create('jpeg', 1600);
        useTierStore.getState().close();
        await place([file]);
        showToast('Tier list added to your design', 'success');
      } else {
        const file = await create(format, width);
        if (action === 'share') {
          try {
            await navigator.share({ files: [file] });
          } catch (e) {
            if (e instanceof DOMException && e.name === 'AbortError') return;
            useUiStore.getState().setReadyToShare(file);
          }
        } else {
          downloadBlob(file, file.name);
          showToast('Tier list downloaded', 'success', file);
        }
      }
      onDone();
    } catch (e) {
      console.error(e);
      showToast("Couldn't make the tier list. Try a smaller width", 'error');
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="space-y-4">
      <p className="text-sm text-neutral-300">
        {ranked} {ranked === 1 ? 'picture' : 'pictures'} in rows · unranked ones are left out
      </p>
      <SegmentedControl ariaLabel="Width" options={WIDTHS} value={width} onChange={setWidth} />
      <SegmentedControl ariaLabel="Format" options={FORMATS} value={format} onChange={setFormat} />
      <Field label="File name">
        {(id) => (
          <TextInput id={id} value={fileName} onChange={(e) => setFileName(e.target.value)} />
        )}
      </Field>
      <div className={canShare ? 'grid grid-cols-2 gap-2' : undefined}>
        <Button
          variant="primary"
          fullWidth
          icon={<Download />}
          loading={busy === 'download'}
          disabled={busy !== null}
          onClick={() => void run('download')}
        >
          Download
        </Button>
        {canShare && (
          <Button
            fullWidth
            icon={<Share2 />}
            loading={busy === 'share'}
            disabled={busy !== null}
            onClick={() => void run('share')}
          >
            Share
          </Button>
        )}
      </div>
      <Button
        fullWidth
        icon={<LayoutGrid />}
        loading={busy === 'design'}
        disabled={busy !== null}
        onClick={() => void run('design')}
      >
        Use in design
      </Button>
      <TierPostText />
    </div>
  );
}

/** Caption and alt text made from the tier list's rows. */
function TierPostText() {
  const [text] = useState(() => {
    const { rows, items, look } = useTierStore.getState();
    return { post: tierPostText(rows, items, look), alt: tierAltText(rows, items, look) };
  });
  return (
    <PostTextBox
      post={text.post}
      alts={[text.alt]}
      hashtagsKey="koma-tier-hashtags"
      hashtagsHint="Hashtags, kept for next time: #anime #tierlist"
      madeFrom="the tier list's rows and names"
      complete
    />
  );
}
