// The browser here has no AAC encoder, so the MP4+AAC branch of the export could never run end to end. This feeds REAL AAC frames (from ffmpeg)
// through the same mp4-muxer options the export uses and checks that ffprobe/ffmpeg accept the file. It does not test the browser's AudioEncoder.
import { describe, expect, it } from 'vitest';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Muxer, ArrayBufferTarget } from 'mp4-muxer';

const have = spawnSync('ffmpeg', ['-version']).status === 0 && spawnSync('ffprobe', ['-version']).status === 0;
describe.skipIf(!have)('MP4 with AAC audio', () => {
  it('muxes real AAC-LC 48 kHz stereo frames into a file ffmpeg decodes', () => {
    const adts = spawnSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'sine=frequency=440:duration=2:sample_rate=48000', '-ac', '2', '-c:a', 'aac', '-b:a', '160k', '-f', 'adts', '-'], { maxBuffer: 1 << 24 }).stdout;
    const frames: Uint8Array[] = []; for (let i = 0; i + 7 <= adts.length;) { const len = ((adts[i + 3] & 3) << 11) | (adts[i + 4] << 3) | (adts[i + 5] >> 5), hdr = adts[i + 1] & 1 ? 7 : 9; frames.push(new Uint8Array(adts.subarray(i + hdr, i + len))); i += len; }
    expect(frames.length).toBeGreaterThan(80);
    const target = new ArrayBufferTarget(), m = new Muxer({ target, audio: { codec: 'aac', sampleRate: 48000, numberOfChannels: 2 }, fastStart: 'in-memory', firstTimestampBehavior: 'offset' });
    const meta = { decoderConfig: { codec: 'mp4a.40.2', numberOfChannels: 2, sampleRate: 48000, description: new Uint8Array([0x11, 0x90]) } };
    frames.forEach((f, i) => m.addAudioChunkRaw(f, 'key', Math.round((i * 1024 * 1e6) / 48000), Math.round((1024 * 1e6) / 48000), i === 0 ? meta : undefined)); m.finalize();
    const f = join(mkdtempSync(join(tmpdir(), 'aac-')), 'a.mp4'); writeFileSync(f, Buffer.from(target.buffer));
    const pr = spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'stream=codec_name,sample_rate,channels:format=duration', '-of', 'json', f], { encoding: 'utf8' }), j = JSON.parse(pr.stdout);
    expect(j.streams[0]).toMatchObject({ codec_name: 'aac', sample_rate: '48000', channels: 2 }); expect(Math.abs(Number(j.format.duration) - 2)).toBeLessThan(0.1);
    const dec = spawnSync('ffmpeg', ['-v', 'error', '-i', f, '-f', 'null', '-'], { encoding: 'utf8' }); expect(dec.status).toBe(0); expect(dec.stderr.trim()).toBe('');
  });
});

// The large-file MP4 path (streamed muxing, moov at the end) can't be reached with a 720p test clip in the browser here, and the browser's H.264 output is
// not available to Node, so this uses real x264 frames from ffmpeg through the same muxer options and BlobAssembler the export uses.
import { BlobAssembler } from '@/lib/export/encode';
import { StreamTarget } from 'mp4-muxer';
describe.skipIf(!have)('streamed MP4 (large exports)', () => {
  it('writes a file ffmpeg decodes, with every frame, matching the in-memory file', async () => {
    const raw = spawnSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'testsrc=size=320x240:rate=30:duration=2', '-c:v', 'libx264', '-bf', '0', '-g', '30', '-x264-params', 'slices=1:aud=0', '-f', 'h264', '-'], { maxBuffer: 1 << 26 }).stdout;
    const nals: Uint8Array[] = []; for (let i = 0, s = -1; i + 3 <= raw.length + 3; i++) { const sc = i + 3 <= raw.length && raw[i] === 0 && raw[i + 1] === 0 && (raw[i + 2] === 1 || (raw[i + 2] === 0 && raw[i + 3] === 1)); if (sc || i >= raw.length) { if (s >= 0) { let e = i; while (e > s && raw[e - 1] === 0) e--; nals.push(new Uint8Array(raw.subarray(s, e))); } if (i >= raw.length) break; s = i + (raw[i + 2] === 1 ? 3 : 4); i = s - 1; } }
    const sps = nals.find(n => (n[0] & 31) === 7)!, pps = nals.find(n => (n[0] & 31) === 8)!, vcl = nals.filter(n => [1, 5].includes(n[0] & 31)); expect(vcl.length).toBe(60);
    const avcC = new Uint8Array([1, sps[1], sps[2], sps[3], 0xff, 0xe1, sps.length >> 8, sps.length & 255, ...sps, 1, pps.length >> 8, pps.length & 255, ...pps]);
    const meta = { decoderConfig: { codec: `avc1.${[sps[1], sps[2], sps[3]].map(b => b.toString(16).padStart(2, '0')).join('')}`, description: avcC } };
    const build = (target: ArrayBufferTarget | StreamTarget, fastStart: false | 'in-memory') => { const m = new Muxer({ target, video: { codec: 'avc', width: 320, height: 240, frameRate: 30 }, fastStart, firstTimestampBehavior: 'offset' }); vcl.forEach((n, i) => { const d = new Uint8Array(4 + n.length); new DataView(d.buffer).setUint32(0, n.length); d.set(n, 4); m.addVideoChunkRaw(d, (n[0] & 31) === 5 ? 'key' : 'delta', Math.round((i * 1e6) / 30), Math.round(1e6 / 30), i === 0 ? meta : undefined); }); m.finalize(); };
    const mem = new ArrayBufferTarget(); build(mem, 'in-memory');
    const asm = new BlobAssembler(); build(new StreamTarget({ onData: (d, p) => asm.write(d, p), chunked: true, chunkSize: 4096 }), false); const blob = asm.blob('video/mp4');
    const dir = mkdtempSync(join(tmpdir(), 'smp4-')), a = join(dir, 'mem.mp4'), b = join(dir, 'stream.mp4'); writeFileSync(a, Buffer.from(mem.buffer)); writeFileSync(b, Buffer.from(await blob.arrayBuffer()));
    for (const f of [a, b]) {
      const pk = spawnSync('ffprobe', ['-v', 'error', '-select_streams', 'v', '-count_packets', '-show_entries', 'stream=codec_name,nb_read_packets,width,height', '-of', 'json', f], { encoding: 'utf8' }), st = JSON.parse(pk.stdout).streams[0];
      expect(st).toMatchObject({ codec_name: 'h264', nb_read_packets: '60', width: 320, height: 240 });
      const dec = spawnSync('ffmpeg', ['-v', 'error', '-i', f, '-f', 'null', '-'], { encoding: 'utf8' }); expect(dec.status).toBe(0); expect(dec.stderr.trim()).toBe('');
    }
    // the streamed file keeps the header after the media (no fast start): ftyp, mdat, moov
    const top = (buf: Uint8Array) => { const out: string[] = [], dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength); for (let i = 0; i + 8 <= buf.length; i += dv.getUint32(i)) out.push(String.fromCharCode(...buf.subarray(i + 4, i + 8))); return out; };
    expect(top(new Uint8Array(await blob.arrayBuffer()))).toEqual(['ftyp', 'mdat', 'moov']); expect(top(new Uint8Array(mem.buffer))).toEqual(['ftyp', 'moov', 'mdat']);
  });
});
