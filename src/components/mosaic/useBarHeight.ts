import { useEffect, useRef } from 'react';
import { useMosaicStore } from '@/store/useMosaicStore';

/**
 * For the bar shown over the mosaic preview while drawing or brushing: reports its
 * height, so the mosaic fits below it (nothing is hidden under the bar).
 */
export function useBarHeight<T extends HTMLElement>(active: boolean) {
  const ref = useRef<T>(null);
  useEffect(() => {
    const el = ref.current;
    if (!active || !el) return;
    const report = () => useMosaicStore.setState({ barHeight: el.offsetHeight });
    report();
    const observer = new ResizeObserver(report);
    observer.observe(el);
    return () => {
      observer.disconnect();
      useMosaicStore.setState({ barHeight: 0 });
    };
  }, [active]);
  return ref;
}
