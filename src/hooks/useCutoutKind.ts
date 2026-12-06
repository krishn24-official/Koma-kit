import { useEffect, useState } from 'react';
import {
  isCutoutModelSaved,
  lastCutoutKind,
  rememberCutoutKind,
  type CutoutKind,
} from '@/constants/cutoutModel';

/** Which cut-out model to use (remembered for next time), and whether it's downloaded. */
export function useCutoutKind() {
  const [kind, setKindState] = useState<CutoutKind>(lastCutoutKind);
  /** null while checking. */
  const [saved, setSaved] = useState<boolean | null>(null);
  useEffect(() => {
    let cancelled = false;
    setSaved(null);
    void isCutoutModelSaved(kind).then((s) => {
      if (!cancelled) setSaved(s);
    });
    return () => {
      cancelled = true;
    };
  }, [kind]);
  const setKind = (next: CutoutKind) => {
    rememberCutoutKind(next);
    setKindState(next);
  };
  const recheck = async () => setSaved(await isCutoutModelSaved(kind));
  return { kind, setKind, saved, setSaved, recheck };
}
