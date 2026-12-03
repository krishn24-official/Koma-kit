import { useCallback } from 'react';
import { toDesignSize } from '@/constants/canvasSizes';
import { useEditorStore } from '@/store/useEditorStore';
import { useUiStore } from '@/store/useUiStore';
import type { CellMedia, LayoutNode } from '@/types';
import { countCells } from '@/utils/layoutTree';
import { boxesBySize, generateMangaCollage, MAX_COLLAGE_PANELS } from '@/utils/mangaCollage';
import { isMediaFile, readMediaFile, revokeMedia } from '@/utils/media';

const isGif = (file: File) => file.type === 'image/gif' || /\.gif$/i.test(file.name);

/** A new random collage for the current canvas shape. */
function newCollage(count: number): LayoutNode {
  const size = toDesignSize(useEditorStore.getState().canvasSize);
  return generateMangaCollage(count, size.width / size.height);
}

/**
 * Puts `pictures` into the boxes of `root`: the first in the biggest (hero) box, the
 * rest in reading order. Returns what goes in each box.
 */
function placeInto(root: LayoutNode, pictures: CellMedia[][]): CellMedia[][] {
  const count = countCells(root);
  const [hero, ...others] = boxesBySize(root);
  const order = [hero!, ...others.sort((a, b) => a - b)];
  const contents: CellMedia[][] = Array.from({ length: count }, () => []);
  pictures.slice(0, count).forEach((items, i) => {
    contents[order[i]!] = items;
  });
  return contents;
}

/**
 * Manga collage generator: random slanted panels with one big hero panel, made from
 * chosen pictures (first picture → hero panel), or re-arranged keeping the pictures.
 */
export function useMangaCollage() {
  const showToast = useUiStore((s) => s.showToast);

  /** A collage with one panel per picture. */
  const fromFiles = useCallback(
    async (files: File[]) => {
      const usable = files.filter(isMediaFile);
      if (usable.length < 2) {
        showToast('Choose at least 2 pictures for a collage', 'info');
        return;
      }
      const chosen = usable.slice(0, MAX_COLLAGE_PANELS);
      if (chosen.some(isGif)) showToast('Preparing GIF…', 'info');
      const results = await Promise.allSettled(chosen.map(readMediaFile));
      const loaded = results.flatMap((r) => (r.status === 'fulfilled' ? [r.value] : []));
      if (loaded.length < 2) {
        loaded.forEach(revokeMedia);
        showToast("Couldn't open enough of those files", 'error');
        return;
      }
      const root = newCollage(loaded.length);
      useEditorStore.getState().applyCollage(
        root,
        placeInto(
          root,
          loaded.map((media) => [{ ...media, start: 0 }]),
        ),
      );
      const skipped = usable.length - chosen.length;
      const failed = chosen.length - loaded.length;
      if (skipped > 0) showToast(`Up to ${MAX_COLLAGE_PANELS} panels. ${skipped} left out`, 'info');
      else if (failed > 0) showToast(`${failed} could not be opened`, 'error');
    },
    [showToast],
  );

  /**
   * A new arrangement with `count` panels (default: as many as now). The pictures stay:
   * the one in the biggest panel stays the hero, the others keep their order.
   */
  const rearrange = useCallback(
    (count?: number) => {
      const { layoutRoot, cells, applyCollage } = useEditorStore.getState();
      const [hero, ...others] = boxesBySize(layoutRoot);
      const pictures = [hero!, ...others.sort((a, b) => a - b)]
        .map((i) => cells[i] ?? [])
        .filter((items) => items.length > 0);
      const panels = Math.max(2, Math.min(MAX_COLLAGE_PANELS, count ?? countCells(layoutRoot)));
      const root = newCollage(panels);
      applyCollage(root, placeInto(root, pictures));
      const dropped = pictures.length - panels;
      if (dropped > 0) {
        showToast(`${dropped} ${dropped === 1 ? 'picture' : 'pictures'} didn't fit`, 'info');
      }
    },
    [showToast],
  );

  return { fromFiles, rearrange };
}
