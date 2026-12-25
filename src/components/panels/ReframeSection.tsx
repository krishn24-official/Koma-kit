import { Loader2, ScanFace, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Toggle } from '@/components/ui/Toggle';
import { useT } from '@/i18n';
import { askModel } from '@/store/modelAsk';
import {
  boxClips,
  followPeople,
  isTallDesign,
  makeTall,
  stopFollowing,
} from '@/store/reframeActions';
import { useEditorStore } from '@/store/useEditorStore';
import { useUiStore } from '@/store/useUiStore';

/**
 * Auto-reframe: a wide clip becomes a tall Reel that keeps the person in view, the clip
 * moving in its box to follow them like a camera would.
 */
export function ReframeSection() {
  const t = useT();
  const clips = useEditorStore((s) => boxClips(s.cells).length);
  const following = useEditorStore((s) => boxClips(s.cells).some((c) => c.reframe));
  const tall = useEditorStore((s) => s.canvasSize.height > s.canvasSize.width);
  const [toTall, setToTall] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => () => abortRef.current?.abort(), []);

  const follow = async () => {
    const toast = useUiStore.getState().showToast;
    if (!(await askModel('people'))) return;
    const controller = new AbortController();
    abortRef.current = controller;
    try {
      setBusy(t('Getting ready…'));
      if (toTall && !isTallDesign()) makeTall();
      const result = await followPeople((stage, f) => {
        const percent = Math.round(f * 100);
        setBusy(
          stage === 'download'
            ? t('Downloading the people finder… {percent}%', { percent })
            : t('Following the person… {percent}%', { percent }),
        );
      }, controller.signal);
      if (result.followed === 0) {
        toast(t('No one found in the video to follow.'), 'info');
      } else {
        toast(
          result.noPerson > 0
            ? t('Following the person in {count} clips. No one found in {missing}.', {
                count: result.followed,
                missing: result.noPerson,
              })
            : t('Following the person. Play it to see. Drag the video to place it by hand.'),
          'success',
        );
      }
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return;
      const message = error instanceof Error ? error.message : String(error);
      toast(t("Couldn't follow the person: {message}", { message }), 'error');
    } finally {
      if (abortRef.current === controller) abortRef.current = null;
      setBusy(null);
    }
  };

  return (
    <div className="space-y-3">
      <p className="text-xs text-neutral-500">
        {t(
          'Turns a wide video into a tall one that keeps the person in view, moving with them like a camera. Found on your device.',
        )}
      </p>
      {clips === 0 ? (
        <p className="text-sm text-neutral-400">{t('Add a video to a box first.')}</p>
      ) : (
        <>
          {!tall && (
            <Toggle label={t('Make the design 9:16')} checked={toTall} onChange={setToTall} />
          )}
          {busy ? (
            <div className="flex items-center gap-2">
              <p className="flex flex-1 items-center gap-2 text-sm text-neutral-300">
                <Loader2 className="size-4 animate-spin" aria-hidden />
                {busy}
              </p>
              <Button size="sm" icon={<X />} onClick={() => abortRef.current?.abort()}>
                {t('Cancel')}
              </Button>
            </div>
          ) : (
            <div className="flex flex-wrap gap-2">
              <Button variant="primary" size="sm" icon={<ScanFace />} onClick={() => void follow()}>
                {following ? t('Follow again') : t('Follow the person')}
              </Button>
              {following && (
                <Button size="sm" onClick={stopFollowing}>
                  {t('Stop following')}
                </Button>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}
