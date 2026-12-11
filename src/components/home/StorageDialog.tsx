/**
 * Storage on this device: how much space Koma Kit uses, the AI models it downloaded
 * (each can be deleted, and is downloaded again when needed), and Erase everything.
 */
import { HardDrive, Trash2, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { IconButton } from '@/components/ui/IconButton';
import { useUiStore } from '@/store/useUiStore';
import {
  DEVICE_MODELS,
  deleteModel,
  eraseEverything,
  formatBytes,
  savedModels,
  usedBytes,
  type DeviceModel,
} from '@/utils/deviceStorage';

export function StorageDialog() {
  const open = useUiStore((s) => s.storage);
  const [saved, setSaved] = useState<Set<string> | null>(null);
  const [used, setUsed] = useState<number | null>(null);
  const [busy, setBusy] = useState('');

  const refresh = async () => {
    const [models, bytes] = await Promise.all([savedModels(), usedBytes()]);
    setSaved(models);
    setUsed(bytes);
  };

  useEffect(() => {
    if (!open) return;
    void refresh();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') useUiStore.getState().setStorage(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  if (!open) return null;

  const close = () => {
    if (!busy) useUiStore.getState().setStorage(false);
  };

  const remove = async (model: DeviceModel) => {
    setBusy(model.id);
    try {
      await deleteModel(model);
      useUiStore.getState().showToast(`${model.name} deleted`, 'success');
    } catch {
      useUiStore.getState().showToast("Couldn't delete it. Try again", 'error');
    } finally {
      setBusy('');
      void refresh();
    }
  };

  const erase = async () => {
    if (
      !window.confirm(
        'Erase everything Koma Kit keeps on this device? Your open design, saved charts, ' +
          'templates, tier lists and other work, downloaded models and settings are deleted ' +
          'for good. Download anything you want to keep first.',
      )
    ) {
      return;
    }
    setBusy('erase');
    try {
      await eraseEverything(() =>
        useUiStore.getState().showToast('Close other Koma Kit tabs to finish erasing', 'info'),
      );
      try {
        localStorage.clear();
      } catch {
        // Storage unavailable.
      }
      window.location.reload();
    } catch {
      setBusy('');
      useUiStore.getState().showToast("Couldn't erase everything. Reload and try again", 'error');
    }
  };

  const modelBytes = DEVICE_MODELS.filter((m) => saved?.has(m.id)).reduce(
    (sum, m) => sum + m.bytes,
    0,
  );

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
        aria-labelledby="storage-title"
        className="flex max-h-[94dvh] w-full flex-col rounded-t-2xl border border-neutral-800 bg-neutral-900 shadow-2xl sm:max-h-[90dvh] sm:max-w-lg sm:rounded-2xl"
      >
        <div className="flex shrink-0 items-center justify-between border-b border-neutral-800 px-4 py-3">
          <h2 id="storage-title" className="flex items-center gap-2 font-semibold">
            <HardDrive className="size-5 text-brand-400" aria-hidden />
            Storage on this device
          </h2>
          <IconButton label="Close" icon={<X />} onClick={close} />
        </div>

        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain p-4">
          <p className="text-sm text-neutral-300">
            {used === null
              ? 'Koma Kit keeps your work and the AI tools you used in this browser.'
              : `Koma Kit uses about ${formatBytes(used)} in this browser` +
                (modelBytes > 0 ? `, ${formatBytes(modelBytes)} of it AI models.` : '.')}
          </p>

          <section>
            <h3 className="mb-1 text-sm font-semibold text-white">AI models</h3>
            <p className="mb-2 text-xs text-neutral-400">
              Downloaded the first time you use a tool. Deleting one frees its space; it's
              downloaded again the next time you need it.
            </p>
            <ul className="divide-y divide-neutral-800 rounded-xl border border-neutral-800">
              {DEVICE_MODELS.map((model) => {
                const isSaved = saved?.has(model.id) ?? false;
                return (
                  <li key={model.id} className="flex items-center gap-3 px-3 py-2.5">
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-white">{model.name}</p>
                      <p className="text-xs text-neutral-400">
                        {model.use} · {formatBytes(model.bytes)}
                      </p>
                    </div>
                    {saved === null ? null : isSaved ? (
                      <Button
                        size="sm"
                        icon={<Trash2 />}
                        loading={busy === model.id}
                        disabled={!!busy}
                        onClick={() => void remove(model)}
                      >
                        Delete
                      </Button>
                    ) : (
                      <span className="text-xs text-neutral-500">Not downloaded</span>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>

          <section className="rounded-xl border border-red-900/60 bg-red-950/20 p-3">
            <h3 className="text-sm font-semibold text-white">Erase everything</h3>
            <p className="mt-1 mb-3 text-xs text-neutral-400">
              Deletes your open design, saved charts, templates, tier lists and other work, the AI
              models and your settings from this device. It can't be undone.
            </p>
            <Button
              variant="danger"
              size="sm"
              icon={<Trash2 />}
              loading={busy === 'erase'}
              disabled={!!busy}
              onClick={() => void erase()}
            >
              Erase everything on this device
            </Button>
          </section>
        </div>
      </div>
    </div>
  );
}
