import type { ToolMeta } from '../../registry/types';

const manifest: ToolMeta[] = [
  { slug: 'color-converter', name: 'Colour Converter', description: 'Convert colours between HEX, RGB, HSL and OKLCH.', category: 'design', audiences: ['developers', 'designers'], keywords: ['hex to rgb', 'rgb to hex', 'hsl', 'color'] },
  { slug: 'gradient-generator', name: 'Gradient Generator', description: 'Build linear, radial and conic CSS gradients, then copy the CSS or save a PNG.', category: 'design', audiences: ['designers', 'developers'], keywords: ['css gradient', 'linear gradient', 'background'] },
  { slug: 'palette-generator', name: 'Palette Generator', description: 'Make a colour palette from one colour: complementary, analogous, triadic and more.', category: 'design', audiences: ['designers', 'creators'], keywords: ['color scheme', 'colour palette', 'color harmony'] },
  { slug: 'tints-and-shades', name: 'Tints and Shades', description: 'Make lighter tints and darker shades of a colour as a 50 to 950 scale.', category: 'design', audiences: ['designers', 'developers'], keywords: ['color scale', 'lighten', 'darken', 'tailwind colors'] },
  { slug: 'contrast-checker', name: 'Contrast Checker', description: 'Check text and background colours against WCAG AA and AAA.', category: 'design', audiences: ['designers', 'developers'], keywords: ['wcag', 'accessibility', 'color contrast', 'a11y'] },
  { slug: 'box-shadow-generator', name: 'Box Shadow Generator', description: 'Design layered CSS box shadows and copy the code.', category: 'design', audiences: ['designers', 'developers'], keywords: ['css shadow', 'drop shadow'] },
  { slug: 'border-radius-generator', name: 'Border Radius Generator', description: 'Shape each corner and copy the CSS border-radius.', category: 'design', audiences: ['designers', 'developers'], keywords: ['rounded corners', 'css radius', 'blob'] },
  { slug: 'px-to-rem', name: 'PX to REM Converter', description: 'Convert between px, rem and em at any base font size, with a table.', category: 'design', audiences: ['designers', 'developers'], keywords: ['rem to px', 'em', 'css units'] },
];

export default manifest;
