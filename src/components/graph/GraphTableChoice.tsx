import { X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { IconButton } from '@/components/ui/IconButton';
import { Toggle } from '@/components/ui/Toggle';
import { MAX_ROWS, parsePasted } from '@/utils/graph';
import {
  applyChoice,
  guessChoice,
  shortName,
  widthOf,
  type TableChoice,
} from '@/utils/tableChoice';

interface GraphTableChoiceProps {
  grid: string[][];
  /** Where the table came from ("the pasted text", "Wikipedia"). */
  from: string;
  onApply: (text: string, choice: TableChoice) => void;
  onClose: () => void;
}

const SELECT =
  'h-10 w-full rounded-lg border border-neutral-700 bg-neutral-800/60 px-2 text-sm text-neutral-100 focus:border-brand-500 focus:outline-none';

/** Which column has the names and which the numbers, for a table with more in it. */
export function GraphTableChoice({ grid, from, onApply, onClose }: GraphTableChoiceProps) {
  const [choice, setChoice] = useState<TableChoice>(() => guessChoice(grid));
  const width = widthOf(grid);
  const head = choice.header ? (grid[0] ?? []) : [];
  const body = choice.header ? grid.slice(1) : grid;
  const columnName = (c: number) => head[c]?.trim() || `Column ${c + 1}`;
  const sample = (c: number) => body.find((r) => r[c]?.trim())?.[c] ?? '';
  const canShorten = body.some(
    (r) => (r[choice.name] ?? '').trim() !== shortName(r[choice.name] ?? ''),
  );
  const result = parsePasted(applyChoice(grid, choice));

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const toggleNumber = (c: number, on: boolean) =>
    setChoice((ch) => ({
      ...ch,
      numbers: on ? [...ch.numbers, c].sort((a, b) => a - b) : ch.numbers.filter((n) => n !== c),
    }));

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 backdrop-blur-sm sm:items-center sm:p-4"
      onPointerDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="graph-columns-title"
        className="flex max-h-[88dvh] w-full flex-col rounded-t-2xl border border-neutral-800 bg-neutral-900 p-4 pb-[max(1rem,env(safe-area-inset-bottom))] shadow-2xl sm:max-w-md sm:rounded-2xl"
      >
        <div className="mb-3 flex items-center justify-between">
          <h2 id="graph-columns-title" className="truncate font-semibold">
            Choose the columns
          </h2>
          <IconButton label="Close" icon={<X />} onClick={onClose} />
        </div>
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto">
          <p className="text-xs text-neutral-500">
            The table from {from} has {width} columns. Pick the names and the numbers to chart.
          </p>
          <div>
            <p className="mb-1.5 text-sm text-neutral-300">Names from</p>
            <select
              aria-label="Names from"
              value={choice.name}
              onChange={(e) => {
                const name = Number(e.target.value);
                setChoice((ch) => ({
                  ...ch,
                  name,
                  numbers: ch.numbers.filter((n) => n !== name),
                }));
              }}
              className={SELECT}
            >
              {Array.from({ length: width }, (_, c) => (
                <option key={c} value={c}>
                  {columnName(c)}
                  {sample(c) ? ` (e.g. ${sample(c).slice(0, 30)})` : ''}
                </option>
              ))}
            </select>
          </div>
          <div>
            <p className="mb-1.5 text-sm text-neutral-300">Numbers from</p>
            <ul className="space-y-1">
              {Array.from({ length: width }, (_, c) => c)
                .filter((c) => c !== choice.name)
                .map((c) => (
                  <li key={c}>
                    <label className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 hover:bg-neutral-800">
                      <input
                        type="checkbox"
                        checked={choice.numbers.includes(c)}
                        onChange={(e) => toggleNumber(c, e.target.checked)}
                        className="size-4 accent-brand-500"
                      />
                      <span className="min-w-0 flex-1 truncate text-sm">{columnName(c)}</span>
                      <span className="max-w-[45%] truncate text-xs text-neutral-500">
                        {sample(c)}
                      </span>
                    </label>
                  </li>
                ))}
            </ul>
          </div>
          <Toggle
            label="The first row names the columns"
            checked={choice.header}
            onChange={(header) => setChoice((ch) => ({ ...ch, header }))}
          />
          {canShorten && (
            <Toggle
              label={`Short names (“${shortName(body.find((r) => r[choice.name]?.trim())?.[choice.name] ?? '')}”)`}
              checked={choice.shorten}
              onChange={(shorten) => setChoice((ch) => ({ ...ch, shorten }))}
            />
          )}
          {result.rows.length > 0 && choice.numbers.length > 0 && (
            <div className="overflow-x-auto rounded-lg border border-neutral-800">
              <table className="w-full text-xs">
                {result.series && (
                  <thead className="text-neutral-400">
                    <tr>
                      <th className="px-2 py-1 text-left font-medium" />
                      {result.series.map((s, i) => (
                        <th key={i} className="px-2 py-1 text-right font-medium">
                          {s}
                        </th>
                      ))}
                    </tr>
                  </thead>
                )}
                <tbody>
                  {result.rows.slice(0, 4).map((r, i) => (
                    <tr key={i} className="border-t border-neutral-800">
                      <td className="max-w-32 truncate px-2 py-1">{r.label}</td>
                      {r.values.map((v, j) => (
                        <td key={j} className="px-2 py-1 text-right tabular-nums">
                          {v}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {body.length > MAX_ROWS && (
            <p className="text-xs text-amber-400">
              The table has {body.length} rows: the first {MAX_ROWS} are used.
            </p>
          )}
        </div>
        <div className="mt-4 grid grid-cols-2 gap-2">
          <Button onClick={onClose}>Cancel</Button>
          <Button
            variant="primary"
            disabled={choice.numbers.length === 0}
            onClick={() => onApply(applyChoice(grid, choice), choice)}
          >
            Use {result.rows.length} rows
          </Button>
        </div>
      </div>
    </div>
  );
}
