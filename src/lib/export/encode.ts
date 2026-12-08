/**
 * Offline, deterministic video export with WebCodecs. Every frame is rendered at its exact time (never wall-clock), so the file is the
 * same on a slow laptop and a fast one, and no frame is ever dropped. H.264 + AAC go into MP4 (what phones and social apps want);
 * when H.264 or AAC is missing the same pipeline writes VP9 + Opus WebM. Returns null when WebCodecs cannot do either, so the caller
 * can fall back to the real-time MediaRecorder path.
 */
import { Muxer as Mp4Muxer, ArrayBufferTarget as Mp4Target, StreamTarget as Mp4Stream } from 'mp4-muxer';
import { Muxer as WebmMuxer, ArrayBufferTarget as WebmTarget, StreamTarget as WebmStream } from 'webm-muxer';

export type Container = 'mp4' | 'webm';
export interface Plan { container: Container; vcodec: string; width: number; height: number; fps: number; audio: 'aac' | 'opus' | null; bitrate: number }
export interface Result { blob: Blob; container: Container; audio: boolean; frames: number }
export const EXPORT_SR = 48000;
const even = (n: number) => Math.max(2, Math.round(n / 2) * 2);

/** pixels for an export: long side `long`, aspect w:h, both even */
export const exportSize = (w: number, h: number, long: number): [number, number] => { const k = long / Math.max(w, h); return [even(w * k), even(h * k)]; };

/** H.264 level for the frame size and rate (4.0 covers 1080p30, 5.1 anything bigger) */
export const avcCodec = (w: number, h: number, fps: number) => { const mb = Math.ceil(w / 16) * Math.ceil(h / 16); return mb <= 8192 && mb * fps <= 245760 ? 'avc1.640028' : 'avc1.640033'; };
/** bits per second that look clean for the size and rate */
export const bitrateFor = (w: number, h: number, fps: number) => Math.round(Math.min(16e6, Math.max(2.5e6, w * h * fps * 0.11)));

/** a file bigger than this (estimated) is written as it is made instead of held whole: the muxer's in-memory mode peaks at about 4x the file, streaming at about 1.7x */
export const STREAM_MB = 100;
export const estimateMB = (bitrate: number, seconds: number, audio = true) => ((bitrate + (audio ? 160000 : 0)) * seconds) / 8 / 1e6;
/** collects a muxer's positional writes into a Blob without ever joining them into one buffer. Later writes win where they overlap (the muxer patches earlier headers). */
export class BlobAssembler {
  private segs: { pos: number; end: number; b: Blob }[] = [];
  write(d: Uint8Array, pos: number) {
    const end = pos + d.length, out: BlobAssembler['segs'] = [];
    for (const s of this.segs) { if (s.end <= pos || s.pos >= end) out.push(s); else { if (s.pos < pos) out.push({ pos: s.pos, end: pos, b: s.b.slice(0, pos - s.pos) }); if (s.end > end) out.push({ pos: end, end: s.end, b: s.b.slice(end - s.pos) }); } }
    out.push({ pos, end, b: new Blob([d as BlobPart]) }); this.segs = out;
  }
  blob(type: string) { return new Blob(this.segs.sort((a, b) => a.pos - b.pos).map(s => s.b), { type }); }
}

const hasCodecs = () => typeof VideoEncoder !== 'undefined' && typeof VideoFrame !== 'undefined';

/** what this browser can do for a w x h export, or null */
export async function planExport(w: number, h: number, fps: number, wantAudio: boolean): Promise<Plan | null> {
  if (!hasCodecs()) return null;
  const W = even(w), H = even(h), bitrate = bitrateFor(W, H, fps), ok = async (c: VideoEncoderConfig) => { try { return !!(await VideoEncoder.isConfigSupported(c)).supported; } catch { return false; } };
  const aok = async (codec: string) => { if (typeof AudioEncoder === 'undefined') return false; try { return !!(await AudioEncoder.isConfigSupported({ codec, sampleRate: EXPORT_SR, numberOfChannels: 2, bitrate: 160000 })).supported; } catch { return false; } };
  const avc = avcCodec(W, H, fps), h264 = await ok({ codec: avc, width: W, height: H, bitrate, framerate: fps, avc: { format: 'avc' } } as VideoEncoderConfig);
  if (h264 && (!wantAudio || await aok('mp4a.40.2'))) return { container: 'mp4', vcodec: avc, width: W, height: H, fps, audio: wantAudio ? 'aac' : null, bitrate };
  const vp9 = 'vp09.00.40.08';
  if (await ok({ codec: vp9, width: W, height: H, bitrate, framerate: fps })) return { container: 'webm', vcodec: vp9, width: W, height: H, fps, audio: wantAudio && await aok('opus') ? 'opus' : null, bitrate };
  return null;
}

