import { ArrowLeft, Clapperboard, Download, Film, Type } from 'lucide-react';
import { useRef, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { ColorPicker } from '@/components/ui/ColorPicker';
import { Field, TextArea } from '@/components/ui/Field';
import { HiddenFileInput } from '@/components/ui/HiddenFileInput';
import { PanelSection } from '@/components/ui/PanelSection';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { Slider } from '@/components/ui/Slider';
import { FontPicker } from '@/components/panels/FontPicker';
import { TEXT_COLOR_SWATCHES } from '@/constants/editor';
import { useGifStore } from '@/store/useGifStore';
import { useUiStore } from '@/store/useUiStore';
import { cn } from '@/utils/cn';
import { formatTime } from '@/utils/timeline';
import { GIF_VIDEO_ACCEPT } from './GifWorkspace';

const POSITIONS = [
  { value: 'top', label: 'Top' },
  { value: 'bottom', label: 'Bottom' },
] as const;

/** Back to the editor, and the video in use. */
export function GifVideoPanel() {
  const source = useGifStore((s) => s.source);
  const loading = useGifStore((s) => s.loading);
  const inputRef = useRef<HTMLInputElement>(null);
  return (
    <div className="space-y-6">
      <Button fullWidth icon={<ArrowLeft />} onClick={() => useGifStore.getState().close()}>
        Back to single design
      </Button>
      <PanelSection title="Video">
        {source && (
          <p className="mb-3 truncate text-sm text-neutral-300" title={source.name}>
            {source.name}
            <span className="text-neutral-500"> · {formatTime(source.duration)}</span>
          </p>
        )}
        <Button
          fullWidth
          icon={<Film />}
          loading={loading}
          onClick={() => inputRef.current?.click()}
        >
          {source ? 'Open another video' : 'Choose a video'}
        </Button>
        <HiddenFileInput
          ref={inputRef}
          accept={GIF_VIDEO_ACCEPT}
          onFiles={(files) => files[0] && void useGifStore.getState().setSource(files[0])}
        />
      </PanelSection>
      {source && (
        <Button
          variant="primary"
          fullWidth
          icon={<Download />}
          onClick={() => useUiStore.getState().setDownloadDialogOpen(true)}
        >
          Make GIF
        </Button>
      )}
    </div>
  );
}

/** The caption: text, place, size, font and colors. */
export function GifCaptionPanel() {
  const caption = useGifStore((s) => s.caption);
  const update = useGifStore((s) => s.updateCaption);
  return (
    <PanelSection title="Caption">
      <div className="space-y-4">
        <Field label="Text">
          {(id) => (
            <TextArea
              id={id}
              rows={2}
              value={caption.text}
              placeholder="e.g. ME WHEN THE OPENING DROPS"
              onChange={(e) => update({ text: e.target.value })}
            />
          )}
        </Field>
        <SegmentedControl
          ariaLabel="Caption place"
          options={POSITIONS}
          value={caption.position}
          onChange={(position) => update({ position })}
        />
        <Slider
          label="Size"
          min={0.03}
          max={0.16}
          step={0.005}
          value={caption.size}
          onChange={(size) => update({ size })}
          formatValue={(v) => `${Math.round(v * 1000) / 10}%`}
        />
        <FontPicker value={caption.fontId} onChange={(fontId) => update({ fontId })} />
        <ColorPicker
          label="Text color"
          value={caption.color}
          swatches={TEXT_COLOR_SWATCHES}
          onChange={(color) => update({ color })}
        />
        <ColorPicker
          label="Outline color"
          value={caption.outline}
          swatches={TEXT_COLOR_SWATCHES}
          onChange={(outline) => update({ outline })}
        />
      </div>
    </PanelSection>
  );
}

/** Sidebar (tablet/desktop) while the GIF maker is open. */
export function GifSidebar() {
  return (
    <aside className="hidden w-80 shrink-0 flex-col border-r border-neutral-800 bg-neutral-900/40 md:flex xl:w-96">
      <div className="min-h-0 flex-1 space-y-6 overflow-y-auto p-4">
        <GifVideoPanel />
        <GifCaptionPanel />
      </div>
    </aside>
  );
}

type Tab = 'video' | 'caption';
const TABS = [
  { id: 'video', label: 'Video', icon: Clapperboard },
  { id: 'caption', label: 'Caption', icon: Type },
] as const;

/** Phone: two tabs that open the panels under the preview. */
export function GifMobilePanel() {
  const open = useUiStore((s) => s.mobilePanelOpen);
  const [tab, setTab] = useState<Tab>('video');
  const toggle = (id: Tab) => {
    if (open && tab === id) useUiStore.getState().closeMobilePanel();
    else {
      setTab(id);
      useUiStore.setState({ mobilePanelOpen: true });
    }
  };
  return (
    <div className="shrink-0 md:hidden">
      {open && (
        <div className="max-h-[45dvh] overflow-y-auto overscroll-contain border-t border-neutral-800 bg-neutral-900 p-4">
          {tab === 'video' ? <GifVideoPanel /> : <GifCaptionPanel />}
        </div>
      )}
      <nav className="grid grid-cols-2 border-t border-neutral-800 bg-neutral-950 px-1 pb-[env(safe-area-inset-bottom)]">
        {TABS.map(({ id, label, icon: Icon }) => {
          const active = open && tab === id;
          return (
            <button
              key={id}
              type="button"
              aria-pressed={active}
              onClick={() => toggle(id)}
              className={cn(
                'flex flex-col items-center gap-1 py-2 text-xs font-medium transition-colors',
                active ? 'text-brand-400' : 'text-neutral-400 hover:text-neutral-200',
              )}
            >
              <Icon className="size-5" aria-hidden />
              {label}
            </button>
          );
        })}
      </nav>
    </div>
  );
}

/** Entry point in the Templates tab. */
export function GifEntrySection() {
  return (
    <PanelSection title="GIF maker">
      <Button fullWidth icon={<Clapperboard />} onClick={() => void useGifStore.getState().open()}>
        Make a GIF from a clip or episode
      </Button>
    </PanelSection>
  );
}
