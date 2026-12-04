import type { ToolMeta } from '../../registry/types';

const video = ['video/*', '.mp4', '.webm', '.mov', '.mkv'];
const audio = ['audio/*', '.mp3', '.wav', '.ogg', '.m4a', '.aac', '.flac', '.opus'];

const manifest: ToolMeta[] = [
  { slug: 'trim-video', name: 'Trim Video', description: 'Cut a video to the part you want, without uploading it.', category: 'media', audiences: ['creators'], keywords: ['cut video', 'clip video', 'shorten video'], accepts: video },
  { slug: 'crop-video', name: 'Crop Video', description: 'Crop a video to a square, vertical or custom frame.', category: 'media', audiences: ['creators'], keywords: ['video aspect ratio', '9:16', 'square video'], accepts: video },
  { slug: 'compress-video', name: 'Compress Video', description: 'Make a video file smaller by lowering its size and bitrate.', category: 'media', audiences: ['creators', 'students'], keywords: ['reduce video size', 'shrink mp4'], accepts: video },
  { slug: 'mute-video', name: 'Mute Video', description: 'Remove the sound from a video.', category: 'media', audiences: ['creators'], keywords: ['remove audio', 'silent video'], accepts: video },
  { slug: 'video-to-gif', name: 'Video to GIF', description: 'Turn part of a video into an animated GIF.', category: 'media', audiences: ['creators', 'developers'], keywords: ['gif maker', 'mp4 to gif'], accepts: video },
  { slug: 'video-frame-extractor', name: 'Video Frame Extractor', description: 'Save frames from a video as images, one by one or at an interval.', category: 'media', audiences: ['creators', 'designers'], keywords: ['video screenshot', 'video to images', 'thumbnail'], accepts: video },
  { slug: 'extract-audio-from-video', name: 'Extract Audio from Video', description: 'Save the sound of a video as an MP3, WAV or M4A file.', category: 'media', audiences: ['creators'], keywords: ['video to mp3', 'mp4 to mp3', 'rip audio'], accepts: video },
  { slug: 'audio-trimmer', name: 'Audio Trimmer', description: 'Cut an audio file on a waveform, with fade in and out.', category: 'media', audiences: ['creators'], keywords: ['cut mp3', 'ringtone maker', 'trim audio'], accepts: audio },
  { slug: 'audio-converter', name: 'Audio Converter', description: 'Convert audio between MP3, WAV, M4A and more.', category: 'media', audiences: ['creators'], keywords: ['wav to mp3', 'm4a to mp3', 'convert audio'], accepts: audio },
];

export default manifest;