/** let the page breathe without a timer (timers are throttled to 1 s in a hidden tab, message events are not) */
const yieldNow = () => {
  if (typeof MessageChannel === 'undefined') return new Promise<void>(res => setTimeout(res, 0));
  return new Promise<void>(res => { const c = new MessageChannel(); c.port1.onmessage = () => { c.port1.close(); res(); }; c.port2.postMessage(0); });
};

export interface EncodeOpts {
  plan: Plan; seconds: number; source: HTMLCanvasElement | OffscreenCanvas;
  /** draw frame i (time t = i / fps seconds) onto `source` */ draw: (i: number, t: number) => void | Promise<void>;
  /** stereo 48 kHz audio of the same length, or null */ audio?: AudioBuffer | null;
  onProgress?: (p: number) => void; cancelled?: () => boolean;
  /** free text stored in the file (licence id) */ comment?: string;
}

/** an AudioBuffer at 48 kHz stereo, by rendering the generated beat or the listener's track offline. Pauses every few seconds so progress shows and a cancel lands at once; null when cancelled. */
export async function renderAudio(seconds: number, build: (ctx: OfflineAudioContext) => void, o: { onProgress?: (p: number) => void; cancelled?: () => boolean; /** work to do when the render reaches `at` seconds (adding the next bar to the graph) */ steps?: { at: number; run: () => void }[] } = {}): Promise<AudioBuffer | null> {
  const ctx = new OfflineAudioContext(2, Math.max(1, Math.ceil(seconds * EXPORT_SR)), EXPORT_SR); build(ctx);
  let abort: (v: null) => void = () => undefined; const aborted = new Promise<null>(r => { abort = r; });
  // one suspend per distinct 128-frame boundary (two suspends at the same frame reject): progress every 3 s plus the caller's steps
  const stops = new Map<number, { progress: boolean; runs: (() => void)[] }>(), at128 = (t: number) => Math.floor((t * EXPORT_SR) / 128) * 128, put = (t: number) => { const f = at128(t); let e = stops.get(f); if (!e) { e = { progress: false, runs: [] }; stops.set(f, e); } return e; };
  for (let t = 3; t < seconds - 1; t += 3) put(t).progress = true;
  for (const st of o.steps ?? []) if (st.at > 0.01 && st.at < seconds - 0.01) put(st.at).runs.push(st.run); else if (st.at <= 0.01) st.run();
  try { for (const [f, e] of [...stops].sort((a, b) => a[0] - b[0])) { const at = f / EXPORT_SR; ctx.suspend(at).then(() => { for (const r of e.runs) r(); if (e.progress) o.onProgress?.(at / seconds); if (o.cancelled?.()) { abort(null); void ctx.resume().catch(() => undefined); } else void ctx.resume(); }, () => undefined); } } catch { /* a suspend past the end is simply skipped */ }
  return Promise.race([ctx.startRendering(), aborted]);
}

