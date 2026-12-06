import { X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Field, TextInput } from '@/components/ui/Field';
import { IconButton } from '@/components/ui/IconButton';
import { useEditorStore } from '@/store/useEditorStore';
import { useUiStore } from '@/store/useUiStore';
import { createEmojiSticker, isEmoji } from '@/utils/emojiSticker';

/** Popular picks for anime and manga posts. Any other emoji can be pasted. */
const GROUPS: ReadonlyArray<{ name: string; emoji: string }> = [
  {
    name: 'Reactions',
    emoji: '😂 🤣 😭 😍 🥺 😳 😱 🤯 😤 😡 🥵 🥶 😎 🤔 🙄 😏 😴 🤩 🥳 😇 💀 👀 🫠 🤡',
  },
  {
    name: 'Manga effects',
    emoji: '💥 ✨ 🔥 💢 💦 💤 💨 💫 ⚡ ❗ ❓ ‼️ ⁉️ 💯 🆕 🔞 ⭐ 🌟 💬 💭 🗯️ 🎯 🚨 ⚠️',
  },
  { name: 'Hearts', emoji: '❤️ 🧡 💛 💚 💙 💜 🖤 🤍 💖 💕 💔 ❤️‍🔥' },
  { name: 'Hands', emoji: '👍 👎 👏 🙏 👉 👈 👆 👇 ✌️ 🤞 🫶 💪' },
  {
    name: 'Things',
    emoji: '🎬 📺 🎮 🎧 📚 🏆 🎉 🎁 🍜 🍙 🍡 🍵 🌸 🌙 ☀️ 🌊 🗡️ ⚔️ 🐉 🦊 🐱 👑 💎 🎌',
  },
];

/** Picks an emoji and adds it to the design as a picture (sticker). */
export function EmojiPicker() {
  const open = useUiStore((s) => s.emojiPicker);
  const close = () => useUiStore.getState().setEmojiPicker(false);
  const [typed, setTyped] = useState('');
  const [adding, setAdding] = useState(false);

  useEffect(() => {
    if (!open) return;
    setTyped('');
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') useUiStore.getState().setEmojiPicker(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  if (!open) return null;

  const add = async (emoji: string) => {
    if (adding) return;
    setAdding(true);
    try {
      const sticker = await createEmojiSticker(emoji);
      if (!sticker) {
        useUiStore.getState().showToast("This device can't draw that emoji", 'error');
        return;
      }
      useEditorStore.getState().addElement(sticker);
      close();
    } finally {
      setAdding(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-end justify-center bg-black/60 sm:items-center sm:p-4"
      onPointerDown={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="emoji-title"
        className="flex max-h-[80dvh] w-full flex-col rounded-t-2xl border border-neutral-800 bg-neutral-900 shadow-2xl sm:max-w-lg sm:rounded-2xl"
      >
        <div className="flex shrink-0 items-center justify-between border-b border-neutral-800 px-4 py-3">
          <h2 id="emoji-title" className="font-semibold">
            Add an emoji
          </h2>
          <IconButton label="Close" icon={<X />} onClick={close} />
        </div>
        <div className="space-y-4 overflow-y-auto overscroll-contain p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
          {GROUPS.map((group) => (
            <section key={group.name}>
              <h3 className="mb-2 text-xs font-semibold tracking-wider text-neutral-400 uppercase">
                {group.name}
              </h3>
              <div className="grid grid-cols-8 gap-1">
                {group.emoji.split(' ').map((emoji) => (
                  <button
                    key={emoji}
                    type="button"
                    aria-label={`Add ${emoji}`}
                    disabled={adding}
                    onClick={() => void add(emoji)}
                    className="flex aspect-square items-center justify-center rounded-lg text-2xl hover:bg-neutral-800 active:bg-neutral-700"
                  >
                    {emoji}
                  </button>
                ))}
              </div>
            </section>
          ))}
          <div className="flex items-end gap-2">
            <div className="flex-1">
              <Field label="Or paste any emoji">
                {(id) => (
                  <TextInput
                    id={id}
                    value={typed}
                    maxLength={16}
                    placeholder="🙂"
                    onChange={(e) => setTyped(e.target.value)}
                  />
                )}
              </Field>
            </div>
            <Button disabled={!isEmoji(typed) || adding} onClick={() => void add(typed.trim())}>
              Add
            </Button>
          </div>
          <p className="text-xs text-neutral-500">
            Emoji look like this phone's own emoji. On the canvas they're pictures: resize them, and
            give them a sticker outline or glow.
          </p>
        </div>
      </div>
    </div>
  );
}
