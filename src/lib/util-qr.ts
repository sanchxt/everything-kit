export type WifiAuth = 'WPA' | 'WEP' | 'nopass';

export interface QrMatrix {
  size: number;
  get: (row: number, col: number) => number | boolean;
}

const escWifi = (s: string) => s.replace(/([\\;,:"])/g, '\\$1');

export function wifiPayload(ssid: string, password: string, auth: WifiAuth, hidden: boolean) {
  let out = `WIFI:T:${auth};S:${escWifi(ssid)};`;
  if (auth !== 'nopass') out += `P:${escWifi(password)};`;
  if (hidden) out += 'H:true;';
  return `${out};`;
}

export function emailPayload(to: string, subject: string, body: string) {
  const q: string[] = [];
  if (subject) q.push(`subject=${encodeURIComponent(subject)}`);
  if (body) q.push(`body=${encodeURIComponent(body)}`);
  return `mailto:${to.trim()}${q.length ? `?${q.join('&')}` : ''}`;
}

export const cleanPhone = (s: string) => s.replace(/[^\d+*#]/g, '');

export const phonePayload = (phone: string) => `tel:${cleanPhone(phone)}`;

export const smsPayload = (phone: string, message: string) => `SMSTO:${cleanPhone(phone)}:${message}`;

const escCard = (s: string) => s.replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/([,;])/g, '\\$1');

export interface Contact {
  first: string;
  last: string;
  phone: string;
  email: string;
  org: string;
  url: string;
}

export function vcardPayload(c: Contact) {
  const full = [c.first, c.last].map((s) => s.trim()).filter(Boolean).join(' ');
  const lines = ['BEGIN:VCARD', 'VERSION:3.0', `N:${escCard(c.last.trim())};${escCard(c.first.trim())};;;`, `FN:${escCard(full)}`];
  if (c.org.trim()) lines.push(`ORG:${escCard(c.org.trim())}`);
  if (c.phone.trim()) lines.push(`TEL;TYPE=CELL:${c.phone.trim()}`);
  if (c.email.trim()) lines.push(`EMAIL:${c.email.trim()}`);
  if (c.url.trim()) lines.push(`URL:${c.url.trim()}`);
  lines.push('END:VCARD');
  return lines.join('\r\n');
}

function luminance(hex: string) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex);
  if (!m) return 0;
  const n = parseInt(m[1], 16);
  const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
}

export function contrastRatio(a: string, b: string) {
  const la = luminance(a);
  const lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

export const isDarker = (a: string, b: string) => luminance(a) < luminance(b);

export function qrSvg(m: QrMatrix, margin: number, px: number, dark: string, light: string) {
  const total = m.size + margin * 2;
  let d = '';
  for (let r = 0; r < m.size; r++) {
    let c = 0;
    while (c < m.size) {
      if (!m.get(r, c)) {
        c++;
        continue;
      }
      const start = c;
      while (c < m.size && m.get(r, c)) c++;
      d += `M${start + margin} ${r + margin}h${c - start}v1h${start - c}z`;
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${px}" height="${px}" viewBox="0 0 ${total} ${total}" shape-rendering="crispEdges"><rect width="${total}" height="${total}" fill="${light}"/><path d="${d}" fill="${dark}"/></svg>`;
}

export function qrCanvas(m: QrMatrix, margin: number, px: number, dark: string, light: string) {
  const total = m.size + margin * 2;
  const small = document.createElement('canvas');
  small.width = total;
  small.height = total;
  const sctx = small.getContext('2d')!;
  sctx.fillStyle = light;
  sctx.fillRect(0, 0, total, total);
  sctx.fillStyle = dark;
  for (let r = 0; r < m.size; r++) for (let c = 0; c < m.size; c++) if (m.get(r, c)) sctx.fillRect(c + margin, r + margin, 1, 1);
  const out = document.createElement('canvas');
  out.width = px;
  out.height = px;
  const ctx = out.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(small, 0, 0, px, px);
  return out;
}
