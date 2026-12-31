// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { makeSheet, type SheetFrame } from '@/utils/frameSheet';

/** A 2-second clip at 5 frames a second, in a browser with no decoder for it. */
const STARTS = Array.from({ length: 10 }, (_, i) => i / 5);
let known = true;

vi.mock('mediabunny', () => ({
  ALL_FORMATS: [],
  BlobSource: class {},
  CanvasSink: class {},
  Input: class {
    getPrimaryVideoTrack() {
      return Promise.resolve({ canDecode: () => Promise.resolve(false) });
    }
    dispose() {}
  },
  EncodedPacketSink: class {
    getKeyPacket() {
      return Promise.resolve(known ? { timestamp: 0 } : null);
    }
    getFirstPacket() {
      return Promise.resolve(known ? { timestamp: 0 } : null);
    }
    async *packets() {
      for (const timestamp of STARTS) yield await Promise.resolve({ timestamp });
    }
  },
}));

vi.mock('@/utils/media', () => ({
  loadVideoFrame: () =>
    Promise.resolve({ videoWidth: 64, videoHeight: 36, duration: 2, currentTime: 0 }),
  seekVideo: (video: { currentTime: number }, time: number) => {
    video.currentTime = time;
    return Promise.resolve();
  },
  releaseVideo: () => undefined,
}));

async function sheet(perSecond: number | null): Promise<number[]> {
  const times: number[] = [];
  const add = (frames: SheetFrame[]) => times.push(...frames.map((f) => f.time));
  const file = new File(['x'], 'clip.mp4');
  await makeSheet(file, 0, 1, perSecond, add, new AbortController().signal);
  return times;
}

describe('makeSheet without a video decoder', () => {
  beforeEach(() => {
    known = true;
    URL.createObjectURL = () => 'blob:clip';
    URL.revokeObjectURL = () => undefined;
    HTMLCanvasElement.prototype.getContext = (() => ({
      drawImage: () => undefined,
    })) as unknown as typeof HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.toBlob = (done) => done(new Blob(['x']));
  });

  it('shows each frame once when asked for more a second than the clip has', async () => {
    expect(await sheet(10)).toEqual([0, 0.2, 0.4, 0.6, 0.8]);
  });

  it('keeps every time asked for when the file does not say when its frames are', async () => {
    known = false;
    expect(await sheet(10)).toHaveLength(10);
  });

  it('still lists every frame', async () => {
    expect(await sheet(null)).toEqual([0, 0.2, 0.4, 0.6, 0.8]);
  });
});
