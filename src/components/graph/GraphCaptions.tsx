import { Field, TextInput } from '@/components/ui/Field';
import { useGraphStore } from '@/store/useGraphStore';
import { categoriesOf, isSingle, isTimeline } from '@/utils/graph';

/** Shown at most: past this, the rest keep no caption (a race can have 60 moments). */
const MAX_CAPTIONS = 30;

/** Video text: a card before the chart, and a line for each item as it grows in. */
export function GraphCaptions() {
  const data = useGraphStore((s) => s.data);
  const look = useGraphStore((s) => s.look);
  const update = useGraphStore((s) => s.updateLook);
  // A rank chart, like a race, moves through its number columns.
  const race = isTimeline(look.type) || look.type === 'rank';
  const counter = isSingle(look.type);
  const names = race
    ? [...new Set(data.series.map((n) => n.trim()).filter(Boolean))]
    : categoriesOf(data, look);
  const setCaption = (name: string, text: string) => {
    const captions = { ...look.captions };
    if (text) captions[name] = text;
    else delete captions[name];
    update({ captions });
  };
  return (
    <div className="space-y-3">
      <Field label="Intro card (before the chart)">
        {(id) => (
          <TextInput
            id={id}
            value={look.intro}
            maxLength={80}
            placeholder="e.g. Pushpa 2: first week"
            onChange={(e) => update({ intro: e.target.value })}
          />
        )}
      </Field>
      {!counter && names.length > 0 && (
        <div>
          <p className="mb-1.5 text-sm text-neutral-300">
            {race ? 'A line for each moment' : 'A line as each one grows'}
          </p>
          <ul className="space-y-1.5">
            {names.slice(0, MAX_CAPTIONS).map((name) => (
              <li key={name} className="flex items-center gap-2">
                <span className="w-20 shrink-0 truncate text-xs text-neutral-400" title={name}>
                  {name}
                </span>
                <div className="min-w-0 flex-1">
                  <TextInput
                    aria-label={`Caption for ${name}`}
                    value={look.captions[name] ?? ''}
                    maxLength={60}
                    placeholder="e.g. Weekend!"
                    onChange={(e) => setCaption(name, e.target.value)}
                    className="h-9"
                  />
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
      <p className="text-xs text-neutral-500">
        Only in the video. Press play under the chart to see them.
        {!race && !counter && look.growStyle !== 'oneByOne' && ' Best with "One by one" growing.'}
      </p>
    </div>
  );
}
