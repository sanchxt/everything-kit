import { useEffect, useMemo, useState } from 'react';
import { Actions, Check, Dropzone, Field, Notice, Output, Range, Segmented, downloadBlob } from '../../components/ui';
import { makeCanvas } from '../../lib/files';
import { encode, scaleImage, sizeOf, zipBlobs, type Pic } from '../../lib/image-kit';
import { useDecoded } from '../../lib/image-ui';
import '../../styles/image.css';

type Mode = 'image' | 'letter';
type Fit = 'contain' | 'cover';
type Icon = { size: number; name: string; blob: Blob };

const SIZES = [
  { size: 16, name: 'favicon-16.png' },
  { size: 32, name: 'favicon-32.png' },
  { size: 48, name: 'favicon-48.png' },
  { size: 180, name: 'apple-touch-icon.png' },
  { size: 192, name: 'icon-192.png' },
  { size: 512, name: 'icon-512.png' },
];

const fonts = {
  sans: "'Geist Variable', system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif",
  serif: "Georgia, 'Times New Roman', serif",
  mono: "'Geist Mono Variable', ui-monospace, Consolas, monospace",
};
type FontId = keyof typeof fonts;

type Design = {
  mode: Mode;
  img: Pic | null;
  fit: Fit;
  pad: number;
  radius: number;
  transparent: boolean;
  bg: string;
  text: string;
  fg: string;
  font: FontId;
  bold: boolean;
};

function draw(d: Design, size: number, forceBg: boolean) {
  const { canvas, ctx } = makeCanvas(size, size);
  const r = (d.radius / 100) * (size / 2);
  ctx.beginPath();
  if (r > 0) ctx.roundRect(0, 0, size, size, r);
  else ctx.rect(0, 0, size, size);
  ctx.clip();
  if (!d.transparent || forceBg || d.mode === 'letter') {
    ctx.fillStyle = d.transparent && d.mode === 'image' ? '#ffffff' : d.bg;
    ctx.fillRect(0, 0, size, size);
  }
  if (d.mode === 'image' && d.img) {
    const inner = Math.max(1, Math.round(size * (1 - (2 * d.pad) / 100)));
    const s = sizeOf(d.img);
    if (d.fit === 'cover') {
      const side = Math.min(s.w, s.h);
      const piece = scaleImage(d.img, inner, inner, undefined, { x: (s.w - side) / 2, y: (s.h - side) / 2, w: side, h: side });
      ctx.drawImage(piece, (size - inner) / 2, (size - inner) / 2);
    } else {
      const k = Math.min(inner / s.w, inner / s.h);
      const w = Math.max(1, Math.round(s.w * k));
      const h = Math.max(1, Math.round(s.h * k));
      const piece = scaleImage(d.img, w, h);
      ctx.drawImage(piece, Math.round((size - w) / 2), Math.round((size - h) / 2));
    }
  }
  if (d.mode === 'letter' && d.text.trim()) {
    const chars = [...d.text.trim()].slice(0, 2).join('');
    const scale = [...chars].length > 1 ? 0.5 : 0.66;
    const px = size * scale * (1 - d.pad / 60);
    ctx.font = `${d.bold ? 700 : 500} ${px}px ${fonts[d.font]}`;
    ctx.fillStyle = d.fg;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    const m = ctx.measureText(chars);
    const asc = m.actualBoundingBoxAscent || px * 0.7;
    const desc = m.actualBoundingBoxDescent || 0;
    ctx.fillText(chars, size / 2, size / 2 + (asc - desc) / 2);
  }
  return canvas;
}

async function makeIco(icons: Icon[]) {
  const data = await Promise.all(icons.map(async (i) => new Uint8Array(await i.blob.arrayBuffer())));
  const head = 6 + icons.length * 16;
  const out = new Uint8Array(head + data.reduce((s, d) => s + d.length, 0));
  const v = new DataView(out.buffer);
  v.setUint16(0, 0, true);
  v.setUint16(2, 1, true);
  v.setUint16(4, icons.length, true);
  let offset = head;
  icons.forEach((icon, i) => {
    const e = 6 + i * 16;
    out[e] = icon.size >= 256 ? 0 : icon.size;
    out[e + 1] = icon.size >= 256 ? 0 : icon.size;
    v.setUint16(e + 4, 1, true);
    v.setUint16(e + 6, 32, true);
    v.setUint32(e + 8, data[i].length, true);
    v.setUint32(e + 12, offset, true);
    out.set(data[i], offset);
    offset += data[i].length;
  });
  return new Blob([out as BlobPart], { type: 'image/x-icon' });
}

