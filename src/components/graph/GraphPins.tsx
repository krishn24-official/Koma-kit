import { Sparkles, X } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { TextInput } from '@/components/ui/Field';
import { useUiStore } from '@/store/useUiStore';
import { useGraphStore } from '@/store/useGraphStore';
import { autoNotes, categoriesOf } from '@/utils/graph';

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
  const hasPins = Object.keys(look.pins).length > 0;
  const addNotes = () => {
    const found = autoNotes(data, look);
    // Notes typed by hand stay.
    const added = Object.entries(found).filter(([name]) => !look.pins[name]);
    if (added.length === 0) {
      useUiStore.getState().showToast('No new notes to add', 'info');
      return;
    }
    update({ pins: { ...look.pins, ...Object.fromEntries(added) } });
  };
  return (
    <div className="space-y-2">
      <div className={hasPins ? 'grid grid-cols-2 gap-2' : undefined}>
        <Button size="sm" fullWidth icon={<Sparkles />} onClick={addNotes}>
          Add notes for me
        </Button>
        {hasPins && (
          <Button size="sm" fullWidth icon={<X />} onClick={() => update({ pins: {} })}>
            Clear notes
          </Button>
        )}
      </div>
      <p className="text-xs text-neutral-500">
        Finds the best one, the lowest, and where the total crossed a round number (from the first
        color). Edit or clear any of them below.
      </p>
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
