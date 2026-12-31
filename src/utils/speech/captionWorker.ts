/**
 * Runs Whisper (transformers.js on onnxruntime-web, WebAssembly) in a worker, so the
 * page stays smooth while it listens. Gets the design's sound (mono, 16 kHz) and the
 * pieces to listen to; sends back download and listening progress, then every word with
 * when it's said. See utils/speech/transcribe.ts for the page's side.
 */
import { env, pipeline } from '@huggingface/transformers';
import ortMjsUrl from 'speech-ort/dist/ort-wasm-simd-threaded.asyncify.mjs?url';
import ortWasmUrl from 'speech-ort/dist/ort-wasm-simd-threaded.asyncify.wasm?url';
import { SPEECH_CACHE } from '@/constants/speechModel';
import type { HeardWord, SoundPiece } from '@/utils/captions';
import type { WorkerReply, WorkerRequest } from './transcribe';

env.allowLocalModels = false;
env.useBrowserCache = true;
env.cacheKey = SPEECH_CACHE;
// The runtime's files come from this site (the library would load them from a CDN, and
// run its script from a blob: address; the site's security policy allows neither).
env.useWasmCache = false;
env.backends.onnx.wasm!.wasmPaths = {
  mjs: new URL(ortMjsUrl, self.location.href).href,
  wasm: new URL(ortWasmUrl, self.location.href).href,
};

const RATE = 16000;

const post = (reply: WorkerReply) => self.postMessage(reply);

interface WordChunk {
  text: string;
  timestamp: [number, number | null];
}

self.onmessage = (event: MessageEvent<WorkerRequest>) => {
  void run(event.data).catch((error: unknown) => {
    post({ type: 'error', message: error instanceof Error ? error.message : String(error) });
  });
};

async function run({ model, samples, pieces, language, task }: WorkerRequest) {
  // Download progress: the files' bytes together.
  const files = new Map<string, { loaded: number; total: number }>();
  const listen = await pipeline('automatic-speech-recognition', model.id, {
    revision: model.revision,
    device: 'wasm',
    dtype: { encoder_model: 'q8', decoder_model_merged: 'q8' },
    progress_callback: (info) => {
      if (info.status === 'progress_total') {
        post({ type: 'progress', stage: 'download', fraction: info.progress / 100 });
      } else if (info.status === 'progress') {
        files.set(info.file, { loaded: info.loaded, total: info.total });
        let loaded = 0;
        let total = 0;
        for (const f of files.values()) {
          loaded += f.loaded;
          total += f.total;
        }
        post({
          type: 'progress',
          stage: 'download',
          fraction: Math.min(1, loaded / Math.max(total, model.bytes)),
        });
      }
    },
  });

  const words: HeardWord[] = [];
  const length = pieces.reduce((sum, p) => sum + (p.end - p.start), 0);
  let done = 0;
  post({ type: 'progress', stage: 'listen', fraction: 0 });
  for (const piece of pieces) {
    words.push(...(await hear(listen, samples, piece, language, task)));
    done += piece.end - piece.start;
    post({ type: 'progress', stage: 'listen', fraction: done / Math.max(length, 1e-6) });
  }
  await listen.dispose();
  post({ type: 'words', words });
}

/** The words in one piece of the sound, timed on the timeline. */
async function hear(
  listen: Awaited<ReturnType<typeof pipeline<'automatic-speech-recognition'>>>,
  samples: Float32Array,
  piece: SoundPiece,
  language: string | null,
  task: 'transcribe' | 'translate',
): Promise<HeardWord[]> {
  const audio = samples.subarray(Math.round(piece.start * RATE), Math.round(piece.end * RATE));
  const result = await listen(audio, {
    return_timestamps: 'word',
    task,
    ...(language ? { language } : {}),
  });
  const chunks = ((Array.isArray(result) ? result[0] : result)?.chunks ?? []) as WordChunk[];
  return chunks.map((chunk) => {
    const [start, end] = chunk.timestamp;
    return {
      text: chunk.text,
      start: piece.start + start,
      end: piece.start + (end ?? start + 0.3),
    };
  });
}
