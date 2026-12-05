import type {
  CanvasStyle,
  ExportFormat,
  ExportOptions,
  ImageTransform,
  VideoFormat,
} from '@/types';

/** Maximum zoom, relative to "cover" (image exactly filling its cell). */
export const MAX_ZOOM = 5;
export const WHEEL_ZOOM_SPEED = 0.0015;

export const DEFAULT_TRANSFORM: ImageTransform = { scale: 1, offsetX: 0, offsetY: 0 };

export const DEFAULT_STYLE: CanvasStyle = {
  gap: 8,
  padding: 0,
  radius: 0,
  backgroundType: 'solid',
  backgroundColor: '#0a0a0a',
  gradientFrom: '#7c3aed',
  gradientTo: '#e11d48',
  gradientAngle: 135,
  backgroundImage: null,
  backgroundBlur: 12,
  backgroundDim: 0.25,
  vignette: 0,
  grain: 0,
};

export const GRADIENT_PRESETS = [
  { name: 'Sunset', from: '#f97316', to: '#db2777' },
  { name: 'Neon', from: '#7c3aed', to: '#e11d48' },
  { name: 'Ocean', from: '#0ea5e9', to: '#1e3a8a' },
  { name: 'Sakura', from: '#fbcfe8', to: '#f472b6' },
  { name: 'Night', from: '#0f172a', to: '#4c1d95' },
  { name: 'Fire', from: '#facc15', to: '#dc2626' },
] as const;

export const BACKGROUND_LIMITS = {
  blur: { min: 0, max: 40 },
  dim: { min: 0, max: 0.8 },
} as const;

export const STYLE_LIMITS = {
  gap: { min: 0, max: 60 },
  padding: { min: 0, max: 100 },
  radius: { min: 0, max: 60 },
} as const;

export const BACKGROUND_SWATCHES = [
  '#000000',
  '#ffffff',
  '#171717',
  '#e11d48',
  '#f59e0b',
  '#16a34a',
  '#2563eb',
  '#7c3aed',
];

export const TEXT_COLOR_SWATCHES = [
  '#ffffff',
  '#000000',
  '#facc15',
  '#ef4444',
  '#38bdf8',
  '#a855f7',
];

export const TEXT_LINE_HEIGHT = 1.15;

export const EXPORT_SCALES = [
  { value: 1, label: '1×' },
  { value: 1.5, label: '1.5×' },
  { value: 2, label: '2×' },
] as const;

export const EXPORT_MIME: Record<ExportFormat, string> = {
  png: 'image/png',
  jpeg: 'image/jpeg',
  mp4: 'video/mp4',
  webm: 'video/webm',
  gif: 'image/gif',
};

export const EXPORT_EXTENSION: Record<ExportFormat, string> = {
  png: 'png',
  jpeg: 'jpg',
  mp4: 'mp4',
  webm: 'webm',
  gif: 'gif',
};

export const isVideoFormat = (format: ExportFormat): format is VideoFormat =>
  format === 'mp4' || format === 'webm' || format === 'gif';

export const VIDEO_WIDTHS = [
  { value: 720, label: '720p' },
  { value: 1080, label: '1080p' },
] as const;

export const VIDEO_FPS = 30;

/** GIFs are smaller: lower resolution and frame rate (and no sound). */
export const GIF_WIDTHS = [
  { value: 360, label: '360p' },
  { value: 480, label: '480p' },
  { value: 600, label: '600p' },
  { value: 720, label: '720p' },
] as const;
/** Frames per second a GIF can have (more is smoother but bigger). */
export const GIF_FPS_OPTIONS = [
  { value: 10, label: '10' },
  { value: 15, label: '15' },
  { value: 20, label: '20' },
  { value: 25, label: '25' },
] as const;
export const GIF_FPS = 15;
export const FRAME_DURATION = 1 / VIDEO_FPS;

/** X rejects longer videos for most accounts. */
export const X_MAX_VIDEO_SECONDS = 140;

/** How long a scheduled image stays on screen after the last video ends. */
export const IMAGE_TAIL_SECONDS = 2;

export const DEFAULT_EXPORT_OPTIONS: ExportOptions = {
  format: 'png',
  scale: 2,
  quality: 0.92,
  videoWidth: 1080,
  gifWidth: 480,
  gifFps: GIF_FPS,
  gifFit: true,
  clip: null,
  fileName: 'koma-kit-template',
};
