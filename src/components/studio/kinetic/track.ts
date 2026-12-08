import { analyseChannels, type Analysis } from '@/lib/audio/analyze';
import type { Beat } from '@/lib/audio/beat';

/** an uploaded song, decoded and analysed; lives in memory only (never uploaded anywhere) */
export interface Track { name: string; buffer: AudioBuffer; a: Analysis; peaks: Float32Array }
export const MAX_BYTES = 60 * 1024 * 1024, MAX_SECONDS = 600, PEAK_COLS = 720;
const AUDIO_EXT = /\.(mp3|wav|wave|ogg|oga|opus|m4a|aac|flac|webm|mp4)$/i;
export const isAudioFile = (f: { name: string; type: string }) => f.type.startsWith('audio/') || AUDIO_EXT.test(f.name);
/** the tempo a template can run at: fold half and double time into 60..180 */
export const foldBpm = (b: number) => { if (!(b > 0) || !isFinite(b)) return 120; let x = b; while (x < 60) x *= 2; while (x > 180) x /= 2; return Math.round(x); };

export function peaksOf(ch: Float32Array, cols = PEAK_COLS): Float32Array {
  const out = new Float32Array(cols), step = Math.max(1, Math.floor(ch.length / cols));
  for (let c = 0; c < cols; c++) { let m = 0; const a = c * step, b = Math.min(ch.length, a + step); for (let i = a; i < b; i += Math.max(1, (step / 64) | 0)) m = Math.max(m, Math.abs(ch[i])); out[c] = m; }
  let mx = 0; for (const v of out) mx = Math.max(mx, v); if (mx > 0) for (let c = 0; c < cols; c++) out[c] /= mx; return out;
}

export async function loadTrack(beat: Beat, file: File, onProgress: (p: number) => void): Promise<Track> {
  if (!isAudioFile(file)) throw new Error('That is not an audio file');
  if (file.size > MAX_BYTES) throw new Error('File is over 60 MB');
  const data = await file.arrayBuffer(); let buffer: AudioBuffer;
  try { buffer = await beat.decode(data); } catch { throw new Error('This browser could not decode that file'); }
  if (buffer.duration > MAX_SECONDS) throw new Error('Tracks longer than 10 minutes are not supported');
  if (buffer.duration < 2) throw new Error('That clip is too short (under 2 seconds)');
  const ch = Array.from({ length: Math.min(2, buffer.numberOfChannels) }, (_, i) => buffer.getChannelData(i));
  const a = await analyseChannels(ch, buffer.sampleRate, onProgress);
  return { name: file.name.replace(/\.[a-z0-9]+$/i, '').slice(0, 60) || 'Track', buffer, a, peaks: peaksOf(ch[0]) };
}
