import { useMemo, useState, type ChangeEvent } from 'react';
import QRCode from 'qrcode';
import { Check, CopyButton, Field, Notice, Range, Segmented, downloadBlob } from '../../components/ui';
import { canvasToBlob } from '../../lib/files';
import {
  contrastRatio,
  emailPayload,
  isDarker,
  phonePayload,
  qrCanvas,
  qrSvg,
  smsPayload,
  vcardPayload,
  wifiPayload,
  type Contact,
  type WifiAuth,
} from '../../lib/util-qr';
import '../../styles/util.css';

type Kind = 'text' | 'wifi' | 'email' | 'phone' | 'sms' | 'contact';
type Level = 'L' | 'M' | 'Q' | 'H';

const KINDS: { value: Kind; label: string }[] = [
  { value: 'text', label: 'URL / Text' },
  { value: 'wifi', label: 'Wi-Fi' },
  { value: 'email', label: 'Email' },
  { value: 'phone', label: 'Phone' },
  { value: 'sms', label: 'SMS' },
  { value: 'contact', label: 'Contact' },
];

const LEVEL_HINT: Record<Level, string> = {
  L: 'Low: about 7% can be damaged. Smallest code.',
  M: 'Medium: about 15% can be damaged. A good default.',
  Q: 'Quartile: about 25% can be damaged.',
  H: 'High: about 30% can be damaged. Use if you print a logo over it.',
};

const DEFAULT_DARK = '#000000';
const DEFAULT_LIGHT = '#ffffff';

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);

