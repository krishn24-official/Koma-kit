/**
 * The speech recognition models for auto captions: OpenAI's Whisper (MIT,
 * https://github.com/openai/whisper), in the ONNX copies made for transformers.js with
 * word timings ("_timestamped": they also give the attention used to time each word).
 * Both hear Hindi, English and about 100 other languages.
 *
 * Kept apart from the code that runs them, so the editor can check whether one is
 * downloaded without loading the library.
 */

export type SpeechModelKind = 'quick' | 'better';

export interface SpeechModel {
  /** Hugging Face model id. */
  id: string;
  /** Pinned to a commit, so the files can't change under us. */
  revision: string;
  /** Size of its files together (to tell people before downloading). */
  bytes: number;
  label: string;
  /** What it's good for, in the picker. */
  hint: string;
}

export const SPEECH_MODELS: Record<SpeechModelKind, SpeechModel> = {
  quick: {
    id: 'onnx-community/whisper-base_timestamped',
    revision: '608c49e61301901684bc36cac8f74b95ff6b5a8e',
    bytes: 77_000_000,
    label: 'Quick',
    hint: 'Clear speech in English',
  },
  better: {
    id: 'onnx-community/whisper-small_timestamped',
    revision: '65caa70f294b46e1c33ff820aae6b16d048ab818',
    bytes: 249_000_000,
    label: 'Better',
    hint: 'Hindi, accents, noisy videos',
  },
};

/** Cache Storage the speech models (and their runtime) are kept in. */
export const SPEECH_CACHE = 'koma-kit-speech';

/** Its id in the list of models kept on this device (utils/deviceStorage). */
export const speechModelId = (kind: SpeechModelKind) =>
  kind === 'quick' ? ('speech-quick' as const) : ('speech-better' as const);

export const speechModelMb = (kind: SpeechModelKind) => Math.round(SPEECH_MODELS[kind].bytes / 1e6);

/** A saved file of `kind` (the library keeps each file under its own address). */
const isOwnFile = (kind: SpeechModelKind, url: string) =>
  url.includes(`/${SPEECH_MODELS[kind].id}/`) && url.endsWith('.onnx');

/** True if the model was downloaded before (no download needed). */
export async function isSpeechModelSaved(kind: SpeechModelKind): Promise<boolean> {
  try {
    const cache = await caches.open(SPEECH_CACHE);
    const keys = await cache.keys();
    // An encoder and a decoder.
    return keys.filter((request) => isOwnFile(kind, request.url)).length >= 2;
  } catch {
    return false;
  }
}

/** Frees the space the saved model uses. */
export async function deleteSpeechModel(kind: SpeechModelKind): Promise<void> {
  try {
    const cache = await caches.open(SPEECH_CACHE);
    for (const request of await cache.keys()) {
      if (request.url.includes(`/${SPEECH_MODELS[kind].id}/`)) await cache.delete(request);
    }
  } catch {
    // No Cache Storage: nothing saved.
  }
}

/** Languages the captions can be in. */
export type CaptionLanguage = 'auto' | 'english' | 'hindi' | 'hindi-to-english';

export const CAPTION_LANGUAGES: ReadonlyArray<{ id: CaptionLanguage; label: string }> = [
  { id: 'auto', label: 'Find it' },
  { id: 'english', label: 'English' },
  { id: 'hindi', label: 'Hindi' },
  { id: 'hindi-to-english', label: 'Hindi → English' },
];

const KIND_KEY = 'koma-kit-speech-kind';

export function lastSpeechModel(): SpeechModelKind {
  try {
    return localStorage.getItem(KIND_KEY) === 'better' ? 'better' : 'quick';
  } catch {
    return 'quick';
  }
}

export function rememberSpeechModel(kind: SpeechModelKind): void {
  try {
    localStorage.setItem(KIND_KEY, kind);
  } catch {
    // private mode: not remembered
  }
}
