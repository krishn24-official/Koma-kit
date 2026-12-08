import { useEffect, useState } from 'react';

export type GifEstimate =
  { state: 'working' } | { state: 'done'; bytes: number } | { state: 'failed' };

/**
 * Estimates the GIF's size whenever `key` changes (after a short pause, so dragging a
 * setting doesn't start an estimate per step). `estimate` returns bytes.
 */
export function useGifEstimate(key: string, estimate: () => Promise<number>): GifEstimate {
  const [result, setResult] = useState<{ key: string; value: GifEstimate } | null>(null);
  useEffect(() => {
    let alive = true;
    const timer = setTimeout(() => {
      estimate()
        .then((bytes) => alive && setResult({ key, value: { state: 'done', bytes } }))
        .catch(() => alive && setResult({ key, value: { state: 'failed' } }));
    }, 400);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
    // Re-estimated only when what it depends on (the key) changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return result && result.key === key ? result.value : { state: 'working' };
}
