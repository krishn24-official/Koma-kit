/**
 * The last stickers made, kept on the device so one can be shared again without making
 * it again. Newest first; the oldest go once there are more than MAX_KEPT.
 */
import { runDb } from '@/utils/db';
import { createId } from '@/utils/id';

const KEY = 'sticker-history';
export const MAX_KEPT = 20;
/** Bigger files (long clips) aren't kept, so the history stays small. */
export const MAX_KEPT_BYTES = 5 * 1024 * 1024;

export interface KeptSticker {
  id: string;
  name: string;
  type: string;
  /** When it was made (ms since 1970). */
  made: number;
  file: Blob;
}

const read = async (): Promise<KeptSticker[]> => {
  const value = await runDb<unknown>('kv', 'readonly', (store) => store.get(KEY));
  return Array.isArray(value) ? (value as KeptSticker[]) : [];
};

const write = (list: KeptSticker[]) => runDb('kv', 'readwrite', (store) => store.put(list, KEY));

/** The kept stickers, newest first. */
export const listStickers = (): Promise<KeptSticker[]> => read();

/** Keeps a sticker just made. Returns false if it's too big to keep. */
export async function keepSticker(file: File, made = Date.now()): Promise<boolean> {
  if (file.size > MAX_KEPT_BYTES) return false;
  const list = await read();
  const kept: KeptSticker = {
    id: createId(),
    name: file.name,
    type: file.type,
    made,
    // A plain Blob of the bytes: stored copies of File lose their name in some browsers.
    file: new Blob([await file.arrayBuffer()], { type: file.type }),
  };
  await write([kept, ...list].slice(0, MAX_KEPT));
  return true;
}

export async function forgetSticker(id: string): Promise<void> {
  await write((await read()).filter((s) => s.id !== id));
}

/** A kept sticker as a file again, to share or save. */
export const keptFile = (sticker: KeptSticker): File =>
  new File([sticker.file], sticker.name, { type: sticker.type, lastModified: sticker.made });
