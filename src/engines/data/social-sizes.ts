import type { AudienceId } from '../../registry/types';

export interface SocialSize {
  id: string;
  name: string;
  description: string;
  platform: string;
  width: number;
  height: number;
  audiences: AudienceId[];
  keywords?: string[];
  safe?: { x: number; y: number; w: number; h: number; label: string };
}

const s = (
  id: string,
  platform: string,
  label: string,
  width: number,
  height: number,
  audiences: AudienceId[],
  extra: Partial<SocialSize> = {},
): SocialSize => ({
  id: `social-${id}`,
  name: `${platform} ${label} Size`,
  description: `Fit a photo to ${width} × ${height} for a ${platform} ${label.toLowerCase()}.`,
  platform,
  width,
  height,
  audiences,
  ...extra,
});

export const socialSizes: SocialSize[] = [
  s('instagram-post', 'Instagram', 'Post', 1080, 1080, ['creators', 'business'], { keywords: ['square', 'ig post'] }),
  s('instagram-portrait', 'Instagram', 'Portrait', 1080, 1350, ['creators'], { keywords: ['4:5', 'ig portrait'] }),
  s('instagram-story', 'Instagram', 'Story', 1080, 1920, ['creators', 'business'], { keywords: ['reel cover', '9:16', 'ig story'], safe: { x: 0, y: 250, w: 1080, h: 1420, label: 'Keep text inside' } }),
  s('youtube-thumbnail', 'YouTube', 'Thumbnail', 1280, 720, ['creators'], { keywords: ['yt thumbnail', '16:9'] }),
  s('youtube-banner', 'YouTube', 'Banner', 2560, 1440, ['creators'], { keywords: ['channel art'], safe: { x: 507, y: 508, w: 1546, h: 423, label: 'Visible on all devices' } }),
  s('x-post', 'X', 'Post Image', 1600, 900, ['creators', 'business'], { keywords: ['twitter image', 'tweet image'] }),
  s('x-header', 'X', 'Header', 1500, 500, ['creators', 'business'], { keywords: ['twitter header', 'twitter banner'] }),
  s('linkedin-post', 'LinkedIn', 'Post', 1200, 1200, ['business', 'creators'], { keywords: ['linkedin image'] }),
  s('linkedin-banner', 'LinkedIn', 'Banner', 1584, 396, ['business'], { keywords: ['linkedin cover', 'linkedin background'] }),
  s('og-image', 'Open Graph', 'Image', 1200, 630, ['developers', 'creators', 'business'], { name: 'Open Graph Image Size', description: 'Fit an image to 1200 × 630 for link previews.', keywords: ['link preview', 'og:image', 'social card'] }),
  s('facebook-cover', 'Facebook', 'Cover', 1640, 624, ['business', 'creators'], { keywords: ['fb cover'] }),
  s('pinterest-pin', 'Pinterest', 'Pin', 1000, 1500, ['creators', 'business'], { keywords: ['2:3', 'pin size'] }),
];

export const getSocialSize = (id: string) => socialSizes.find((x) => x.id === id);
