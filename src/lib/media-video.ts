import type { ConversionOptions, Input, InputVideoTrack, VideoCodec } from 'mediabunny';

export type MB = typeof import('mediabunny');
export type Container = 'mp4' | 'mov' | 'webm' | 'mkv';
export type Session = { m: MB; input: Input; video: InputVideoTrack };

export type VideoInfo = {
  duration: number;
  width: number;
  height: number;
  fps: number;
  videoCodec: string;
  audioCodec: string;
  hasAudio: boolean;
  videoBitrate: number;
  audioBitrate: number;
  container: Container;
  formatName: string;
  canDecode: boolean;
  size: number;
};

export type Ctl = { signal: AbortSignal; progress: (p: number) => void };

export class Canceled extends Error {
  constructor() {
    super('Canceled');
  }
}

export const loadMediabunny = () => import('mediabunny');

export const hasWebCodecs = () => typeof window !== 'undefined' && 'VideoDecoder' in window && 'VideoEncoder' in window;

export const pause = () => new Promise<void>((r) => setTimeout(r, 0));

const codecNames: Record<string, string> = {
  avc: 'H.264',
  hevc: 'H.265',
  vp8: 'VP8',
  vp9: 'VP9',
  av1: 'AV1',
  prores: 'ProRes',
  aac: 'AAC',
  opus: 'Opus',
  mp3: 'MP3',
  vorbis: 'Vorbis',
  flac: 'FLAC',
  ac3: 'AC-3',
  eac3: 'E-AC-3',
  alac: 'ALAC',
  ulaw: 'G.711',
  alaw: 'G.711',
};

export const codecLabel = (c: string | null | undefined) => (!c ? 'Unknown' : c.startsWith('pcm') ? 'PCM' : (codecNames[c] ?? c.toUpperCase()));

export async function openSession(file: Blob): Promise<Session> {
  const m = await loadMediabunny();
  const input = new m.Input({ source: new m.BlobSource(file), formats: m.ALL_FORMATS });
  try {
    const video = await input.getPrimaryVideoTrack();
    if (!video) throw new Error('This file has no video track. For sound files, use the audio tools.');
    return { m, input, video };
  } catch (e) {
    input.dispose();
    throw friendly(m, e);
  }
}

function friendly(m: MB, e: unknown) {
  if (e instanceof m.UnsupportedInputFormatError) return new Error('This file could not be read as a video. Try an MP4, WebM, MOV or MKV file.');
  return e instanceof Error ? e : new Error('This file could not be read.');
}

export async function probe(s: Session, size: number): Promise<VideoInfo> {
  const { m, input, video } = s;
  try {
    const format = await input.getFormat();
    const audio = await input.getPrimaryAudioTrack();
    const duration = await input.computeDuration();
    const vStats = await video.computePacketStats(240);
    const aStats = audio ? await audio.computePacketStats(240).catch(() => null) : null;
    const container: Container = format === m.QTFF ? 'mov' : format === m.WEBM ? 'webm' : format === m.MATROSKA ? 'mkv' : 'mp4';
    const fps = Number.isFinite(vStats.averagePacketRate) ? vStats.averagePacketRate : 30;
    return {
      duration,
      width: await video.getDisplayWidth(),
      height: await video.getDisplayHeight(),
      fps,
      videoCodec: codecLabel(await video.getCodec()),
      audioCodec: audio ? codecLabel(await audio.getCodec()) : '',
      hasAudio: !!audio,
      videoBitrate: Number.isFinite(vStats.averageBitrate) ? vStats.averageBitrate : 0,
      audioBitrate: aStats && Number.isFinite(aStats.averageBitrate) ? aStats.averageBitrate : 0,
      container,
      formatName: format.name,
      canDecode: await video.canDecode(),
      size,
    };
  } catch (e) {
    throw friendly(m, e);
  }
}

export async function probeBlob(blob: Blob) {
  const s = await openSession(blob);
  try {
    return await probe(s, blob.size);
  } finally {
    s.input.dispose();
  }
}

export async function keyframeBefore(s: Session, t: number) {
  const sink = new s.m.EncodedPacketSink(s.video);
  const p = (await sink.getKeyPacket(t, { verifyKeyPackets: true })) ?? (await sink.getFirstKeyPacket({ verifyKeyPackets: true }));
  return p ? p.timestamp : 0;
}

export type Target = { container: 'mp4' | 'webm'; codec: VideoCodec };

