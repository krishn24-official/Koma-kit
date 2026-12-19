import { Music, Play, Sparkles, Trash2 } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { PanelSection } from '@/components/ui/PanelSection';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { Slider } from '@/components/ui/Slider';
import { Toggle } from '@/components/ui/Toggle';
import { useCurrentLayout } from '@/store/selectors';
import { useEditorStore } from '@/store/useEditorStore';
import { usePlaybackStore } from '@/store/usePlaybackStore';
import { useUiStore } from '@/store/useUiStore';
import type { ElementTransition, Sound } from '@/types';
import { beatSound, beatsOfFile, beatsOnTimeline, type BeatInfo } from '@/utils/beats';
import {
  applyBuildUp,
  buildLength,
  buildParts,
  DEFAULT_BUILD,
  hasBuildUp,
  removeBuildUp,
  type BuildOptions,
  type BeatStep,
  type BuildOrder,
} from '@/utils/buildUp';
import { cn } from '@/utils/cn';
import { resolveLayout } from '@/utils/layoutTree';

const STYLES: ReadonlyArray<{ value: ElementTransition; label: string }> = [
  { value: 'drop', label: 'Drop' },
  { value: 'stamp', label: 'Stamp' },
  { value: 'pop', label: 'Pop' },
  { value: 'fade', label: 'Fade' },
  { value: 'slide-up', label: 'Slide up' },
  { value: 'slide-left', label: 'Slide in' },
  { value: 'zoom', label: 'Zoom' },
  { value: 'blur', label: 'Blur' },
];

/** Anime-style entrances (see utils/animeFx). */
const ANIME_STYLES: ReadonlyArray<{ value: ElementTransition; label: string }> = [
  { value: 'impact', label: 'Impact' },
  { value: 'slash', label: 'Slash' },
  { value: 'dash', label: 'Speed dash' },
  { value: 'manga', label: 'Manga to colour' },
  { value: 'sparkle', label: 'Sparkle' },
  { value: 'glitch', label: 'Glitch in' },
  { value: 'ink', label: 'Ink brush' },
];

/** What happens once the whole poster is in. */
const FINISHES: ReadonlyArray<{ value: BuildOptions['finish']; label: string }> = [
  { value: 'none', label: 'Nothing' },
  { value: 'hit', label: 'Big hit' },
  { value: 'zoom', label: 'Slow zoom' },
];

const ORDERS: ReadonlyArray<{ value: BuildOrder; label: string }> = [
  { value: 'boxes-first', label: 'Pictures, then text' },
  { value: 'top-to-bottom', label: 'Top to bottom' },
];

const STEPS: ReadonlyArray<{ value: BeatStep; label: string }> = [
  { value: 1, label: 'Every beat' },
  { value: 2, label: 'Every 2nd' },
  { value: 4, label: 'Every 4th' },
];

/** Beats are looked for this far along the timeline (seconds). */
const BEAT_HORIZON = 600;

type BeatState =
  | { status: 'none' }
  | { status: 'finding' }
  | { status: 'failed' }
  | { status: 'ready'; info: BeatInfo };

/** The beat of a sound's file, found once it's there (the same file is only read once). */
function useBeats(sound: Sound | undefined): BeatState {
  const file = sound?.file;
  const [state, setState] = useState<{ file?: File; beat: BeatState }>({
    beat: { status: 'none' },
  });
  useEffect(() => {
    if (!file) return;
    let current = true;
    beatsOfFile(file).then(
      (info) => {
        if (current)
          setState({ file, beat: info ? { status: 'ready', info } : { status: 'failed' } });
      },
      () => {
        if (current) setState({ file, beat: { status: 'failed' } });
      },
    );
    return () => {
      current = false;
    };
  }, [file]);
  if (!file) return { status: 'none' };
  return state.file === file ? state.beat : { status: 'finding' };
}

const OPTIONS_KEY = 'koma-build-up';

function readOptions(): BuildOptions {
  try {
    const saved = JSON.parse(localStorage.getItem(OPTIONS_KEY) ?? 'null') as Partial<BuildOptions>;
    return { ...DEFAULT_BUILD, ...saved };
  } catch {
    return DEFAULT_BUILD;
  }
}

const seconds = (v: number) => `${v.toFixed(1)} s`;

/**
 * "Animate the poster": the poster starts empty and its pictures, text and stickers come
 * in one after another until it's complete, as an MP4 or GIF.
 */