export default function QrCodeGenerator() {
  const [kind, setKind] = useState<Kind>('text');
  const [text, setText] = useState('https://');
  const [ssid, setSsid] = useState('');
  const [wifiPass, setWifiPass] = useState('');
  const [auth, setAuth] = useState<WifiAuth>('WPA');
  const [hidden, setHidden] = useState(false);
  const [mailTo, setMailTo] = useState('');
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [phone, setPhone] = useState('');
  const [sms, setSms] = useState('');
  const [contact, setContact] = useState<Contact>({ first: '', last: '', phone: '', email: '', org: '', url: '' });
  const [level, setLevel] = useState<Level>('M');
  const [size, setSize] = useState(512);
  const [margin, setMargin] = useState(4);
  const [dark, setDark] = useState(DEFAULT_DARK);
  const [light, setLight] = useState(DEFAULT_LIGHT);
  const [error, setError] = useState('');

  const payload = useMemo(() => {
    switch (kind) {
      case 'text':
        return text.trim() === 'https://' ? '' : text;
      case 'wifi':
        return ssid ? wifiPayload(ssid, wifiPass, auth, hidden) : '';
      case 'email':
        return mailTo.trim() ? emailPayload(mailTo, subject, body) : '';
      case 'phone':
        return phone.trim() ? phonePayload(phone) : '';
      case 'sms':
        return phone.trim() ? smsPayload(phone, sms) : '';
      case 'contact':
        return Object.values(contact).some((v) => v.trim()) ? vcardPayload(contact) : '';
    }
  }, [kind, text, ssid, wifiPass, auth, hidden, mailTo, subject, body, phone, sms, contact]);

  const code = useMemo(() => {
    if (!payload) return { qr: null, err: '' };
    try {
      return { qr: QRCode.create(payload, { errorCorrectionLevel: level }), err: '' };
    } catch {
      return { qr: null, err: 'Too much content for one QR code. Shorten it, or pick a lower error correction level.' };
    }
  }, [payload, level]);

  const svg = useMemo(() => (code.qr ? qrSvg(code.qr.modules, margin, size, dark, light) : ''), [code, margin, size, dark, light]);
  const svgUrl = svg ? `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}` : '';

  const ratio = contrastRatio(dark, light);
  const inverted = !isDarker(dark, light);
  const modules = code.qr ? code.qr.modules.size + margin * 2 : 0;
  const tooSmall = code.qr ? size < modules * 2 : false;

  const name = (() => {
    const base = kind === 'wifi' ? slug(ssid) : kind === 'contact' ? slug(`${contact.first} ${contact.last}`) : '';
    return `qr-${kind === 'text' ? 'code' : kind}${base ? `-${base}` : ''}`;
  })();

  const savePng = async () => {
    if (!code.qr) return;
    try {
      const canvas = qrCanvas(code.qr.modules, margin, size, dark, light);
      downloadBlob(await canvasToBlob(canvas, 'image/png'), `${name}.png`);
      setError('');
    } catch {
      setError('Could not make the PNG. Try a smaller size.');
    }
  };

  const saveSvg = () => svg && downloadBlob(new Blob([svg], { type: 'image/svg+xml' }), `${name}.svg`);

  const setC = (k: keyof Contact) => (e: ChangeEvent<HTMLInputElement>) => setContact({ ...contact, [k]: e.target.value });

  return (
    <div className="qr-wrap">
      <div className="stack">
        <Segmented label="Content type" value={kind} options={KINDS} onChange={setKind} />

        {kind === 'text' && (
          <Field label="Link or text" hint="Start links with https:// so phones open them as links.">
            <textarea className="textarea" rows={4} style={{ minHeight: 110 }} value={text} onChange={(e) => setText(e.target.value)} autoFocus />
          </Field>
        )}

        {kind === 'wifi' && (
          <>
            <div className="row">
              <Field label="Network name (SSID)">
                <input className="input" value={ssid} onChange={(e) => setSsid(e.target.value)} autoComplete="off" />
              </Field>
              <Field label="Password">
                <input className="input" value={wifiPass} onChange={(e) => setWifiPass(e.target.value)} disabled={auth === 'nopass'} autoComplete="off" spellCheck={false} />
              </Field>
            </div>
            <div className="row" style={{ alignItems: 'center' }}>
              <Segmented label="Security" value={auth} options={[{ value: 'WPA', label: 'WPA / WPA2 / WPA3' }, { value: 'WEP', label: 'WEP' }, { value: 'nopass', label: 'None' }]} onChange={setAuth} />
              <Check checked={hidden} onChange={setHidden}>Hidden network</Check>
            </div>
          </>
        )}

        {kind === 'email' && (
          <>
            <Field label="To">
              <input className="input" type="email" value={mailTo} onChange={(e) => setMailTo(e.target.value)} placeholder="name@example.com" />
            </Field>
            <Field label="Subject">
              <input className="input" value={subject} onChange={(e) => setSubject(e.target.value)} />
            </Field>
            <Field label="Message">
              <textarea className="textarea" rows={4} style={{ minHeight: 110 }} value={body} onChange={(e) => setBody(e.target.value)} />
            </Field>
          </>
        )}

        {(kind === 'phone' || kind === 'sms') && (
          <Field label="Phone number" hint="Include the country code, like +44 20 7946 0000.">
            <input className="input" type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} />
          </Field>
        )}
        {kind === 'sms' && (
          <Field label="Message">
            <textarea className="textarea" rows={3} style={{ minHeight: 90 }} value={sms} onChange={(e) => setSms(e.target.value)} />
          </Field>
        )}

        {kind === 'contact' && (
          <>
            <div className="row">
              <Field label="First name"><input className="input" value={contact.first} onChange={setC('first')} /></Field>
              <Field label="Last name"><input className="input" value={contact.last} onChange={setC('last')} /></Field>
            </div>
            <div className="row">
              <Field label="Phone"><input className="input" type="tel" value={contact.phone} onChange={setC('phone')} /></Field>
              <Field label="Email"><input className="input" type="email" value={contact.email} onChange={setC('email')} /></Field>
            </div>
            <div className="row">
              <Field label="Company"><input className="input" value={contact.org} onChange={setC('org')} /></Field>
              <Field label="Website"><input className="input" type="url" value={contact.url} onChange={setC('url')} placeholder="https://" /></Field>
            </div>
          </>
        )}

        <div className="field">
          <span>Error correction</span>
          <Segmented label="Error correction" value={level} options={['L', 'M', 'Q', 'H'] as const} onChange={setLevel} />
          <small>{LEVEL_HINT[level]}</small>
        </div>
        <div className="cols">
          <Range label="Size" value={size} min={128} max={2048} step={32} suffix=" px" onChange={setSize} />
          <Range label="Margin" value={margin} min={0} max={10} suffix=" modules" onChange={setMargin} />
        </div>
        <div className="row" style={{ alignItems: 'center' }}>
          <Field label="Foreground">
            <span className="row" style={{ gap: 8, alignItems: 'center' }}>
              <input className="input" type="color" value={dark} onChange={(e) => setDark(e.target.value)} aria-label="Foreground colour" />
              <span className="mono small">{dark}</span>
            </span>
          </Field>
          <Field label="Background">
            <span className="row" style={{ gap: 8, alignItems: 'center' }}>
              <input className="input" type="color" value={light} onChange={(e) => setLight(e.target.value)} aria-label="Background colour" />
              <span className="mono small">{light}</span>
            </span>
          </Field>
          <button type="button" className="linkish" onClick={() => { setDark(light); setLight(dark); }}>Swap</button>
          <button type="button" className="linkish" disabled={dark === DEFAULT_DARK && light === DEFAULT_LIGHT} onClick={() => { setDark(DEFAULT_DARK); setLight(DEFAULT_LIGHT); }}>Black on white</button>
        </div>
      </div>

      <div className="qr-preview">
        <div className="preview plain">
          {svgUrl ? <img src={svgUrl} alt="QR code preview" /> : <p className="muted small">{code.err ? 'No code' : 'Fill in the details to make a code.'}</p>}
        </div>
        {code.err && <Notice tone="error">{code.err}</Notice>}
        {payload && ratio < 3 && <Notice tone="error">The two colours are too close in brightness. Phones may not scan this code.</Notice>}
        {payload && ratio >= 3 && inverted && <Notice>The code is lighter than its background. Some scanners cannot read light-on-dark codes.</Notice>}
        {payload && margin < 2 && <Notice>A margin under 2 modules can stop some scanners. 4 is the standard.</Notice>}
        {tooSmall && <Notice>This much content needs a larger size to stay sharp.</Notice>}
        {code.qr && (
          <p className="small muted mono">
            Version {code.qr.version} · {code.qr.modules.size} × {code.qr.modules.size} modules · {size} × {size} px
          </p>
        )}
        <div className="actions">
          <button type="button" className="btn" disabled={!code.qr} onClick={savePng}>Download PNG</button>
          <button type="button" className="btn ghost" disabled={!code.qr} onClick={saveSvg}>Download SVG</button>
          <CopyButton text={payload} label="Copy encoded text" />
        </div>
        {error && <p className="error">{error}</p>}
        {payload && kind !== 'text' && <pre className="code-view small">{payload}</pre>}
      </div>
    </div>
  );
}
