/**
 * Hears the words in the design's sound, on the device: the sound is cut into pieces
 * the model can hear at once (at pauses, silence left out) and sent to a worker running
 * Whisper (captionWorker.ts). The model is downloaded once and kept in Cache Storage.
 * Canceling stops the worker straight away.
 */
import {
  SPEECH_MODELS,
  type CaptionLanguage,
  type SpeechModel,
  type SpeechModelKind,
} from '@/constants/speechModel';
import { splitSound, type HeardWord, type SoundPiece } from '@/utils/captions';

export interface WorkerRequest {
  model: SpeechModel;
  samples: Float32Array;
  pieces: SoundPiece[];
  /** Whisper's name for the language, or null to find it. */
  language: string | null;
  task: 'transcribe' | 'translate';
}

export type WorkerReply =
  | { type: 'progress'; stage: 'download' | 'listen'; fraction: number }
  | { type: 'words'; words: HeardWord[] }
  | { type: 'error'; message: string };

export type ListenStage = 'download' | 'listen';

/** What Whisper is told for each choice. */
const LANGUAGE: Record<CaptionLanguage, Pick<WorkerRequest, 'language' | 'task'>> = {
  auto: { language: null, task: 'transcribe' },
  english: { language: 'english', task: 'transcribe' },
  hindi: { language: 'hindi', task: 'transcribe' },
  'hindi-to-english': { language: 'hindi', task: 'translate' },
};

/**
 * Every word said in `samples` (mono, 16 kHz), with when it's said. Empty when nothing
 * is said. Rejects with an AbortError when `signal` cancels it.
 */
export function transcribe(
  samples: Float32Array,
  options: {
    model: SpeechModelKind;
    language: CaptionLanguage;
    signal: AbortSignal;
    onProgress: (stage: ListenStage, fraction: number) => void;
  },
): Promise<HeardWord[]> {
  const pieces = splitSound(samples, 16000);
  if (pieces.length === 0) return Promise.resolve([]);

  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./captionWorker.ts', import.meta.url), {
      type: 'module',
    });
    const stop = () => {
      worker.terminate();
      options.signal.removeEventListener('abort', onAbort);
    };
    const onAbort = () => {
      stop();
      reject(new DOMException('Captions canceled', 'AbortError'));
    };
    if (options.signal.aborted) {
      onAbort();
      return;
    }
    options.signal.addEventListener('abort', onAbort);

    worker.onmessage = (event: MessageEvent<WorkerReply>) => {
      const reply = event.data;
      if (reply.type === 'progress') {
        options.onProgress(reply.stage, reply.fraction);
      } else if (reply.type === 'words') {
        stop();
        resolve(reply.words);
      } else {
        stop();
        reject(new Error(reply.message));
      }
    };
    worker.onerror = (event) => {
      stop();
      reject(new Error(event.message || "Couldn't start listening"));
    };

    const request: WorkerRequest = {
      model: SPEECH_MODELS[options.model],
      // A copy, handed over without copying again.
      samples: samples.slice(),
      pieces,
      ...LANGUAGE[options.language],
    };
    worker.postMessage(request, [request.samples.buffer]);
  });
}
