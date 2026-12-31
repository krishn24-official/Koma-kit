/**
 * Finds people in pictures (video frames) on the device, with a worker running a small
 * detector (peopleWorker.ts). The model is downloaded once and kept in Cache Storage.
 */

/** A person found: their box, as fractions of the picture, and how sure (0–1). */
export interface PersonBox {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  score: number;
}

export type PeopleRequest =
  | { type: 'load' }
  | { type: 'find'; id: number; width: number; height: number; pixels: ArrayBuffer };

export type PeopleReply =
  | { type: 'download'; fraction: number }
  | { type: 'ready' }
  | { type: 'people'; id: number; people: PersonBox[] }
  | { type: 'error'; message: string };

export interface PeopleFinder {
  /** The people in a frame (its pixels, RGBA). */
  find(frame: ImageData): Promise<PersonBox[]>;
  /** Stops the worker. */
  close(): void;
}

/**
 * Starts the finder (downloading the model the first time; `onDownload` gets the share
 * downloaded). Rejects with an AbortError when `signal` cancels it; canceling later
 * stops it too.
 */
export function startPeopleFinder(
  onDownload: (fraction: number) => void,
  signal: AbortSignal,
): Promise<PeopleFinder> {
  const worker = new Worker(new URL('./peopleWorker.ts', import.meta.url), { type: 'module' });
  const waiting = new Map<number, (people: PersonBox[]) => void>();
  let failed: ((error: Error) => void) | null = null;
  let nextId = 1;

  const close = () => {
    worker.terminate();
    signal.removeEventListener('abort', onAbort);
    const error = new DOMException('Canceled', 'AbortError');
    failed?.(error);
  };
  const onAbort = () => close();
  signal.addEventListener('abort', onAbort);

  return new Promise<PeopleFinder>((resolve, reject) => {
    failed = reject;
    if (signal.aborted) {
      close();
      return;
    }
    worker.onmessage = (event: MessageEvent<PeopleReply>) => {
      const reply = event.data;
      if (reply.type === 'download') onDownload(reply.fraction);
      else if (reply.type === 'error') failed?.(new Error(reply.message));
      else if (reply.type === 'people') {
        waiting.get(reply.id)?.(reply.people);
        waiting.delete(reply.id);
      } else if (reply.type === 'ready') {
        resolve({
          find(frame) {
            return new Promise((done, fail) => {
              failed = fail;
              const id = nextId++;
              waiting.set(id, done);
              const pixels = frame.data.buffer as ArrayBuffer;
              const request: PeopleRequest = {
                type: 'find',
                id,
                width: frame.width,
                height: frame.height,
                pixels,
              };
              worker.postMessage(request, [pixels]);
            });
          },
          close,
        });
      }
    };
    worker.onerror = (event) => failed?.(new Error(event.message || 'The people finder stopped'));
    const request: PeopleRequest = { type: 'load' };
    worker.postMessage(request);
  });
}
