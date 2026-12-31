/**
 * Finds people in video frames (YOLOS-tiny, transformers.js on onnxruntime-web,
 * WebAssembly) in a worker, so the page stays smooth. The page sends frames one by one
 * (see findPeople.ts) and gets back a box around each person.
 */
import { env, pipeline, RawImage } from '@huggingface/transformers';
import ortMjsUrl from 'speech-ort/dist/ort-wasm-simd-threaded.asyncify.mjs?url';
import ortWasmUrl from 'speech-ort/dist/ort-wasm-simd-threaded.asyncify.wasm?url';
import { PERSON_CACHE, PERSON_MODEL } from '@/constants/personModel';
import type { PeopleReply, PeopleRequest, PersonBox } from './findPeople';

env.allowLocalModels = false;
env.useBrowserCache = true;
env.cacheKey = PERSON_CACHE;
// The runtime's files come from this site (the site's security policy blocks the CDN
// and blob: scripts the library would use otherwise).
env.useWasmCache = false;
env.backends.onnx.wasm!.wasmPaths = {
  mjs: new URL(ortMjsUrl, self.location.href).href,
  wasm: new URL(ortWasmUrl, self.location.href).href,
};

/**
 * Frames are looked at this big (shortest side). The model's own 512 is many times
 * slower on phones; at 320 a person filling much of the frame is still found surely.
 */
const FIND_SIDE = 320;

/** People found less surely than this are left out. */
const MIN_SCORE = 0.5;

const post = (reply: PeopleReply) => self.postMessage(reply);

type Detector = Awaited<ReturnType<typeof pipeline<'object-detection'>>>;
let detector: Promise<Detector> | null = null;

function load(): Promise<Detector> {
  const files = new Map<string, { loaded: number; total: number }>();
  detector ??= pipeline('object-detection', PERSON_MODEL.id, {
    revision: PERSON_MODEL.revision,
    device: 'wasm',
    dtype: 'q8',
    progress_callback: (info) => {
      if (info.status !== 'progress') return;
      files.set(info.file, { loaded: info.loaded, total: info.total });
      let loaded = 0;
      for (const f of files.values()) loaded += f.loaded;
      post({ type: 'download', fraction: Math.min(1, loaded / PERSON_MODEL.bytes) });
    },
  }).then((detect) => {
    const processor = (detect as unknown as { processor: { image_processor: { size: unknown } } })
      .processor.image_processor;
    processor.size = { shortest_edge: FIND_SIDE, longest_edge: Math.round(FIND_SIDE * 1.8) };
    return detect;
  });
  return detector;
}

self.onmessage = (event: MessageEvent<PeopleRequest>) => {
  void handle(event.data).catch((error: unknown) => {
    post({ type: 'error', message: error instanceof Error ? error.message : String(error) });
  });
};

async function handle(request: PeopleRequest) {
  const detect = await load();
  if (request.type === 'load') {
    post({ type: 'ready' });
    return;
  }
  const { width, height, pixels } = request;
  const image = new RawImage(new Uint8ClampedArray(pixels), width, height, 4);
  const found = (await detect(image, { threshold: MIN_SCORE, percentage: true })) as Array<{
    label: string;
    score: number;
    box: { xmin: number; ymin: number; xmax: number; ymax: number };
  }>;
  const people: PersonBox[] = found
    .filter((f) => f.label === 'person')
    .map((f) => ({
      x0: f.box.xmin,
      y0: f.box.ymin,
      x1: f.box.xmax,
      y1: f.box.ymax,
      score: f.score,
    }));
  post({ type: 'people', id: request.id, people });
}
