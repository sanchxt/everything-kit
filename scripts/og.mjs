import { writeFileSync } from 'node:fs';
import { Resvg } from '@resvg/resvg-js';

const paper = '#f3f0e8';
const ink = '#16150f';
const accent = '#e4472c';
const font = "Geist, Inter, 'Segoe UI', Helvetica, Arial, sans-serif";
const mono = "'Geist Mono', Consolas, 'Courier New', monospace";

const og = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
  <rect width="1200" height="630" fill="${paper}"/>
  <g transform="translate(80 80)">
    <rect width="44" height="44" rx="11" fill="${ink}"/>
    <circle cx="22" cy="22" r="9" fill="${accent}"/>
    <text x="64" y="32" font-family="${font}" font-size="30" font-weight="700" fill="${ink}" letter-spacing="-0.8">everything<tspan fill="#8a877f" font-weight="400">/</tspan>kit</text>
  </g>
  <text font-family="${font}" font-weight="700" font-size="92" letter-spacing="-4" fill="${ink}">
    <tspan x="76" y="300">Everyday tools that</tspan>
    <tspan x="76" y="396">run in your browser<tspan fill="${accent}">.</tspan></tspan>
  </text>
  <line x1="80" y1="478" x2="1120" y2="478" stroke="${ink}" stroke-width="2"/>
  <g font-family="${mono}" font-size="24" fill="#5f5d56">
    <text x="80" y="536">PDF · IMAGES · TEXT · CODE · MATHS</text>
    <text x="1120" y="536" text-anchor="end">0 UPLOADS · 0 ACCOUNTS</text>
  </g>
</svg>`;

const icon = (size, pad) => `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 32 32">
  <rect width="32" height="32" rx="${pad ? 0 : 8}" fill="${ink}"/>
  <circle cx="16" cy="16" r="${pad ? 5.5 : 6.5}" fill="${accent}"/>
</svg>`;

const render = (svg, file) => {
  const png = new Resvg(svg, { font: { loadSystemFonts: true, defaultFontFamily: 'Inter' } }).render().asPng();
  writeFileSync(file, png);
  console.log(file, png.length);
};

render(og, 'public/og.png');
render(icon(180, true), 'public/apple-touch-icon.png');
render(icon(192, false), 'public/icon-192.png');
render(icon(512, false), 'public/icon-512.png');
