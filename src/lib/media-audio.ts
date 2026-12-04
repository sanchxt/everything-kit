import type { AudioCodec, AudioSample, Input, OutputFormat } from 'mediabunny';
import { baseName } from './files';

type Mb = typeof import('mediabunny');

export type FormatId = 'mp3' | 'wav' | 'm4a' | 'ogg' | 'flac';
export type CopyContainer = 'm4a' | 'ogg' | 'webm' | 'mp3' | 'flac' | 'wav' | 'mka';

export const FORMATS: Record<FormatId, { label: string; ext: string; mime: string; codec: AudioCodec; lossy: boolean; bitrates: number[]; bitrate: number }> = {
  mp3: { label: 'MP3', ext: 'mp3', mime: 'audio/mpeg', codec: 'mp3', lossy: true, bitrates: [96, 128, 160, 192, 256, 320], bitrate: 192 },
  wav: { label: 'WAV', ext: 'wav', mime: 'audio/wav', codec: 'pcm-s16', lossy: false, bitrates: [], bitrate: 0 },
  m4a: { label: 'M4A', ext: 'm4a', mime: 'audio/mp4', codec: 'aac', lossy: true, bitrates: [96, 128, 160, 192, 256], bitrate: 160 },
  ogg: { label: 'OGG', ext: 'ogg', mime: 'audio/ogg', codec: 'opus', lossy: true, bitrates: [64, 96, 128, 160, 192], bitrate: 128 },
  flac: { label: 'FLAC', ext: 'flac', mime: 'audio/flac', codec: 'flac', lossy: false, bitrates: [], bitrate: 0 },
};

export const FORMAT_ORDER: FormatId[] = ['mp3', 'wav', 'm4a', 'ogg', 'flac'];

const COPY: Record<CopyContainer, { ext: string; mime: string; label: string }> = {
  m4a: { ext: 'm4a', mime: 'audio/mp4', label: 'M4A' },
  ogg: { ext: 'ogg', mime: 'audio/ogg', label: 'OGG' },
  webm: { ext: 'webm', mime: 'audio/webm', label: 'WebM' },
  mp3: { ext: 'mp3', mime: 'audio/mpeg', label: 'MP3' },
  flac: { ext: 'flac', mime: 'audio/flac', label: 'FLAC' },
  wav: { ext: 'wav', mime: 'audio/wav', label: 'WAV' },
  mka: { ext: 'mka', mime: 'audio/x-matroska', label: 'MKA' },
};

const CODEC_NAMES: Partial<Record<AudioCodec, string>> = {
  aac: 'AAC',
  opus: 'Opus',
  mp3: 'MP3',
  vorbis: 'Vorbis',
  flac: 'FLAC',
  ac3: 'AC-3',
  eac3: 'E-AC-3',
  dts: 'DTS',
  truehd: 'TrueHD',
  ulaw: 'μ-law',
  alaw: 'A-law',
};

export function codecName(codec: string | null) {
  if (!codec) return 'Unknown';
  if (codec.startsWith('pcm-')) {
    const m = codec.match(/^pcm-([suf])(\d+)/);
    return m ? `PCM ${m[2]}-bit${m[1] === 'f' ? ' float' : ''}` : 'PCM';
  }
  return CODEC_NAMES[codec as AudioCodec] ?? codec.toUpperCase();
}

let mbPromise: Promise<Mb> | null = null;

export function loadMediabunny() {
  return (mbPromise ??= (async () => {
    const mb = await import('mediabunny');
    if (!(await mb.canEncodeAudio('mp3'))) {
      const { registerMp3Encoder } = await import('@mediabunny/mp3-encoder');
      registerMp3Encoder();
    }
    return mb;
  })().catch((e) => {
    mbPromise = null;
    throw e;
  }));
}

let encodablePromise: Promise<Set<FormatId>> | null = null;

