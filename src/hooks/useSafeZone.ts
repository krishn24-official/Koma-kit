import { useEffect, useState } from 'react';

const KEY = 'koma-safe-zone';
const EVENT = 'koma-safe-zone';

/** The Reels / TikTok safe-zone guides, kept on this device. */
export function useSafeZone(): [boolean, (on: boolean) => void] {
  const [on, setOn] = useState(() => {
    try {
      return localStorage.getItem(KEY) === '1';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    const sync = () => {
      try {
        setOn(localStorage.getItem(KEY) === '1');
      } catch {
        setOn(false);
      }
    };
    window.addEventListener(EVENT, sync);
    return () => window.removeEventListener(EVENT, sync);
  }, []);

  const set = (next: boolean) => {
    setOn(next);
    try {
      localStorage.setItem(KEY, next ? '1' : '0');
    } catch {
      // Kept for this visit.
    }
    window.dispatchEvent(new Event(EVENT));
  };

  return [on, set];
}
