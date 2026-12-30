/** When each message of a chat pops up, in seconds from when the chat appears. */
import type { ChatMessage, PostChat } from '@/types';

/** Seconds the whole chat stays after its last message. */
const HOLD = 2;
/** The owner's first message doesn't wait: nobody is seen typing before it. */
const FIRST_MINE = 0.3;
/** How long a message takes to pop up. */
export const POP_SECONDS = 0.22;

export const CHAT_GAP = { min: 0.5, max: 5, start: 1.5 };

/** The messages a chat shows (empty ones are left out). */
export const shownMessages = (chat: PostChat): ChatMessage[] =>
  chat.messages.filter((m) => m.text.trim());

/** Each shown message's moment, or null when they don't pop up. */
export function messageTimes(chat: PostChat): number[] | null {
  const gap = chat.popUp;
  if (!gap || gap <= 0) return null;
  const messages = shownMessages(chat);
  const first = messages[0]?.mine ? Math.min(FIRST_MINE, gap) : gap;
  return messages.map((_, i) => first + i * gap);
}

/** From when the other person is seen typing the message that pops up at `at`. */
export const typingFrom = (at: number, gap: number): number => at - gap * 0.7;

/** How long the chat plays; 0 when its messages don't pop up. */
export function chatLength(chat: PostChat): number {
  const times = messageTimes(chat);
  return times?.length ? times[times.length - 1]! + HOLD : 0;
}