export function encodableFormats() {
  return (encodablePromise ??= (async () => {
    const mb = await loadMediabunny();
    const ok = new Set<FormatId>(['wav', 'mp3']);
    const test = async (id: FormatId, codec: AudioCodec, sampleRate: number) => {
      try {
        if (await mb.canEncodeAudio(codec, { numberOfChannels: 2, sampleRate })) ok.add(id);
      } catch {}
    };
    await Promise.all([test('m4a', 'aac', 44100), test('ogg', 'opus', 48000), test('flac', 'flac', 44100)]);
    return ok;
  })());
}

export function formatForCodec(codec: string | null): FormatId | null {
  if (!codec) return null;
  if (codec === 'mp3') return 'mp3';
  if (codec === 'aac') return 'm4a';
  if (codec === 'opus') return 'ogg';
  if (codec === 'flac') return 'flac';
  if (codec.startsWith('pcm-')) return 'wav';
  return null;
}

export function nearestBitrate(format: FormatId, kbps: number | null) {
  const list = FORMATS[format].bitrates;
  if (!list.length) return 0;
  if (!kbps) return FORMATS[format].bitrate;
  return list.find((b) => b >= kbps * 0.92) ?? list[list.length - 1];
}

export function copyContainers(codec: string | null): CopyContainer[] {
  if (!codec) return [];
  if (codec === 'aac') return ['m4a'];
  if (codec === 'opus') return ['ogg', 'webm'];
  if (codec === 'vorbis') return ['ogg', 'webm'];
  if (codec === 'mp3') return ['mp3'];
  if (codec === 'flac') return ['flac'];
  if (codec.startsWith('pcm-') || codec === 'ulaw' || codec === 'alaw') return ['wav'];
  if (codec === 'ac3' || codec === 'eac3' || codec === 'dts' || codec === 'truehd') return ['mka'];
  return [];
}

export const copyLabel = (c: CopyContainer) => COPY[c].label;

export interface AudioInfo {
  duration: number;
  sampleRate: number;
  channels: number;
  codec: string | null;
  container: string;
  hasAudio: boolean;
  hasVideo: boolean;
  canDecode: boolean;
  kbps: number | null;
}

function openInput(mb: Mb, blob: Blob) {
  return new mb.Input({ source: new mb.BlobSource(blob), formats: mb.ALL_FORMATS });
}

export async function probeAudio(blob: Blob): Promise<AudioInfo> {
  const mb = await loadMediabunny();
  const input = openInput(mb, blob);
  try {
    let container = '';
    try {
      container = (await input.getFormat()).name;
    } catch {
      throw new Error('This file could not be read. It may be damaged or in a format the browser does not support.');
    }
    const video = await input.getPrimaryVideoTrack();
    const track = await input.getPrimaryAudioTrack();
    if (!track) return { duration: await input.computeDuration().catch(() => 0), sampleRate: 0, channels: 0, codec: null, container, hasAudio: false, hasVideo: !!video, canDecode: false, kbps: null };
    const [codec, sampleRate, channels, canDecode] = await Promise.all([track.getCodec(), track.getSampleRate(), track.getNumberOfChannels(), track.canDecode()]);
    const start = await track.getFirstTimestamp().catch(() => 0);
    const end = await track.computeDuration();
    const duration = Math.max(0, end - Math.max(0, start));
    const kbps = !video && duration > 0 ? Math.round((blob.size * 8) / duration / 1000) : null;
    return { duration, sampleRate, channels, codec, container, hasAudio: true, hasVideo: !!video, canDecode, kbps };
  } finally {
    input.dispose();
  }
}

export interface Peaks {
  max: Float32Array;
  min: Float32Array;
  duration: number;
}

