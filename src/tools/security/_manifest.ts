import type { ToolMeta } from '../../registry/types';

const manifest: ToolMeta[] = [
  { slug: 'password-generator', name: 'Password Generator', description: 'Strong random passwords, made on your device.', category: 'security', audiences: ['students', 'developers'], keywords: ['random password', 'secure password'] },
  { slug: 'pin-generator', name: 'PIN Generator', description: 'Random numeric PINs that avoid easy patterns.', category: 'security', audiences: ['business'], keywords: ['random pin', '4 digit', '6 digit'] },
  { slug: 'random-string-generator', name: 'Random String Generator', description: 'Random strings and tokens from any character set.', category: 'security', audiences: ['developers'], keywords: ['token', 'api key', 'nanoid', 'random text'] },
];

export default manifest;
