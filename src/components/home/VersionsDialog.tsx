/**
 * Earlier versions of the design (kept by autosave): open one to go back to it. The
 * design open now is kept as a version too, so nothing is lost by trying one.
 */
import { History, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { IconButton } from '@/components/ui/IconButton';
import { listVersions, openVersion, type DesignVersion } from '@/store/autosave';
import { openEditor } from '@/store/navigation';
import { useUiStore } from '@/store/useUiStore';
import { whenSaved } from '@/utils/whenSaved';

export function VersionsDialog() {
  const open = useUiStore((s) => s.versions);
  const [versions, setVersions] = useState<DesignVersion[] | null>(null);
  const [thumbs, setThumbs] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    let urls: string[] = [];
    void listVersions()
      .then((list) => {
        const made: Record<string, string> = {};
        for (const v of list) if (v.thumbnail) made[v.id] = URL.createObjectURL(v.thumbnail);
        urls = Object.values(made);
        setThumbs(made);
        setVersions(list);
      })
      .catch(() => setVersions([]));
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') useUiStore.getState().setVersions(false);
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      urls.forEach((u) => URL.revokeObjectURL(u));
      setVersions(null);
    };
  }, [open]);

  if (!open) return null;
  const close = () => {
    if (!busy) useUiStore.getState().setVersions(false);
  };

  const pick = async (id: string) => {
    setBusy(id);
    try {
      await openVersion(id);
      useUiStore.getState().setVersions(false);
      openEditor();
      useUiStore
        .getState()
        .showToast('Earlier version opened. The design before it is kept as a version', 'success');
    } catch {
      useUiStore.getState().showToast("Couldn't open that version", 'error');
    } finally {
      setBusy(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-end justify-center bg-black/60 sm:items-center sm:p-4"
      onPointerDown={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="versions-title"
        className="flex max-h-[94dvh] w-full flex-col rounded-t-2xl border border-neutral-800 bg-neutral-900 shadow-2xl sm:max-h-[90dvh] sm:max-w-lg sm:rounded-2xl"
      >
        <div className="flex shrink-0 items-center justify-between border-b border-neutral-800 px-4 py-3">
          <h2 id="versions-title" className="flex items-center gap-2 font-semibold">
            <History className="size-5 text-brand-400" aria-hidden />
            Earlier versions
          </h2>
          <IconButton label="Close" icon={<X />} onClick={close} />
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4">
          <p className="mb-3 text-xs text-neutral-400">
            Kept in this browser every few minutes while you edit, and when another design replaces
            yours.
          </p>
          {versions === null ? null : versions.length === 0 ? (
            <p className="text-sm text-neutral-300">No earlier versions yet.</p>
          ) : (
            <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {versions.map((v) => (
                <li key={v.id} className="overflow-hidden rounded-xl border border-neutral-800">
                  <span className="flex h-28 items-center justify-center bg-neutral-950">
                    {thumbs[v.id] && (
                      <img
                        src={thumbs[v.id]}
                        alt=""
                        className="max-h-full max-w-full object-contain"
                      />
                    )}
                  </span>
                  <div className="space-y-1.5 p-2">
                    <p className="text-xs font-medium text-neutral-200">{whenSaved(v.savedAt)}</p>
                    <Button
                      size="sm"
                      fullWidth
                      loading={busy === v.id}
                      disabled={busy !== null}
                      onClick={() => void pick(v.id)}
                    >
                      Open
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
