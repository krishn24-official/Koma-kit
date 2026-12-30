import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Field, TextArea, TextInput } from '@/components/ui/Field';
import { PanelSection } from '@/components/ui/PanelSection';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { Slider } from '@/components/ui/Slider';
import { Toggle } from '@/components/ui/Toggle';
import type { ChatApp, ChatMessage, PostChat, PostElement } from '@/types';
import { CHAT_GAP, chatLength } from '@/utils/chatTiming';
import { createId } from '@/utils/id';
import { BADGES, LIGHT_DARK, LookSection, PictureField } from './PostSection';

const APPS = [
  { value: 'whatsapp', label: 'WhatsApp' },
  { value: 'instagram', label: 'Instagram' },
  { value: 'x', label: 'X' },
  { value: 'messages', label: 'Messages' },
] as const satisfies ReadonlyArray<{ value: ChatApp; label: string }>;

const SIDES = [
  { value: 'them', label: 'Them' },
  { value: 'me', label: 'Me' },
] as const;

const iconButton =
  'flex size-9 items-center justify-center rounded-lg text-neutral-400 hover:bg-neutral-800 hover:text-neutral-100 disabled:opacity-30';

/** Settings of a selected chat: the app, who it's with, and the messages. */
export function ChatFields({
  post,
  chat,
  update,
}: {
  post: PostElement;
  chat: PostChat;
  update: (patch: Partial<PostElement>) => void;
}) {
  const set = (patch: Partial<PostChat>) => update({ chat: { ...chat, ...patch } });
  const { messages } = chat;
  const setMessage = (id: string, patch: Partial<ChatMessage>) =>
    set({ messages: messages.map((m) => (m.id === id ? { ...m, ...patch } : m)) });
  const move = (from: number, to: number) => {
    const next = [...messages];
    next.splice(to, 0, ...next.splice(from, 1));
    set({ messages: next });
  };
  const add = (mine: boolean) =>
    set({
      messages: [
        ...messages,
        {
          id: createId(),
          text: 'New message',
          mine,
          time: messages[messages.length - 1]?.time ?? '',
        },
      ],
    });

  return (
    <>
      <PanelSection title="Chat">
        <div className="space-y-4">
          <SegmentedControl
            ariaLabel="Chat app"
            options={APPS}
            value={chat.app}
            onChange={(app) => set({ app })}
            columns={2}
          />
          <Field label="Name">
            {(id) => (
              <TextInput
                id={id}
                value={post.name}
                onChange={(e) => update({ name: e.target.value })}
              />
            )}
          </Field>
          <PictureField
            label="Profile picture"
            picture={post.avatar}
            onChange={(avatar) => update({ avatar })}
          />
          <div className="grid grid-cols-2 gap-2">
            <Field label="Under the name">
              {(id) => (
                <TextInput
                  id={id}
                  value={chat.status}
                  placeholder="online"
                  onChange={(e) => set({ status: e.target.value })}
                />
              )}
            </Field>
            <Field label="Day">
              {(id) => (
                <TextInput
                  id={id}
                  value={chat.day}
                  placeholder="Today"
                  onChange={(e) => set({ day: e.target.value })}
                />
              )}
            </Field>
          </div>
          <div>
            <p className="mb-1.5 text-sm text-neutral-300">Check mark</p>
            <SegmentedControl
              ariaLabel="Check mark"
              options={BADGES}
              value={post.verified}
              onChange={(verified) => update({ verified })}
            />
          </div>
          <Toggle
            label={chat.app === 'whatsapp' ? 'Blue ticks' : 'Seen'}
            checked={chat.seen}
            onChange={(seen) => set({ seen })}
          />
        </div>
      </PanelSection>

      <PanelSection title="Messages">
        <ol className="space-y-3">
          {messages.map((m, i) => (
            <li key={m.id} className="space-y-2 rounded-xl border border-neutral-800 p-2">
              <div className="flex items-center gap-1">
                <div className="min-w-0 flex-1">
                  <SegmentedControl
                    ariaLabel={`Who sends message ${i + 1}`}
                    options={SIDES}
                    value={m.mine ? 'me' : 'them'}
                    onChange={(side) => setMessage(m.id, { mine: side === 'me' })}
                  />
                </div>
                <button
                  type="button"
                  className={iconButton}
                  aria-label={`Move message ${i + 1} up`}
                  disabled={i === 0}
                  onClick={() => move(i, i - 1)}
                >
                  <ArrowUp className="size-4" aria-hidden />
                </button>
                <button
                  type="button"
                  className={iconButton}
                  aria-label={`Move message ${i + 1} down`}
                  disabled={i === messages.length - 1}
                  onClick={() => move(i, i + 1)}
                >
                  <ArrowDown className="size-4" aria-hidden />
                </button>
                <button
                  type="button"
                  className={iconButton}
                  aria-label={`Delete message ${i + 1}`}
                  onClick={() => set({ messages: messages.filter((x) => x.id !== m.id) })}
                >
                  <Trash2 className="size-4" aria-hidden />
                </button>
              </div>
              <TextArea
                aria-label={`Message ${i + 1}`}
                rows={2}
                value={m.text}
                onChange={(e) => setMessage(m.id, { text: e.target.value })}
              />
              <TextInput
                aria-label={`Time of message ${i + 1}`}
                value={m.time}
                placeholder="Time, e.g. 9:41 PM (empty = hidden)"
                onChange={(e) => setMessage(m.id, { time: e.target.value })}
              />
            </li>
          ))}
        </ol>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <Button size="sm" fullWidth icon={<Plus />} onClick={() => add(false)}>
            From them
          </Button>
          <Button size="sm" fullWidth icon={<Plus />} onClick={() => add(true)}>
            From me
          </Button>
        </div>
      </PanelSection>

      <PanelSection title="In videos">
        <div className="space-y-3">
          <Toggle
            label="Messages pop up one by one"
            checked={!!chat.popUp}
            onChange={(on) => set({ popUp: on ? CHAT_GAP.start : null })}
          />
          {!!chat.popUp && (
            <>
              <Slider
                label="Time between messages"
                min={CHAT_GAP.min}
                max={CHAT_GAP.max}
                step={0.1}
                value={chat.popUp}
                onChange={(popUp) => set({ popUp })}
                formatValue={(v) => `${v.toFixed(1)} s`}
              />
              <p className="text-xs text-neutral-400">
                Press play to watch it ({chatLength(chat).toFixed(1)} s), then download it as an
                MP4. At the start, while you edit, all messages show.
              </p>
            </>
          )}
        </div>
      </PanelSection>

      <LookSection post={post} update={update} themes={LIGHT_DARK} />
    </>
  );
}
