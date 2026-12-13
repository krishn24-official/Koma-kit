/**
 * Collects a file that is written in pieces (Mediabunny's StreamTarget) and hands it
 * back as one Blob, without ever putting the whole file in one block of memory. A long
 * video can be hundreds of MB: a phone may fail to set aside that much in one go, while
 * a Blob made of pieces is fine (the browser can even keep it on disk).
 *
 * Writes usually come one after another, but the writer goes back now and then to fill
 * in a size it only knew later: those land on top of the bytes already there.
 */

export interface FileWrite {
  data: Uint8Array;
  /** Byte offset in the file. */
  position: number;
}

export function collectPieces() {
  const pieces: Array<{ position: number; data: Uint8Array }> = [];
  let end = 0;

  const write = ({ data, position }: FileWrite) => {
    let at = position;
    let bytes = data;
    if (at < end) {
      // Over bytes already written: copy into the pieces it covers.
      for (const piece of pieces) {
        const from = Math.max(at, piece.position);
        const to = Math.min(at + bytes.length, piece.position + piece.data.length);
        if (from < to) piece.data.set(bytes.subarray(from - at, to - at), from - piece.position);
      }
      if (at + bytes.length <= end) return;
      bytes = bytes.subarray(end - at);
      at = end;
    }
    if (at > end) {
      // A gap (not expected): zeros, so later bytes stay where they belong.
      pieces.push({ position: end, data: new Uint8Array(at - end) });
    }
    // The writer may reuse its buffer: keep a copy.
    pieces.push({ position: at, data: bytes.slice() });
    end = at + bytes.length;
  };

  return {
    write,
    stream: new WritableStream<FileWrite>({ write }),
    /** Bytes written so far. */
    size: () => end,
    toBlob: (type: string) =>
      new Blob(
        pieces.map((p) => p.data as BlobPart),
        { type },
      ),
  };
}