export function BuildUpSection() {
  const cells = useEditorStore((s) => s.cells);
  const elements = useEditorStore((s) => s.elements);
  const boxes = useCurrentLayout().cells;
  const [options, setOptions] = useState(readOptions);
  const music = beatSound(useEditorStore((s) => s.sounds));
  const beat = useBeats(music);
  // The music's beats where it plays on the timeline (a repeating song's on every pass).
  const beats = useMemo(
    () =>
      music && beat.status === 'ready'
        ? beatsOnTimeline(music, beat.info.beats, BEAT_HORIZON)
        : undefined,
    [music, beat],
  );
  const onBeat = options.onBeat && beats !== undefined && beats.length > 0;
  // Waiting for the beat: Animate waits too.
  const waiting = options.onBeat && music !== undefined && beat.status === 'finding';
  const active = hasBuildUp({ cells, elements });
  // Counted as if applied now (a build-up already there is taken away first).
  const clean = removeBuildUp({ cells, elements });
  const parts = buildParts(clean, boxes, options.order).length;
  const ownTimed = clean.elements.filter((el) => el.timing && !el.hidden).length;

  const update = (patch: Partial<BuildOptions>) => {
    const next = { ...options, ...patch };
    setOptions(next);
    try {
      localStorage.setItem(OPTIONS_KEY, JSON.stringify(next));
    } catch {
      // Private mode: kept for this visit.
    }
    // Already animated: the change shows right away.
    if (active) apply(next, false);
  };

  const apply = (with_: BuildOptions, play: boolean) => {
    const s = useEditorStore.getState();
    const result = applyBuildUp(
      { cells: s.cells, elements: s.elements },
      resolveLayout(s.layoutRoot).cells,
      with_,
      beats,
    );
    useEditorStore.setState(result);
    if (play) {
      const playback = usePlaybackStore.getState();
      playback.seek(0);
      playback.play();
      useUiStore.getState().showToast('Animated. Download as MP4 or GIF to post it', 'success');
    }
  };

  const remove = () => {
    const s = useEditorStore.getState();
    useEditorStore.setState(removeBuildUp({ cells: s.cells, elements: s.elements }));
    usePlaybackStore.getState().pause();
    usePlaybackStore.getState().seek(0);
  };

  return (
    <PanelSection title="Animate the poster" section="animate-poster">
      <div className="space-y-3">
        <p className="text-xs text-neutral-400">
          The poster starts empty, then each picture and text comes in and lands in its place, one
          after another, until the poster is complete.
        </p>
        <div className="space-y-1.5" role="radiogroup" aria-label="How parts come in">
          <div className="grid grid-cols-4 gap-1.5">
            {STYLES.map((style) => (
              <StyleButton
                key={style.value}
                label={style.label}
                checked={options.style === style.value}
                onClick={() => update({ style: style.value })}
              />
            ))}
          </div>
          <p className="pt-1 text-[11px] font-medium tracking-wide text-neutral-500 uppercase">
            Anime
          </p>
          <div className="grid grid-cols-2 gap-1.5">
            {ANIME_STYLES.map((style) => (
              <StyleButton
                key={style.value}
                label={style.label}
                checked={options.style === style.value}
                onClick={() => update({ style: style.value })}
              />
            ))}
          </div>
        </div>
        <div className="space-y-1.5">
          <p className="text-xs text-neutral-400">When it's all in</p>
          <SegmentedControl
            ariaLabel="When it's all in"
            options={FINISHES}
            value={options.finish}
            onChange={(finish) => update({ finish })}
          />
        </div>
        <SegmentedControl
          ariaLabel="Order"
          options={ORDERS}
          value={options.order}
          onChange={(order) => update({ order })}
        />
        <div className="space-y-2 rounded-xl border border-neutral-800 p-2.5">
          <Toggle
            label="On the beat of the music"
            checked={options.onBeat}
            onChange={(on) => update({ onBeat: on })}
          />
          {options.onBeat && (
            <>
              <p className="flex items-start gap-1.5 text-xs text-neutral-400">
                <Music className="mt-0.5 size-3.5 shrink-0" aria-hidden />
                <span>
                  {!music
                    ? 'Add music under Sound below: each part then lands on its beat.'
                    : beat.status === 'ready'
                      ? `Each part lands on a beat of “${music.name}” (${Math.round(beat.info.bpm)} BPM).`
                      : beat.status === 'failed'
                        ? `Couldn't find a beat in “${music.name}”. Parts come in evenly instead.`
                        : `Finding the beat of “${music.name}”…`}
                </span>
              </p>
              {onBeat && (
                <SegmentedControl
                  ariaLabel="How often a part lands"
                  options={STEPS}
                  value={options.every}
                  onChange={(every) => update({ every })}
                />
              )}
            </>
          )}
        </div>
        {!onBeat && (
          <Slider
            label="Time between parts"
            min={0.1}
            max={1.5}
            step={0.1}
            value={options.gap}
            onChange={(gap) => update({ gap })}
            formatValue={seconds}
          />
        )}
        <Slider
          label="Each part takes"
          min={0.2}
          max={1.5}
          step={0.1}
          value={options.duration}
          onChange={(duration) => update({ duration })}
          formatValue={seconds}
        />
        <Slider
          label="Empty poster first"
          min={0}
          max={2}
          step={0.1}
          value={options.lead}
          onChange={(lead) => update({ lead })}
          formatValue={seconds}
        />
        {parts === 0 ? (
          <p className="text-xs text-neutral-500">Add pictures or text to animate.</p>
        ) : (
          <p className="text-xs text-neutral-500">
            {parts} {parts === 1 ? 'part comes' : 'parts come'} in over{' '}
            {seconds(buildLength(parts, options, beats))}, then the poster stays.
            {ownTimed > 0 &&
              ` ${ownTimed} ${ownTimed === 1 ? 'item keeps its' : 'items keep their'} own time.`}
          </p>
        )}
        <div className={cn('grid gap-2', active ? 'grid-cols-2' : 'grid-cols-1')}>
          <Button
            variant="primary"
            icon={active ? <Play /> : <Sparkles />}
            disabled={parts === 0 || waiting}
            onClick={() => apply(options, true)}
          >
            {waiting ? 'Finding the beat…' : active ? 'Play again' : 'Animate'}
          </Button>
          {active && (
            <Button variant="ghost" icon={<Trash2 />} onClick={remove}>
              Remove
            </Button>
          )}
        </div>
      </div>
    </PanelSection>
  );
}

function StyleButton({
  label,
  checked,
  onClick,
}: {
  label: string;
  checked: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={checked}
      onClick={onClick}
      className={cn(
        'rounded-lg px-1 py-1.5 text-xs font-medium transition-colors',
        checked
          ? 'bg-brand-500 text-white'
          : 'bg-neutral-800/70 text-neutral-300 hover:bg-neutral-700',
      )}
    >
      {label}
    </button>
  );
}
