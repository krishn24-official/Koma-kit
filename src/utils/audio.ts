/** Sample rate sounds are decoded at; the video's soundtrack uses the same. */
export const AUDIO_SAMPLE_RATE = 48000;

/** File types the voice note picker offers. */
export const ACCEPTED_AUDIO = 'audio/*,.mp3,.m4a,.aac,.wav,.ogg,.opus,.webm';

/**
 * Decodes a sound file (MP3, M4A, WAV, Ogg, a recorded WebM...) with the browser's own
 * decoder, at 48 kHz. Throws if the browser can't read it.
 */
export async function decodeAudioFile(file: Blob): Promise<AudioBuffer> {
  const data = await file.arrayBuffer();
  // An offline context decodes without needing a tap on the page first.
  const context = new OfflineAudioContext(1, 1, AUDIO_SAMPLE_RATE);
  return context.decodeAudioData(data);
}
