import { TextInput } from '@/components/ui/Field';
import { useGraphStore } from '@/store/useGraphStore';
import { categoriesOf } from '@/utils/graph';

/** Shown at most (a chart can have 60 days). */
const MAX_PINS = 30;

/** Short notes pinned above columns or points ("Holiday", "Release in the US"). */
export function GraphPins() {
  const data = useGraphStore((s) => s.data);
  const look = useGraphStore((s) => s.look);
  const update = useGraphStore((s) => s.updateLook);
  const names = categoriesOf(data, look);
  const setPin = (name: string, text: string) => {
    const pins = { ...look.pins };
    if (text) pins[name] = text;
    else delete pins[name];
    update({ pins });
  };
  if (names.length === 0) {
    return <p className="text-xs text-neutral-500">Add rows in the Data tab first.</p>;
  }
  return (
    <div className="space-y-2">
      <ul className="space-y-1.5">
        {names.slice(0, MAX_PINS).map((name) => (
          <li key={name} className="flex items-center gap-2">
            <span className="w-20 shrink-0 truncate text-xs text-neutral-400" title={name}>
              {name}
            </span>
            <div className="min-w-0 flex-1">
              <TextInput
                aria-label={`Note on ${name}`}
                value={look.pins[name] ?? ''}
                maxLength={30}
                placeholder="e.g. Holiday"
                onChange={(e) => setPin(name, e.target.value)}
                className="h-9"
              />
            </div>
          </li>
        ))}
      </ul>
      <p className="text-xs text-neutral-500">
        Each note sits above its {look.type === 'line' ? 'point' : 'column'}, in the picture and the
        video. Keep them short: notes that don&apos;t fit are left out.
      </p>
    </div>
  );
}