export async function computePeaks(blob: Blob, onProgress: (p: number) => void, signal: AbortSignal): Promise<Peaks> {
  const mb = await loadMediabunny();
  const input = openInput(mb, blob);
  try {
    const track = await input.getPrimaryAudioTrack();
    if (!track) throw new Error('This file has no audio track.');
    const first = Math.max(0, await track.getFirstTimestamp().catch(() => 0));
    const duration = Math.max(0.001, (await track.computeDuration()) - first);
    const buckets = Math.max(200, Math.min(8000, Math.round(duration * 100)));
    const max = new Float32Array(buckets);
    const min = new Float32Array(buckets);
    const sink = new mb.AudioSampleSink(track);
    let buf = new Float32Array(0);
    let lastReport = 0;
    for await (const sample of sink.samples()) {
      if (signal.aborted) {
        sample.close();
        break;
      }
      const n = sample.numberOfFrames;
      if (buf.length < n) buf = new Float32Array(n);
      const scale = buckets / duration;
      const t0 = sample.timestamp - first;
      for (let c = 0; c < sample.numberOfChannels; c++) {
        sample.copyTo(buf, { planeIndex: c, format: 'f32-planar', frameCount: n });
        for (let i = 0; i < n; i++) {
          const b = Math.floor((t0 + i / sample.sampleRate) * scale);
          if (b < 0 || b >= buckets) continue;
          const v = buf[i];
          if (v > max[b]) max[b] = v;
          if (v < min[b]) min[b] = v;
        }
      }
      sample.close();
      const p = Math.min(1, (t0 + n / sample.sampleRate) / duration);
      if (p - lastReport > 0.02) {
        lastReport = p;
        onProgress(p);
      }
    }
    return { max, min, duration };
  } finally {
    input.dispose();
  }
}

export interface EncodeOptions {
  format: FormatId | { copy: CopyContainer };
  kbps?: number;
  sampleRate?: number;
  channels?: number;
  trim?: { start: number; end: number };
  fadeIn?: number;
  fadeOut?: number;
}

export interface Encoded {
  blob: Blob;
  ext: string;
}

export class Cancelled extends Error {
  constructor() {
    super('Cancelled');
  }
}

function outputFormat(mb: Mb, o: EncodeOptions): { format: OutputFormat; ext: string; mime: string } {
  if (typeof o.format === 'object') {
    const c = o.format.copy;
    const meta = COPY[c];
    const format =
      c === 'm4a'
        ? new mb.Mp4OutputFormat({ fastStart: 'in-memory' })
        : c === 'ogg'
          ? new mb.OggOutputFormat()
          : c === 'webm'
            ? new mb.WebMOutputFormat()
            : c === 'mp3'
              ? new mb.Mp3OutputFormat()
              : c === 'flac'
                ? new mb.FlacOutputFormat()
                : c === 'wav'
                  ? new mb.WavOutputFormat()
                  : new mb.MkvOutputFormat();
    return { format, ext: meta.ext, mime: meta.mime };
  }
  const id = o.format;
  const meta = FORMATS[id];
  const format =
    id === 'mp3'
      ? new mb.Mp3OutputFormat()
      : id === 'wav'
        ? new mb.WavOutputFormat()
        : id === 'm4a'
          ? new mb.Mp4OutputFormat({ fastStart: 'in-memory' })
          : id === 'ogg'
            ? new mb.OggOutputFormat()
            : new mb.FlacOutputFormat();
  return { format, ext: meta.ext, mime: meta.mime };
}

function fader(mb: Mb, total: number, fadeIn: number, fadeOut: number) {
  const gainAt = (t: number) => {
    let g = 1;
    if (fadeIn > 0 && t < fadeIn) g = Math.max(0, t / fadeIn);
    if (fadeOut > 0 && t > total - fadeOut) g = Math.min(g, Math.max(0, (total - t) / fadeOut));
    return g * g;
  };
  return (s: AudioSample) => {
    const sr = s.sampleRate;
    const n = s.numberOfFrames;
    const t0 = s.timestamp;
    const t1 = t0 + n / sr;
    if (t0 >= fadeIn && t1 <= total - fadeOut) return s;
    const ch = s.numberOfChannels;
    const data = new Float32Array(n * ch);
    for (let c = 0; c < ch; c++) s.copyTo(data.subarray(c * n, (c + 1) * n), { planeIndex: c, format: 'f32-planar' });
    for (let i = 0; i < n; i++) {
      const g = gainAt(t0 + i / sr);
      if (g === 1) continue;
      for (let c = 0; c < ch; c++) data[c * n + i] *= g;
    }
    return new mb.AudioSample({ data, format: 'f32-planar', numberOfChannels: ch, sampleRate: sr, timestamp: t0 });
  };
}

