import { Inbox, Trash2, Undo2, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { getFont } from '@/constants/fonts';
import { useContainerSize } from '@/hooks/useContainerSize';
import { POOL, useTierStore, type TierItem } from '@/store/useTierStore';
import { cn } from '@/utils/cn';
import { labelFontSize, readableOn, rowHeight, TIER_WIDTH, tierMetrics } from '@/utils/tierList';

/** Widest the board gets on screen. */
const MAX_BOARD = 900;
/** A finger held this long on a picture picks it up (shorter moves scroll the page). */
const HOLD_MS = 250;

interface DropTarget {
  row: string;
  index: number;
  /** Where to show the insertion line (screen pixels). */
  line: { left: number; top: number; height: number } | null;
}

/** Where a picture dropped at (x, y) would go. */
function dropTargetAt(x: number, y: number, draggedId: string): DropTarget | null {
  const rowEl = document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-tier-row]');
  if (!rowEl) return null;
  const row = rowEl.dataset.tierRow!;
  const itemEls = [...rowEl.querySelectorAll<HTMLElement>('[data-item-id]')];
  let index = itemEls.length;
  for (let i = 0; i < itemEls.length; i++) {
    const r = itemEls[i]!.getBoundingClientRect();
    if (y < r.top || (y <= r.bottom && x < r.left + r.width / 2)) {
      index = i;
      break;
    }
  }
  const ref = itemEls[index] ?? itemEls[itemEls.length - 1];
  let line: DropTarget['line'] = null;
  if (ref && ref.dataset.itemId !== draggedId) {
    const r = ref.getBoundingClientRect();
    line =
      index < itemEls.length
        ? { left: r.left - 3, top: r.top, height: r.height }
        : { left: r.right + 1, top: r.top, height: r.height };
  }
  return { row, index, line };
}

function ItemTile({
  item,
  width,
  height,
  showName,
  selected,
  dimmed,
  onPointerDown,
}: {
  item: TierItem;
  width: number;
  height: number;
  showName: boolean;
  selected: boolean;
  dimmed: boolean;
  onPointerDown: (e: React.PointerEvent, id: string) => void;
}) {
  return (
    <button
      type="button"
      data-item-id={item.id}
      aria-label={item.name || 'Picture'}
      aria-pressed={selected}
      onPointerDown={(e) => onPointerDown(e, item.id)}
      onContextMenu={(e) => e.preventDefault()}
      className={cn(
        'relative shrink-0 overflow-hidden bg-neutral-800 outline-none select-none',
        selected && 'z-10 ring-3 ring-brand-400',
        dimmed && 'opacity-30',
      )}
      style={{ width, height, WebkitTouchCallout: 'none' }}
    >
      <img
        src={item.image}
        alt=""
        draggable={false}
        crossOrigin={item.blob ? undefined : 'anonymous'}
        className="pointer-events-none size-full object-cover"
      />
      {showName && item.name && (
        <span
          className="pointer-events-none absolute inset-x-0 bottom-0 truncate bg-gradient-to-t from-black/85 to-transparent px-1 pt-3 pb-0.5 text-center font-bold text-white"
          style={{ fontSize: Math.max(9, width * 0.12) }}
        >
          {item.name}
        </span>
      )}
    </button>
  );
}