const chains: Record<'mp4' | 'webm', [Target['container'], VideoCodec][]> = {
  mp4: [['mp4', 'avc'], ['webm', 'vp9'], ['webm', 'av1'], ['webm', 'vp8'], ['mp4', 'hevc']],
  webm: [['webm', 'vp9'], ['webm', 'av1'], ['webm', 'vp8'], ['mp4', 'avc'], ['mp4', 'hevc']],
};

export async function pickTarget(source: Container, width: number, height: number): Promise<Target | null> {
  const m = await loadMediabunny();
  const w = Math.max(2, Math.ceil(width / 2) * 2);
  const h = Math.max(2, Math.ceil(height / 2) * 2);
  for (const [container, codec] of chains[source === 'webm' || source === 'mkv' ? 'webm' : 'mp4']) {
    if (await m.canEncodeVideo(codec, { width: w, height: h }).catch(() => false)) return { container, codec };
  }
  return null;
}

export const targetLabel = (t: Target) => `${codecLabel(t.codec)} ${t.container.toUpperCase()}`;

function makeOutput(m: MB, container: Container) {
  const format =
    container === 'mp4'
      ? new m.Mp4OutputFormat({ fastStart: 'in-memory' })
      : container === 'mov'
        ? new m.MovOutputFormat({ fastStart: 'in-memory' })
        : container === 'webm'
          ? new m.WebMOutputFormat()
          : new m.MkvOutputFormat();
  const target = new m.BufferTarget();
  return { output: new m.Output({ format, target }), target, format };
}

export type Converted = { blob: Blob; ext: string; audioDropped: boolean };

export async function convert(
  file: Blob,
  container: Container,
  options: Omit<ConversionOptions, 'input' | 'output'>,
  ctl: Ctl,
): Promise<Converted> {
  const m = await loadMediabunny();
  const input = new m.Input({ source: new m.BlobSource(file), formats: m.ALL_FORMATS });
  const { output, target, format } = makeOutput(m, container);
  const stop = () => void conversion?.cancel();
  let conversion: Awaited<ReturnType<typeof m.Conversion.init>> | null = null;
  ctl.signal.addEventListener('abort', stop);
  try {
    conversion = await m.Conversion.init({ input, output, showWarnings: false, ...options });
    if (ctl.signal.aborted) throw new Canceled();
    const lost = conversion.discardedTracks.filter((d) => d.reason !== 'discarded_by_user');
    const lostVideo = lost.find((d) => d.track.isVideoTrack());
    if (lostVideo || !conversion.isValid) {
      const why = lostVideo?.reason;
      throw new Error(
        why === 'undecodable_source_codec'
          ? 'This browser cannot decode the video in this file.'
          : why === 'no_encodable_target_codec'
            ? 'This browser cannot encode video in a format this tool can save.'
            : 'This video could not be processed.',
      );
    }
    conversion.onProgress = (p) => ctl.progress(p);
    await conversion.execute();
    if (!target.buffer) throw new Error('The output was empty.');
    return {
      blob: new Blob([target.buffer], { type: format.mimeType }),
      ext: format.fileExtension,
      audioDropped: lost.some((d) => d.track.isAudioTrack()),
    };
  } catch (e) {
    if (ctl.signal.aborted || e instanceof m.ConversionCanceledError) throw new Canceled();
    throw friendly(m, e);
  } finally {
    ctl.signal.removeEventListener('abort', stop);
    input.dispose();
  }
}

export function fmtTime(t: number) {
  const ms = Math.max(0, Math.round(t * 1000));
  const h = Math.floor(ms / 3600000);
  const m = Math.floor((ms % 3600000) / 60000);
  const s = Math.floor((ms % 60000) / 1000);
  const frac = String(ms % 1000).padStart(3, '0').replace(/0{1,2}$/, '');
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${frac}`;
}

export function parseTime(raw: string) {
  const v = raw.trim();
  if (!/^(\d+:){0,2}\d+(\.\d+)?$/.test(v)) return NaN;
  return v.split(':').reduce((acc, part) => acc * 60 + parseFloat(part), 0);
}

export function fmtLength(t: number) {
  if (t < 60) return `${t.toFixed(t < 10 ? 2 : 1)} s`;
  const s = Math.round(t);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
}

export const fmtBitrate = (bps: number) => (bps >= 1e6 ? `${(bps / 1e6).toFixed(1)} Mbps` : `${Math.round(bps / 1000)} kbps`);

export const even = (n: number) => Math.max(2, Math.round(n / 2) * 2);

export function percentChange(before: number, after: number) {
  if (!before) return '';
  const p = Math.round((after / before - 1) * 100);
  return p === 0 ? '0%' : p > 0 ? `+${p}%` : `${p}%`;
}