export default function FaviconGenerator() {
  const [mode, setMode] = useState<Mode>('image');
  const [file, setFile] = useState<File | null>(null);
  const { img, error } = useDecoded(file);
  const [fit, setFit] = useState<Fit>('contain');
  const [pad, setPad] = useState(0);
  const [radius, setRadius] = useState(0);
  const [transparent, setTransparent] = useState(true);
  const [bg, setBg] = useState('#16150f');
  const [text, setText] = useState('E');
  const [fg, setFg] = useState('#f3f0e8');
  const [font, setFont] = useState<FontId>('sans');
  const [bold, setBold] = useState(true);
  const [siteName, setSiteName] = useState('My site');
  const [path, setPath] = useState('/');
  const [icons, setIcons] = useState<Icon[]>([]);
  const [ico, setIco] = useState<Blob | null>(null);
  const [urls, setUrls] = useState<string[]>([]);
  const [fail, setFail] = useState('');
  const [zipping, setZipping] = useState(false);

  const design: Design = useMemo(
    () => ({ mode, img, fit, pad, radius, transparent: mode === 'image' && transparent, bg, text, fg, font, bold }),
    [mode, img, fit, pad, radius, transparent, bg, text, fg, font, bold],
  );
  const ready = mode === 'letter' ? !!text.trim() : !!img;

  useEffect(() => {
    if (!ready) {
      setIcons([]);
      setIco(null);
      return;
    }
    let stale = false;
    const timer = setTimeout(async () => {
      try {
        if (design.mode === 'letter' && document.fonts) await document.fonts.load(`${design.bold ? 700 : 500} 64px ${fonts[design.font]}`, design.text).catch(() => undefined);
        const made: Icon[] = [];
        for (const s of SIZES) {
          const canvas = draw(design, s.size, s.size === 180);
          made.push({ ...s, blob: await encode(canvas, 'image/png') });
          canvas.width = 0;
        }
        const icoBlob = await makeIco(made.filter((i) => i.size <= 48));
        if (stale) return;
        setFail('');
        setIcons(made);
        setIco(icoBlob);
      } catch {
        if (!stale) setFail('The icons could not be drawn. Try a different image.');
      }
    }, 150);
    return () => {
      stale = true;
      clearTimeout(timer);
    };
  }, [design, ready]);

  useEffect(() => {
    const list = icons.map((i) => URL.createObjectURL(i.blob));
    setUrls(list);
    return () => list.forEach((u) => URL.revokeObjectURL(u));
  }, [icons]);

  const base = path.trim() ? (path.trim().endsWith('/') ? path.trim() : `${path.trim()}/`) : '/';
  const themeColour = mode === 'letter' || !transparent ? bg : '#ffffff';

  const manifest = useMemo(
    () =>
      JSON.stringify(
        {
          name: siteName,
          short_name: siteName.length > 12 ? siteName.slice(0, 12).trim() : siteName,
          icons: [
            { src: `${base}icon-192.png`, sizes: '192x192', type: 'image/png' },
            { src: `${base}icon-512.png`, sizes: '512x512', type: 'image/png' },
          ],
          theme_color: themeColour,
          background_color: themeColour,
          display: 'standalone',
        },
        null,
        2,
      ),
    [siteName, base, themeColour],
  );

  const tags = [
    `<link rel="icon" href="${base}favicon.ico" sizes="16x16 32x32 48x48">`,
    `<link rel="icon" type="image/png" sizes="32x32" href="${base}favicon-32.png">`,
    `<link rel="icon" type="image/png" sizes="16x16" href="${base}favicon-16.png">`,
    `<link rel="apple-touch-icon" sizes="180x180" href="${base}apple-touch-icon.png">`,
    `<link rel="manifest" href="${base}site.webmanifest">`,
    `<meta name="theme-color" content="${themeColour}">`,
  ].join('\n');

  const saveZip = async () => {
    if (!ico) return;
    setZipping(true);
    try {
      const zip = await zipBlobs([
        { name: 'favicon.ico', blob: ico },
        ...icons.map((i) => ({ name: i.name, blob: i.blob })),
        { name: 'site.webmanifest', blob: new Blob([manifest], { type: 'application/manifest+json' }) },
        { name: 'favicon-tags.html', blob: new Blob([tags + '\n'], { type: 'text/html' }) },
      ]);
      downloadBlob(zip, 'favicons.zip');
    } finally {
      setZipping(false);
    }
  };

  return (
    <div className="stack">
      <Segmented
        label="Source"
        value={mode}
        onChange={setMode}
        options={[
          { value: 'image', label: 'From an image' },
          { value: 'letter', label: 'From a letter' },
        ]}
      />

      {mode === 'image' && !file && <Dropzone accept="image/*" hint="A square PNG or SVG of at least 512 px works best." onFiles={(f) => setFile(f[0])} />}
      {mode === 'image' && error && <Notice tone="error">{error}</Notice>}

      {mode === 'image' && file && (
        <div className="row">
          <Field label="Shape">
            <select className="select" value={fit} onChange={(e) => setFit(e.target.value as Fit)}>
              <option value="contain">Fit whole image</option>
              <option value="cover">Crop to square</option>
            </select>
          </Field>
          <Range label="Padding" value={pad} min={0} max={30} suffix="%" onChange={setPad} />
          <Range label="Corner radius" value={radius} min={0} max={100} suffix="%" onChange={setRadius} />
        </div>
      )}
      {mode === 'image' && file && (
        <div className="row">
          <Check checked={transparent} onChange={setTransparent}>
            Transparent background
          </Check>
          {!transparent && (
            <Field label="Background">
              <input className="input" type="color" value={bg} onChange={(e) => setBg(e.target.value)} />
            </Field>
          )}
          <button className="btn ghost sm" onClick={() => setFile(null)}>
            Choose another image
          </button>
        </div>
      )}

      {mode === 'letter' && (
        <>
          <div className="row">
            <Field label="Letters" hint="One or two characters.">
              <input className="input" value={text} maxLength={4} onChange={(e) => setText(e.target.value)} />
            </Field>
            <Field label="Font">
              <select className="select" value={font} onChange={(e) => setFont(e.target.value as FontId)}>
                <option value="sans">Sans</option>
                <option value="serif">Serif</option>
                <option value="mono">Mono</option>
              </select>
            </Field>
            <Field label="Text colour">
              <input className="input" type="color" value={fg} onChange={(e) => setFg(e.target.value)} />
            </Field>
            <Field label="Background">
              <input className="input" type="color" value={bg} onChange={(e) => setBg(e.target.value)} />
            </Field>
          </div>
          <div className="row">
            <Range label="Corner radius" value={radius} min={0} max={100} suffix="%" onChange={setRadius} />
            <Range label="Padding" value={pad} min={0} max={30} suffix="%" onChange={setPad} />
            <Check checked={bold} onChange={setBold}>
              Bold
            </Check>
          </div>
        </>
      )}

      {fail && <Notice tone="error">{fail}</Notice>}

      {icons.length > 0 && (
        <>
          <div className="preview plain">
            <div className="fav-sizes">
              {icons.map((icon, i) => (
                <figure key={icon.size}>
                  {urls[i] && <img src={urls[i]} alt={`${icon.size} px icon`} width={Math.min(icon.size, 128)} height={Math.min(icon.size, 128)} />}
                  <figcaption>{icon.size}</figcaption>
                </figure>
              ))}
            </div>
          </div>
          <div className="fav-tab" aria-hidden="true">
            {urls[1] && <img src={urls[1]} alt="" />}
            <span>{siteName || 'My site'}</span>
          </div>

          <div className="row">
            <Field label="Site name" hint="Used in the web app manifest.">
              <input className="input" value={siteName} onChange={(e) => setSiteName(e.target.value)} />
            </Field>
            <Field label="Folder on your site" hint="Where you will upload the files.">
              <input className="input code" value={path} onChange={(e) => setPath(e.target.value)} />
            </Field>
          </div>

          <Actions>
            <button className="btn" disabled={!ico || zipping} onClick={saveZip}>
              {zipping ? 'Making ZIP…' : 'Download all as ZIP'}
            </button>
            <button className="btn ghost" disabled={!ico} onClick={() => ico && downloadBlob(ico, 'favicon.ico')}>
              favicon.ico
            </button>
            {icons.map((i) => (
              <button key={i.name} className="btn ghost sm" onClick={() => downloadBlob(i.blob, i.name)}>
                {i.size} px
              </button>
            ))}
          </Actions>

          <Output label="HTML for the <head>" value={tags} rows={6} filename="favicon-tags.html" mime="text/html" />
          <Output label="site.webmanifest" value={manifest} rows={12} filename="site.webmanifest" mime="application/manifest+json" />
          <p className="small muted">The ICO file holds 16, 32 and 48 px versions. The 180 px Apple icon always gets a solid background, because iOS shows transparent areas as black.</p>
        </>
      )}
    </div>
  );
}
