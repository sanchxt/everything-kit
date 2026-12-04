import type { ToolMeta } from '../../registry/types';

const manifest: ToolMeta[] = [
  { slug: 'qr-code-generator', name: 'QR Code Generator', description: 'Make a QR code for a link, text, Wi-Fi or contact, as PNG or SVG.', category: 'utilities', audiences: ['students', 'business', 'creators'], keywords: ['qr', 'wifi qr', 'vcard'] },
  { slug: 'scientific-calculator', name: 'Scientific Calculator', description: 'Trig, logs, powers, roots and factorials, with history.', category: 'utilities', audiences: ['students'], keywords: ['calculator', 'sin cos tan', 'log'] },
  { slug: 'random-number-generator', name: 'Random Number Generator', description: 'Pick random numbers in a range, with or without repeats.', category: 'utilities', audiences: ['students', 'creators'], keywords: ['rng', 'lucky draw', 'dice', 'giveaway'] },
];

export default manifest;