export async function encodeAudio(blob: Blob, o: EncodeOptions, onProgress: (p: number) => void, signal: AbortSignal): Promise<Encoded> {
  const mb = await loadMediabunny();
  if (signal.aborted) throw new Cancelled();
  const input: Input = openInput(mb, blob);
  try {
    const track = await input.getPrimaryAudioTrack();
    if (!track) throw new Error('This file has no audio track.');
    const { format, ext, mime } = outputFormat(mb, o);
    const target = new mb.BufferTarget();
    const output = new mb.Output({ format, target });
    const copy = typeof o.format === 'object';
    const total = o.trim ? o.trim.end - o.trim.start : await track.computeDuration();
    const fadeIn = Math.max(0, o.fadeIn ?? 0);
    const fadeOut = Math.max(0, o.fadeOut ?? 0);
    const fades = !copy && (fadeIn > 0 || fadeOut > 0);
    const conversion = await mb.Conversion.init({
      input,
      output,
      tracks: 'primary',
      video: { discard: true },
      audio: copy
        ? {}
        : {
            codec: FORMATS[o.format as FormatId].codec,
            ...(FORMATS[o.format as FormatId].lossy && o.kbps ? { bitrate: o.kbps * 1000 } : {}),
            ...(o.sampleRate ? { sampleRate: o.sampleRate } : {}),
            ...(o.channels ? { numberOfChannels: o.channels } : {}),
            forceTranscode: true,
            ...(fades ? { process: fader(mb, total, fadeIn, fadeOut) } : {}),
          },
      trim: o.trim ? { start: o.trim.start, end: o.trim.end } : undefined,
      copy: copy ? { mode: 'forced', shiftTolerance: Infinity } : false,
      showWarnings: false,
    });
    if (!conversion.isValid || !conversion.utilizedTracks.some((t) => t.type === 'audio')) {
      const reason = conversion.discardedTracks.find((d) => d.track.type === 'audio')?.reason;
      if (copy) throw new Error('The audio in this file cannot be saved without re-encoding. Choose MP3, WAV or M4A instead.');
      if (reason === 'undecodable_source_codec') throw new Error('Your browser cannot decode the audio in this file.');
      throw new Error('Your browser cannot encode this format with these settings. Try another format, or keep the sample rate and channels.');
    }
    conversion.onProgress = (p) => onProgress(p);
    const abort = () => void conversion.cancel();
    signal.addEventListener('abort', abort);
    try {
      await conversion.execute();
    } catch (e) {
      if (signal.aborted || e instanceof mb.ConversionCanceledError) throw new Cancelled();
      throw e;
    } finally {
      signal.removeEventListener('abort', abort);
    }
    if (!target.buffer) throw new Error('The encoder produced no data.');
    return { blob: new Blob([target.buffer], { type: mime }), ext };
  } finally {
    input.dispose();
  }
}

export function outName(file: File, ext: string, suffix = '') {
  return `${baseName(file.name) || 'audio'}${suffix}.${ext}`;
}

export function formatTime(s: number, ms = true) {
  if (!isFinite(s) || s < 0) s = 0;
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const secStr = ms ? sec.toFixed(2).padStart(5, '0') : String(Math.floor(sec)).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${secStr}` : `${m}:${secStr}`;
}

export function parseTime(text: string): number | null {
  const t = text.trim();
  if (!t) return null;
  const parts = t.split(':');
  if (parts.length > 3 || parts.some((p) => !/^\d*\.?\d*$/.test(p) || p === '' || p === '.')) return null;
  return parts.reduce((acc, p) => acc * 60 + parseFloat(p), 0);
}