export async function encodeVideo(o: EncodeOpts): Promise<Result | null> {
  const { plan, seconds } = o, N = Math.max(1, Math.round(seconds * plan.fps)), us = (i: number) => Math.round((i * 1e6) / plan.fps), dur = Math.round(1e6 / plan.fps);
  const mp4 = plan.container === 'mp4', withAudio = !!(plan.audio && o.audio), big = estimateMB(plan.bitrate, seconds, withAudio) > ((globalThis as { __streamMB?: number }).__streamMB ?? STREAM_MB), // the global is a test hook
     asm = big ? new BlobAssembler() : null;
  const sink = (chunkSize = 1 << 22) => ({ onData: (d: Uint8Array, p: number) => asm!.write(d, p), chunked: true, chunkSize });
  const t4 = mp4 ? (big ? new Mp4Stream(sink()) : new Mp4Target()) : (big ? new WebmStream(sink()) : new WebmTarget());
  // long MP4s drop the in-memory fast start (moov at the end of the file): plays everywhere offline, only progressive web playback needs the header first
  const muxer = mp4
    ? new Mp4Muxer({ target: t4 as Mp4Target, video: { codec: 'avc', width: plan.width, height: plan.height, frameRate: plan.fps }, ...(withAudio ? { audio: { codec: 'aac' as const, sampleRate: EXPORT_SR, numberOfChannels: 2 } } : {}), fastStart: big ? false : 'in-memory', firstTimestampBehavior: 'offset' })
    : new WebmMuxer({ target: t4 as WebmTarget, video: { codec: 'V_VP9', width: plan.width, height: plan.height, frameRate: plan.fps }, ...(withAudio ? { audio: { codec: 'A_OPUS' as const, sampleRate: EXPORT_SR, numberOfChannels: 2 } } : {}), firstTimestampBehavior: 'offset' });
  let failure: unknown = null, lastTs = -1;
  const venc = new VideoEncoder({
    output: (chunk, meta) => { if (chunk.timestamp <= lastTs) failure = new Error('video timestamps are not increasing'); lastTs = chunk.timestamp; (muxer as Mp4Muxer<Mp4Target>).addVideoChunk(chunk, meta); },
    error: e => { failure = e; }
  });
  venc.configure({ codec: plan.vcodec, width: plan.width, height: plan.height, bitrate: plan.bitrate, framerate: plan.fps, latencyMode: 'quality', ...(mp4 ? { avc: { format: 'avc' } } : {}) } as VideoEncoderConfig);
  let aenc: AudioEncoder | null = null;
  if (withAudio) { aenc = new AudioEncoder({ output: (chunk, meta) => (muxer as Mp4Muxer<Mp4Target>).addAudioChunk(chunk, meta), error: e => { failure = e; } }); aenc.configure({ codec: plan.audio === 'aac' ? 'mp4a.40.2' : 'opus', sampleRate: EXPORT_SR, numberOfChannels: 2, bitrate: 160000 }); }
  const cleanup = () => { try { venc.close(); } catch { /* closed */ } try { aenc?.close(); } catch { /* closed */ } };
  try {
    if (aenc && o.audio) { // 1 s slices of planar float audio, timestamped from the sample count
      const a = o.audio, total = Math.min(a.length, Math.ceil(seconds * EXPORT_SR)), L = a.getChannelData(0), R = a.numberOfChannels > 1 ? a.getChannelData(1) : L;
      for (let s = 0; s < total; s += EXPORT_SR) { const n = Math.min(EXPORT_SR, total - s), buf = new Float32Array(n * 2); buf.set(L.subarray(s, s + n), 0); buf.set(R.subarray(s, s + n), n); const ad = new AudioData({ format: 'f32-planar', sampleRate: EXPORT_SR, numberOfFrames: n, numberOfChannels: 2, timestamp: Math.round((s * 1e6) / EXPORT_SR), data: buf }); aenc.encode(ad); ad.close(); }
    }
    let lastYield = performance.now();
    for (let i = 0; i < N; i++) {
      if (o.cancelled?.()) { cleanup(); return null; } if (failure) throw failure;
      await o.draw(i, i / plan.fps);
      const frame = new VideoFrame(o.source as CanvasImageSource, { timestamp: us(i), duration: dur }); try { venc.encode(frame, { keyFrame: i % (plan.fps * 2) === 0 }); } finally { frame.close(); }
      while (venc.encodeQueueSize > 6) { await yieldNow(); if (failure) throw failure; }
      if (performance.now() - lastYield > 30 || i === N - 1) { o.onProgress?.(i / N); await yieldNow(); lastYield = performance.now(); } // yield on time, not on frame count: heavy frames must not starve Cancel and progress
    }
    await venc.flush(); if (aenc) await aenc.flush(); if (failure) throw failure;
    muxer.finalize(); cleanup(); o.onProgress?.(1);
    return { blob: asm ? asm.blob(mp4 ? 'video/mp4' : 'video/webm') : new Blob([(t4 as Mp4Target).buffer], { type: mp4 ? 'video/mp4' : 'video/webm' }), container: plan.container, audio: withAudio, frames: N };
  } catch (e) { cleanup(); throw e; }
}

/** refuse jobs that would not fit in memory: a file under STREAM_MB is held whole (about 4x its size at the peak), a larger one is streamed (about 1.7x) */
const PEAK_MB = 700;
const peakMB = (bitrate: number, seconds: number) => { const f = estimateMB(bitrate, seconds); return Math.round(f * (f > STREAM_MB ? 1.7 : 4.2)); };
export function exportBudget(seconds: number, bitrate: number, deviceMemoryGB = (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 8): { ok: boolean; mb: number; maxSeconds: number } {
  const mb = peakMB(bitrate, seconds), cap = deviceMemoryGB <= 4 ? 60 : 180; let lo = 1, hi = cap; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (peakMB(bitrate, m) <= PEAK_MB) lo = m; else hi = m - 1; }
  // maxSeconds: the longest clip that fits this device at this bitrate
  return { ok: mb <= PEAK_MB && seconds <= cap, mb, maxSeconds: lo };
}