/** The tier list's main area: the board, the tray of unranked pictures, and dragging. */
export function TierWorkspace() {
  const loaded = useTierStore((s) => s.loaded);
  const rows = useTierStore((s) => s.rows);
  const pool = useTierStore((s) => s.pool);
  const items = useTierStore((s) => s.items);
  const look = useTierStore((s) => s.look);
  const selected = useTierStore((s) => s.selected);
  const boxRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const box = useContainerSize(boxRef);
  const k = Math.min(MAX_BOARD, box.width) / TIER_WIDTH;
  const m = tierMetrics(look);

  const [drag, setDrag] = useState<{
    id: string;
    x: number;
    y: number;
    target: DropTarget | null;
  } | null>(null);
  const dragRef = useRef(drag);
  dragRef.current = drag;
  const pending = useRef<{
    id: string;
    x: number;
    y: number;
    touch: boolean;
    timer?: number;
  } | null>(null);

  // While a picture is being dragged with a finger, the page mustn't scroll.
  useEffect(() => {
    const block = (e: TouchEvent) => {
      if (dragRef.current) e.preventDefault();
    };
    document.addEventListener('touchmove', block, { passive: false });
    return () => document.removeEventListener('touchmove', block);
  }, []);

  const tap = (id: string) => {
    const {
      selected: current,
      select,
      moveItem,
      rows: allRows,
      pool: tray,
    } = useTierStore.getState();
    if (current === id) return select(null);
    if (!current) return select(id);
    // Something is picked: tapping another picture puts it there.
    const row = allRows.find((r) => r.items.includes(id));
    const list = row ? row.items : tray;
    moveItem(current, row ? row.id : POOL, list.indexOf(id));
  };

  const onPointerDown = (e: React.PointerEvent, id: string) => {
    if (e.button !== 0) return;
    const start = { id, x: e.clientX, y: e.clientY, touch: e.pointerType === 'touch' };
    pending.current = start;
    const begin = (x: number, y: number) => {
      pending.current = null;
      navigator.vibrate?.(10);
      setDrag({ id, x, y, target: dropTargetAt(x, y, id) });
    };
    if (start.touch) {
      pending.current = {
        ...start,
        timer: window.setTimeout(() => begin(start.x, start.y), HOLD_MS),
      };
    }

    const onMove = (ev: PointerEvent) => {
      if (dragRef.current) {
        // Scroll the page when dragging near its top or bottom edge.
        const area = scrollRef.current?.getBoundingClientRect();
        if (area) {
          if (ev.clientY < area.top + 50) scrollRef.current!.scrollTop -= 14;
          else if (ev.clientY > area.bottom - 50) scrollRef.current!.scrollTop += 14;
        }
        setDrag({
          id,
          x: ev.clientX,
          y: ev.clientY,
          target: dropTargetAt(ev.clientX, ev.clientY, id),
        });
        return;
      }
      const p = pending.current;
      if (!p) return;
      if (Math.hypot(ev.clientX - p.x, ev.clientY - p.y) > 8) {
        clearTimeout(p.timer);
        if (p.touch)
          pending.current = null; // a scroll, not a drag
        else begin(ev.clientX, ev.clientY);
      }
    };
    const onUp = (ev: PointerEvent) => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      const current = dragRef.current;
      if (current) {
        if (current.target && ev.type === 'pointerup') {
          useTierStore.getState().moveItem(id, current.target.row, current.target.index);
        }
        setDrag(null);
        return;
      }
      if (pending.current && ev.type === 'pointerup') {
        clearTimeout(pending.current.timer);
        pending.current = null;
        tap(id);
      }
      pending.current = null;
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };

  /** Tapping a row's empty space (or its label) puts the picked picture at its end. */
  const onRowTap = (e: React.MouseEvent, rowId: string) => {
    if ((e.target as HTMLElement).closest('[data-item-id]')) return;
    const { selected: current, moveItem } = useTierStore.getState();
    if (current) moveItem(current, rowId);
  };

  const tile = (id: string) => {
    const item = items[id];
    if (!item) return null;
    return (
      <ItemTile
        key={id}
        item={item}
        width={m.itemWidth * k}
        height={m.itemHeight * k}
        showName={look.showNames}
        selected={selected === id}
        dimmed={drag?.id === id}
        onPointerDown={onPointerDown}
      />
    );
  };

  const dragged = drag ? items[drag.id] : null;
  const font = getFont(look.fontId);
  const fontAt = (size: number) => `${font.weight} ${size}px "${font.family}"`;

  return (
    <div
      ref={scrollRef}
      className="relative min-h-0 flex-1 overflow-y-auto overscroll-contain p-3 sm:p-6"
    >
      <div ref={boxRef} className="mx-auto w-full" style={{ maxWidth: MAX_BOARD }}>
        {!loaded ? (
          <p className="py-10 text-center text-sm text-neutral-500">Loading your tier list…</p>
        ) : (
          <>
            <div
              className="mx-auto shadow-2xl"
              style={{ width: TIER_WIDTH * k, background: look.background, padding: m.pad * k }}
            >
              {look.title.trim() && (
                <p
                  className="truncate text-center"
                  style={{
                    font: fontAt(64 * k),
                    color: look.text,
                    lineHeight: 1.25,
                    marginBottom: 0,
                  }}
                >
                  {look.title}
                </p>
              )}
              {rows.map((row) => {
                const h = rowHeight(look, row.items.length) * k;
                const isTarget = drag?.target?.row === row.id;
                return (
                  <div
                    key={row.id}
                    data-tier-row={row.id}
                    onClick={(e) => onRowTap(e, row.id)}
                    className={cn('flex', isTarget && 'outline-2 outline-brand-400')}
                    style={{
                      minHeight: h,
                      marginBottom: 2 * k,
                      background: 'rgba(255,255,255,0.06)',
                    }}
                  >
                    <div
                      className="flex shrink-0 items-center justify-center text-center break-words"
                      style={{
                        width: m.labelWidth * k,
                        background: row.color,
                        color: readableOn(row.color),
                        font: fontAt(labelFontSize(row.label, h / k) * k),
                        padding: 4 * k,
                      }}
                    >
                      {row.label}
                    </div>
                    <div
                      className="flex flex-1 flex-wrap content-start"
                      style={{ gap: m.gap * k, padding: m.gap * k }}
                    >
                      {row.items.map(tile)}
                    </div>
                  </div>
                );
              })}
            </div>

            <section className="mt-5">
              <h2 className="mb-2 flex items-center gap-2 text-xs font-semibold tracking-wide text-neutral-400 uppercase">
                <Inbox className="size-4" aria-hidden /> Unranked ({pool.length})
              </h2>
              <div
                data-tier-row={POOL}
                onClick={(e) => onRowTap(e, POOL)}
                className={cn(
                  'flex min-h-24 flex-wrap content-start rounded-lg border border-dashed border-neutral-700 bg-neutral-900/60',
                  drag?.target?.row === POOL && 'border-brand-400',
                )}
                style={{ gap: m.gap * k, padding: m.gap * k * 2 }}
              >
                {pool.map(tile)}
                {pool.length === 0 && (
                  <p className="m-auto p-4 text-center text-sm text-neutral-500">
                    {Object.keys(items).length === 0
                      ? 'Add pictures from the Add tab: search AniList, or upload your own.'
                      : 'Everything is ranked. Drag a picture here to take it off.'}
                  </p>
                )}
              </div>
              <p className="mt-2 text-center text-xs text-neutral-500">
                Drag pictures into rows. On a phone, hold one and drag, or tap it and then tap where
                it goes.
              </p>
            </section>
          </>
        )}
      </div>

      {/* What to do with the picked picture. */}
      {selected && items[selected] && !drag && (
        <div className="sticky bottom-0 z-20 mx-auto mt-3 flex max-w-md items-center gap-2 rounded-xl border border-neutral-700 bg-neutral-900/95 p-2 shadow-2xl backdrop-blur">
          <span className="min-w-0 flex-1 truncate px-1 text-sm">
            Tap a row for <b>{items[selected]!.name || 'this picture'}</b>
          </span>
          <Button
            size="sm"
            icon={<Undo2 />}
            onClick={() => useTierStore.getState().moveItem(selected, POOL)}
          >
            Unrank
          </Button>
          <Button
            size="sm"
            variant="danger"
            icon={<Trash2 />}
            onClick={() => useTierStore.getState().removeItem(selected)}
          >
            Remove
          </Button>
          <Button
            size="sm"
            variant="ghost"
            icon={<X />}
            aria-label="Cancel"
            onClick={() => useTierStore.getState().select(null)}
          />
        </div>
      )}

      {drag && dragged && (
        <>
          <img
            src={dragged.image}
            alt=""
            crossOrigin={dragged.blob ? undefined : 'anonymous'}
            className="pointer-events-none fixed z-50 rounded shadow-2xl ring-2 ring-brand-400"
            style={{
              width: m.itemWidth * k,
              height: m.itemHeight * k,
              left: drag.x - (m.itemWidth * k) / 2,
              top: drag.y - (m.itemHeight * k) / 2,
              objectFit: 'cover',
              transform: 'scale(1.08)',
            }}
          />
          {drag.target?.line && (
            <span
              className="pointer-events-none fixed z-40 w-1 rounded bg-brand-400"
              style={drag.target.line}
            />
          )}
        </>
      )}
    </div>
  );
}
