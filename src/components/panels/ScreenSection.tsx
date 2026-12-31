import {
  Clapperboard,
  Frame,
  ImagePlus,
  Image as ImageIcon,
  Laugh,
  MonitorPlay,
  Scissors,
  Smartphone,
  Square,
  Trash2,
} from 'lucide-react';
import { useRef, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { HiddenFileInput } from '@/components/ui/HiddenFileInput';
import { PanelSection } from '@/components/ui/PanelSection';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { Slider } from '@/components/ui/Slider';
import { TimeInput } from '@/components/ui/TimeInput';
import { Toggle } from '@/components/ui/Toggle';
import { ColorPicker } from '@/components/ui/ColorPicker';
import { DeviceCanvas } from '@/components/editor/ScreenView';
import {
  createDevice,
  createReaction,
  createScene,
  createScreen,
  deviceCorners,
  reactionCorners,
  sceneFullCorners,
  sceneWindowCorners,
} from '@/constants/elements';
import { CutoutKindPicker } from '@/components/editor/CutoutKindPicker';
import { lastCutoutKind, rememberCutoutKind, type CutoutKind } from '@/constants/cutoutModel';
import { askModel, cutoutModelId } from '@/store/modelAsk';
import {
  makeReactionMask,
  maskPlan,
  NOTHING_FOUND,
  type MaskProgress,
} from '@/utils/reactionMask';
import { pictureFromBlob } from '@/utils/postImport';
import { carryOnInNextShot, screenMediaFromFile } from '@/store/screenActions';
import { useEditorStore } from '@/store/useEditorStore';
import { useUiStore } from '@/store/useUiStore';
import type { DeviceKind, ReactionKind, ScreenElement } from '@/types';
import { cn } from '@/utils/cn';
import { DEVICE_COLORS, DEVICE_DEFAULT_COLOR, DEVICE_KINDS, DEVICE_SHAPES } from '@/utils/devices';
import { deviceOf, screenBounds } from '@/utils/screen';
import { formatTime } from '@/utils/timeline';

type Update = (patch: Partial<ScreenElement>) => void;

const FITS = [
  { value: 'cover', label: 'Keep shape' },
  { value: 'fill', label: 'Stretch' },
] as const satisfies ReadonlyArray<{ value: ScreenElement['fit']; label: string }>;

const percent = (v: number) => `${Math.round(v * 100)}%`;

/** Device size (its longer side, design units) that fits the canvas comfortably. */
function fittingDeviceSize(device: Exclude<DeviceKind, 'none'>): number {
  const { canvasSize } = useEditorStore.getState();
  const designH = (1080 * canvasSize.height) / canvasSize.width;
  const shape = DEVICE_SHAPES[device];
  const k = Math.min((0.75 * 1080) / shape.width, (0.7 * designH) / shape.height);
  return k * Math.max(shape.width, shape.height);
}

/**
 * "Clip on a screen" and "Device frame" in the Add tab: each picks the clip first. The
 * screen goes in the middle, ready for its corners to go on the screen in the video; the
 * device (a phone for a tall clip, a TV for a wide one) is sized to fit the canvas.
 */
export function ScreenAddButton() {
  const inputRef = useRef<HTMLInputElement>(null);
  const sceneRef = useRef<HTMLInputElement>(null);
  const [opening, setOpening] = useState<'screen' | 'device' | 'reaction' | 'scene' | null>(null);
  const mode = useRef<'screen' | 'device' | 'reaction'>('screen');
  // The scene fills the canvas (cut off at the sides or top if its shape differs).
  const addScene = async (file: File) => {
    setOpening('scene');
    try {
      const picture = await pictureFromBlob(file);
      const editor = useEditorStore.getState();
      const { canvasSize } = editor;
      const designH = (1080 * canvasSize.height) / canvasSize.width;
      const k = Math.max(1080 / Math.max(1, picture.width), designH / Math.max(1, picture.height));
      editor.addElement(
        createScene(picture, picture.width * k, picture.height * k, { x: 0.5, y: 0.5 }),
      );
      useUiStore
        .getState()
        .showToast(
          'Drag the 4 dots onto the window or sky, add your clip, then cut out the character',
          'info',
        );
    } catch {
      useUiStore.getState().showToast("Couldn't open that picture", 'error');
    } finally {
      setOpening(null);
    }
  };
  const add = async (file: File) => {
    setOpening(mode.current);
    try {
      const media = await screenMediaFromFile(file);
      const editor = useEditorStore.getState();
      if (mode.current === 'reaction') {
        // A face-cam in the bottom right corner, to start with.
        const { canvasSize } = editor;
        const designH = (1080 * canvasSize.height) / canvasSize.width;
        const size = Math.min(1080, designH) * 0.36;
        editor.addElement(
          createReaction(media, 'circle', size, {
            x: (1080 - size / 2 - 40) / 1080,
            y: (designH - size / 2 - 40) / designH,
          }),
        );
        useUiStore.getState().showToast('Pick Circle, Rounded or Cut out in its settings', 'info');
        return;
      }
      if (mode.current === 'device') {
        const device = media.height > media.width ? 'phone' : 'tv';
        editor.addElement(createDevice(device, fittingDeviceSize(device), { media }));
        useUiStore
          .getState()
          .showToast(
            'Pick another device or color in its settings. Drag the corners to tilt it.',
            'info',
          );
        return;
      }
      editor.addElement(createScreen(560, { media }));
      // The screen goes on a TV in a video or picture behind it: say so if there's none yet.
      const behind = Object.values(editor.cells).some((items) => items.length > 0);
      useUiStore
        .getState()
        .showToast(
          behind
            ? 'Drag the 4 corner dots onto the corners of the screen in your video'
            : 'Now put the video with the TV in the box behind (tap it), then drag the 4 corner dots onto its screen',
          'info',
        );
    } catch {
      useUiStore.getState().showToast("Couldn't open that clip or picture", 'error');
    } finally {
      setOpening(null);
    }
  };
  const pick = (which: 'screen' | 'device' | 'reaction') => {
    mode.current = which;
    inputRef.current?.click();
  };
  return (
    <div className="grid grid-cols-2 gap-2">
      <Button
        size="sm"
        icon={<MonitorPlay />}
        loading={opening === 'screen'}
        title="Play a clip on a TV, phone or monitor in your video, in perspective"
        onClick={() => pick('screen')}
      >
        Clip on a screen
      </Button>
      <Button
        size="sm"
        icon={<Smartphone />}
        loading={opening === 'device'}
        title="Your clip playing in a phone, TV, laptop or other device frame"
        onClick={() => pick('device')}
      >
        Device frame
      </Button>
      <Button
        size="sm"
        className="col-span-2"
        icon={<Laugh />}
        loading={opening === 'reaction'}
        title="A GIF, clip or picture of someone reacting: in a face-cam circle or cut out"
        onClick={() => pick('reaction')}
      >
        Reaction GIF or clip
      </Button>
      <Button
        size="sm"
        className="col-span-2"
        icon={<ImageIcon />}
        loading={opening === 'scene'}
        title="A picture of someone watching, with your clip playing in its window, sky or TV and the character in front"
        onClick={() => sceneRef.current?.click()}
      >
        Scene with a window
      </Button>
      <HiddenFileInput
        ref={sceneRef}
        accept="image/*"
        onFiles={(files) => files[0] && void addScene(files[0])}
      />
      <HiddenFileInput
        ref={inputRef}
        accept="video/*,image/*"
        onFiles={(files) => files[0] && void add(files[0])}
      />
    </div>
  );
}

/** A small drawing of a device, for the picker. */
function DeviceThumb({ kind, color }: { kind: DeviceKind; color: string }) {
  if (kind === 'none') {
    return <MonitorPlay className="size-6 text-neutral-400" aria-hidden />;
  }
  const shape = DEVICE_SHAPES[kind];
  const k = 40 / Math.max(shape.width, shape.height);
  const width = shape.width * k;
  const height = shape.height * k;
  return (
    <div className="relative" style={{ width, height }}>
      <DeviceCanvas kind={kind} color={color} width={width} height={height} part="body" />
      <div
        className="absolute bg-gradient-to-br from-sky-400 to-fuchsia-500"
        style={{
          left: shape.screen.x * k,
          top: shape.screen.y * k,
          width: shape.screen.w * k,
          height: shape.screen.h * k,
          borderRadius: shape.screen.r * k,
        }}
      />
    </div>
  );
}

/** Pick the device around the clip, or none (a screen in the picture). */
function DevicePicker({ screen, update }: { screen: ScreenElement; update: Update }) {
  const choose = (device: DeviceKind) => {
    if (device === screen.device) return;
    if (device === 'none') {
      update({ device });
      return;
    }
    // Same size as now (its longer side), flat again, in the new device's shape. A color
    // that was the old device's own goes to the new device's own; one the user picked stays.
    const b = screenBounds(screen.corners);
    const old = deviceOf(screen);
    const own = old ? DEVICE_DEFAULT_COLOR[old] : '#17171a';
    update({
      device,
      corners: deviceCorners(device, Math.max(b.width, b.height)),
      ...(screen.deviceColor.toLowerCase() === own
        ? { deviceColor: DEVICE_DEFAULT_COLOR[device] }
        : {}),
      ...(!old && !screen.shadow ? { shadow: 0.5 } : {}),
    });
  };
  const options: DeviceKind[] = ['none', ...DEVICE_KINDS];
  return (
    <div className="grid grid-cols-4 gap-2" role="radiogroup" aria-label="Device">
      {options.map((kind) => (
        <button
          key={kind}
          type="button"
          role="radio"
          aria-checked={screen.device === kind}
          onClick={() => choose(kind)}
          className={cn(
            'flex flex-col items-center justify-end gap-1 rounded-lg border px-1 py-2 text-[11px] leading-tight transition-colors',
            screen.device === kind
              ? 'border-brand-500 bg-brand-500/15 text-white'
              : 'border-neutral-800 text-neutral-400 hover:bg-neutral-800',
          )}
        >
          <span className="flex h-10 items-center justify-center">
            <DeviceThumb kind={kind} color={screen.deviceColor} />
          </span>
          {kind === 'none' ? 'No frame' : DEVICE_SHAPES[kind].label}
        </button>
      ))}
    </div>
  );
}

/** Settings of a selected screen. */
export function ScreenFields({ screen, update }: { screen: ScreenElement; update: Update }) {
  if (screen.scene) return <SceneFields screen={screen} update={update} />;
  if (screen.reaction) return <ReactionFields screen={screen} update={update} />;
  return <ScreenOrDeviceFields screen={screen} update={update} />;
}

function ScreenOrDeviceFields({ screen, update }: { screen: ScreenElement; update: Update }) {
  const media = screen.media;
  const device = deviceOf(screen);
  // Back to a flat rectangle the size of the current shape (to start the corners over).
  const flatten = () => {
    const b = screenBounds(screen.corners);
    if (device) {
      update({ corners: deviceCorners(device, Math.max(b.width, b.height)) });
      return;
    }
    const w = b.width / 2;
    const h = b.height / 2;
    update({
      corners: [
        { x: -w, y: -h },
        { x: w, y: -h },
        { x: w, y: h },
        { x: -w, y: h },
      ],
    });
  };

  return (
    <PanelSection title={device ? 'Device frame' : 'Clip on a screen'}>
      <div className="space-y-4">
        <DevicePicker screen={screen} update={update} />
        {device ? (
          <>
            <ColorPicker
              label="Device color"
              value={screen.deviceColor}
              onChange={(deviceColor) => update({ deviceColor })}
              swatches={DEVICE_COLORS}
            />
            <p className="text-xs text-neutral-400">
              Drag inside to move it, pinch or use Size to resize. Drag a corner dot to tilt it in
              perspective; Reset corners makes it flat again.
            </p>
          </>
        ) : (
          <p className="text-xs text-neutral-400">
            Drag the 4 corner dots onto the corners of the TV, phone or monitor in your video (pause
            on a frame where it shows well). Set when it shows under Timing, so it goes away when
            the shot changes.
          </p>
        )}

        <ClipPicker screen={screen} update={update} />

        <SegmentedControl
          ariaLabel="How the clip fits the screen"
          options={FITS}
          value={screen.fit}
          onChange={(fit) => update({ fit })}
        />

        {media?.kind === 'video' && (
          <p className="text-xs text-neutral-400">
            Clip, {formatTime(media.duration)} long. It plays from when the screen appears.
          </p>
        )}
        <ClipControls screen={screen} update={update} />

        <Slider
          label="Reflection"
          min={0}
          max={1}
          step={0.05}
          value={screen.glare}
          onChange={(glare) => update({ glare })}
          formatValue={percent}
        />
        <Slider
          label="Shadow"
          min={0}
          max={1}
          step={0.05}
          value={screen.shadow ?? 0}
          onChange={(shadow) => update({ shadow })}
          formatValue={percent}
        />
        <Slider
          label="Screen light around it"
          min={0}
          max={1}
          step={0.05}
          value={screen.glow}
          onChange={(glow) => update({ glow })}
          formatValue={percent}
        />

        <div className="grid grid-cols-2 gap-2">
          <Button
            size="sm"
            icon={<Clapperboard />}
            title="The shot changes at the playhead: a copy carries the clip on, with its own corners"
            onClick={() => carryOnInNextShot(screen.id)}
          >
            Next shot
          </Button>
          <Button size="sm" icon={<Square />} onClick={flatten}>
            {device ? 'Make it flat' : 'Reset corners'}
          </Button>
        </div>
      </div>
    </PanelSection>
  );
}

const REACTION_LOOKS = [
  { value: 'circle', label: 'Circle' },
  { value: 'rounded', label: 'Rounded' },
  { value: 'cutout', label: 'Cut out' },
] as const satisfies ReadonlyArray<{ value: ReactionKind; label: string }>;

/** Making a cut-out's masks: where it's at, and how to stop it. */
interface MaskJob {
  stop: AbortController;
  progress: MaskProgress;
}

const MODEL_NAME: Record<CutoutKind, string> = { anime: 'Anime', general: 'Photo' };

/**
 * Cutting the character out of `source` (a clip, GIF or picture): the model to use, the
 * button, and progress while it runs. A result with nobody in it isn't kept: the other
 * model is suggested instead.
 */
function CharacterCutout({
  id,
  source,
  hasMask,
  idle,
  done,
}: {
  /** The screen the mask goes on. */
  id: string;
  source: Parameters<typeof makeReactionMask>[0] | null;
  hasMask: boolean;
  /** What it does, before it's done. */
  idle: string;
  /** What it did, once done. */
  done: string;
}) {
  const [model, setModel] = useState<CutoutKind>(lastCutoutKind);
  const [job, setJob] = useState<MaskJob | null>(null);
  const frames = source ? maskPlan(source.kind === 'video' ? source.duration : 0).count : 0;

  const run = async () => {
    if (!source || job) return;
    if (!(await askModel(cutoutModelId(model)))) return;
    rememberCutoutKind(model);
    const stop = new AbortController();
    setJob({ stop, progress: { step: 'model', fraction: 0 } });
    try {
      const { mask, kept } = await makeReactionMask(
        source,
        model,
        (progress) => setJob((j) => (j ? { ...j, progress } : j)),
        stop.signal,
      );
      if (kept < NOTHING_FOUND) {
        URL.revokeObjectURL(mask.src);
        const other = model === 'anime' ? 'general' : 'anime';
        useUiStore
          .getState()
          .showToast(
            `No character found with ${MODEL_NAME[model]}. Pick ${MODEL_NAME[other]} and try again.`,
            'error',
          );
        setModel(other);
        return;
      }
      useEditorStore.getState().updateElement(id, { mask });
      useUiStore.getState().showToast('Character cut out', 'success');
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return;
      useUiStore
        .getState()
        .showToast(
          error instanceof Error && error.message ? error.message : "Couldn't cut out the character",
          'error',
        );
    } finally {
      setJob(null);
    }
  };

  return (
    <div className="space-y-3">
      <p className="text-xs text-neutral-400">
        {hasMask
          ? done
          : `${idle} An AI model finds the character in ${frames === 1 ? 'the picture' : `${frames} frames`} on this device (nothing is uploaded). If it finds nobody, try the other kind.`}
      </p>
      {!job && <CutoutKindPicker value={model} onChange={setModel} />}
      {job ? (
        <div className="space-y-2">
          <div className="h-2 overflow-hidden rounded-full bg-neutral-800">
            <div
              className="h-full bg-brand-500 transition-[width]"
              style={{ width: `${Math.round(job.progress.fraction * 100)}%` }}
            />
          </div>
          <div className="flex items-center justify-between text-xs text-neutral-400">
            <span>
              {job.progress.step === 'model'
                ? `Getting the model ready… ${Math.round(job.progress.fraction * 100)}%`
                : `Cutting out… ${Math.round(job.progress.fraction * frames)} of ${frames}`}
            </span>
            <Button size="sm" variant="ghost" onClick={() => job.stop.abort()}>
              Stop
            </Button>
          </div>
        </div>
      ) : (
        <Button
          size="sm"
          fullWidth
          variant={hasMask ? 'secondary' : 'primary'}
          icon={<Scissors />}
          disabled={!source}
          onClick={() => void run()}
        >
          {hasMask ? 'Cut out again' : 'Cut out the character'}
        </Button>
      )}
    </div>
  );
}

/** A screen's clip or picture: a small preview, Replace (or Add) and Remove. */
function ClipPicker({
  screen,
  update,
  addLabel = 'Add clip or picture',
  removable = true,
}: {
  screen: ScreenElement;
  update: Update;
  addLabel?: string;
  removable?: boolean;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [opening, setOpening] = useState(false);
  const media = screen.media;
  const pick = async (file: File) => {
    setOpening(true);
    try {
      update({ media: await screenMediaFromFile(file), clipStart: 0 });
    } catch {
      useUiStore.getState().showToast("Couldn't open that clip or picture", 'error');
    } finally {
      setOpening(false);
    }
  };
  return (
    <>
      <div className="flex items-center gap-2">
        <MediaThumb media={media} />
        <Button
          size="sm"
          icon={<ImagePlus />}
          loading={opening}
          onClick={() => inputRef.current?.click()}
        >
          {media ? 'Replace' : addLabel}
        </Button>
        {media && removable && (
          <Button
            size="sm"
            variant="ghost"
            icon={<Trash2 />}
            onClick={() => update({ media: null, clipStart: 0 })}
          >
            Remove
          </Button>
        )}
      </div>
      <HiddenFileInput
        ref={inputRef}
        accept="video/*,image/*"
        onFiles={(files) => files[0] && void pick(files[0])}
      />
    </>
  );
}

/** A small preview of a clip or picture (nothing when there's none). */
function MediaThumb({ media }: { media: { kind: 'video' | 'image'; src: string } | null }) {
  if (media?.kind === 'video') {
    return (
      <video
        src={media.src}
        muted
        playsInline
        preload="metadata"
        className="size-10 shrink-0 rounded-md bg-neutral-800 object-cover"
      />
    );
  }
  if (media?.kind === 'image') {
    return (
      <img
        src={media.src}
        alt=""
        draggable={false}
        className="size-10 shrink-0 rounded-md bg-neutral-800 object-cover"
      />
    );
  }
  return null;
}

/** Where a screen's clip starts, its sound, and whether it repeats. */
function ClipControls({ screen, update }: { screen: ScreenElement; update: Update }) {
  const media = screen.media;
  if (media?.kind !== 'video') return null;
  return (
    <>
      <TimeInput
        label="Start the clip at"
        value={screen.clipStart}
        onChange={(v) =>
          update({
            clipStart: Math.min(Math.max(0, v ?? 0), Math.max(0, media.duration - 0.1)),
          })
        }
      />
      <Toggle
        label="Sound"
        checked={!media.muted}
        onChange={(on) => update({ media: { ...media, muted: !on } })}
      />
      <Toggle
        label="Repeat until the end"
        checked={media.loop}
        onChange={(loop) => update({ media: { ...media, loop } })}
      />
    </>
  );
}

/** Settings of a selected reaction: its look, the cut-out, border, clip and shadow. */
function ReactionFields({ screen, update }: { screen: ScreenElement; update: Update }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [opening, setOpening] = useState(false);
  const reaction = screen.reaction!;
  const media = screen.media;
  const size = () => {
    const b = screenBounds(screen.corners);
    return Math.max(b.width, b.height);
  };

  const pick = async (file: File) => {
    setOpening(true);
    try {
      const next = await screenMediaFromFile(file);
      update({
        media: next.kind === 'video' ? { ...next, loop: true } : next,
        clipStart: 0,
        mask: null,
        corners: reactionCorners(reaction.kind, next, size()),
      });
    } catch {
      useUiStore.getState().showToast("Couldn't open that GIF, clip or picture", 'error');
    } finally {
      setOpening(false);
    }
  };

  const setLook = (kind: ReactionKind) =>
    update({
      reaction: { ...reaction, kind },
      corners: reactionCorners(kind, media, size()),
    });

  return (
    <PanelSection title="Reaction">
      <div className="space-y-4">
        <div className="flex items-center gap-2">
          <MediaThumb media={media} />
          <Button
            size="sm"
            icon={<ImagePlus />}
            loading={opening}
            onClick={() => inputRef.current?.click()}
          >
            Replace
          </Button>
        </div>
        <HiddenFileInput
          ref={inputRef}
          accept="image/*,video/*"
          onFiles={(files) => files[0] && void pick(files[0])}
        />

        <SegmentedControl
          ariaLabel="How the reaction looks"
          options={REACTION_LOOKS}
          value={reaction.kind}
          onChange={setLook}
        />

        {reaction.kind === 'cutout' ? (
          <CharacterCutout
            id={screen.id}
            source={media}
            hasMask={Boolean(screen.mask)}
            idle="Keeps only the character, with no background."
            done="The character is cut out. Put it next to or in front of the TV or phone."
          />
        ) : (
          <>
            <Slider
              label="Border"
              min={0}
              max={30}
              step={1}
              value={reaction.borderWidth}
              onChange={(borderWidth) => update({ reaction: { ...reaction, borderWidth } })}
              formatValue={(v) => String(Math.round(v))}
            />
            {reaction.borderWidth > 0 && (
              <ColorPicker
                label="Border color"
                value={reaction.borderColor}
                onChange={(borderColor) => update({ reaction: { ...reaction, borderColor } })}
                swatches={['#ffffff', '#000000', '#ef4444', '#facc15', '#22c55e', '#3b82f6']}
              />
            )}
          </>
        )}

        <ClipControls screen={screen} update={update} />
        <Slider
          label="Shadow"
          min={0}
          max={1}
          step={0.05}
          value={screen.shadow ?? 0}
          onChange={(shadow) => update({ shadow })}
          formatValue={percent}
        />
      </div>
    </PanelSection>
  );
}

/**
 * Settings of a selected scene with a window: its picture, the clip in its window, the
 * character cut out in front, and how the window looks.
 */
function SceneFields({ screen, update }: { screen: ScreenElement; update: Update }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [opening, setOpening] = useState(false);
  const scene = screen.scene!;
  const picture = scene.picture;

  // A new picture keeps the scene as wide; its window starts over, its cut-out too.
  const replace = async (file: File) => {
    setOpening(true);
    try {
      const next = await pictureFromBlob(file);
      const width = scene.width;
      const height = (width * next.height) / Math.max(1, next.width);
      update({
        scene: { picture: next, width, height },
        corners: sceneWindowCorners(width, height),
        mask: null,
      });
    } catch {
      useUiStore.getState().showToast("Couldn't open that picture", 'error');
    } finally {
      setOpening(false);
    }
  };

  return (
    <PanelSection title="Scene with a window">
      <div className="space-y-4">
        <p className="text-xs text-neutral-400">
          Drag the 4 dots onto the window, sky or TV in the picture: the clip plays there. Cut out
          the character so they sit in front of it.
        </p>
        <div className="flex items-center gap-2">
          <MediaThumb media={{ kind: 'image', src: picture.src }} />
          <Button
            size="sm"
            icon={<ImagePlus />}
            loading={opening}
            onClick={() => inputRef.current?.click()}
          >
            Replace picture
          </Button>
        </div>
        <HiddenFileInput
          ref={inputRef}
          accept="image/*"
          onFiles={(files) => files[0] && void replace(files[0])}
        />

        <div className="space-y-2">
          <p className="text-xs font-medium text-neutral-300">Clip in the window</p>
          <ClipPicker screen={screen} update={update} addLabel="Add the clip" />
        </div>
        <SegmentedControl
          ariaLabel="How the clip fits the window"
          options={FITS}
          value={screen.fit}
          onChange={(fit) => update({ fit })}
        />
        <ClipControls screen={screen} update={update} />

        <div className="space-y-2">
          <p className="text-xs font-medium text-neutral-300">Character in front</p>
          <CharacterCutout
            id={screen.id}
            source={{ ...picture, kind: 'image', duration: 0 }}
            hasMask={Boolean(screen.mask)}
            idle="Keeps the character in the picture in front of the clip."
            done="The character sits in front of the clip. Move the window dots freely: they stay in front."
          />
          {screen.mask && (
            <Button size="sm" variant="ghost" icon={<Trash2 />} onClick={() => update({ mask: null })}>
              Remove the cut-out
            </Button>
          )}
        </div>

        <div className="grid grid-cols-2 gap-2">
          <Button
            size="sm"
            icon={<Square />}
            title="The clip fills the whole picture, behind the character"
            onClick={() => update({ corners: sceneFullCorners(scene) })}
          >
            Whole picture
          </Button>
          <Button
            size="sm"
            icon={<Frame />}
            onClick={() => update({ corners: sceneWindowCorners(scene.width, scene.height) })}
          >
            Reset window
          </Button>
        </div>

        <Slider
          label="Reflection"
          min={0}
          max={1}
          step={0.05}
          value={screen.glare}
          onChange={(glare) => update({ glare })}
          formatValue={percent}
        />
        <Slider
          label="Screen light around it"
          min={0}
          max={1}
          step={0.05}
          value={screen.glow}
          onChange={(glow) => update({ glow })}
          formatValue={percent}
        />
      </div>
    </PanelSection>
  );
}
