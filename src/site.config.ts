import type { AudienceId } from './registry/types';

export const site = {
  name: 'Everything Kit',
  short: 'everything',
  tagline: 'Free tools that run in your browser',
  description:
    'Free, open-source tools for PDFs, images, video, text, code and everyday maths. No sign-up, no uploads: your files never leave your device.',
  url: (import.meta.env.VITE_SITE_URL as string | undefined) ?? 'https://everythingkit.eravue.com',
  repoUrl: 'https://github.com/sanchxt/everything-kit',
  xHandle: 'sanchitcodes',
  defaultAudience: ((import.meta.env.VITE_AUDIENCE as string | undefined) ?? 'everyone') as AudienceId,
};
