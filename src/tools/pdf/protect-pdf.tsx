import { useEffect, useState } from 'react';
import { Actions, Busy, Check, Dropzone, Field, Notice, Stat, Stats, downloadBlob, formatBytes } from '../../components/ui';
import { baseName } from '../../lib/files';
import { pdfBlob } from '../../lib/pdf';

const messages = {
  password: 'This PDF already has a password. Unlock it first.',
  invalid: 'This file could not be read as a PDF. It may be damaged.',
  load: 'The encryption engine could not start in this browser.',
  failed: 'Could not protect this PDF.',
};

export default function ProtectPdf() {
  const [file, setFile] = useState<File | null>(null);
  const [user, setUser] = useState('');
  const [confirm, setConfirm] = useState('');
  const [owner, setOwner] = useState('');
  const [show, setShow] = useState(false);
  const [allowPrint, setAllowPrint] = useState(true);
  const [allowCopy, setAllowCopy] = useState(true);
  const [allowEdit, setAllowEdit] = useState(true);
  const [busy, setBusy] = useState(false);
  const [out, setOut] = useState<Blob | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    setOut(null);
    setError('');
  }, [file, user, confirm, owner, allowPrint, allowCopy, allowEdit]);

  const mismatch = !show && confirm !== '' && confirm !== user;
  const ready = user !== '' && (show || confirm === user);

  const protect = async () => {
    if (!file || !ready) return;
    setBusy(true);
    setError('');
    try {
      const { protectPdf, QpdfError } = await import('../../lib/qpdf');
      try {
        const bytes = await protectPdf(new Uint8Array(await file.arrayBuffer()), { userPassword: user, ownerPassword: owner, allowPrint, allowCopy, allowEdit });
        setOut(pdfBlob(bytes));
      } catch (e) {
        setError(e instanceof QpdfError ? messages[e.kind] : messages.failed);
      }
    } catch {
      setError(messages.load);
    } finally {
      setBusy(false);
    }
  };

  const reset = () => {
    setFile(null);
    setUser('');
    setConfirm('');
    setOwner('');
  };

  if (!file) return <Dropzone accept="application/pdf,.pdf" label="Drop a PDF here, or click to choose" hint="The PDF is encrypted on this device" onFiles={(f) => setFile(f[0])} />;

  const type = show ? 'text' : 'password';
  const restricted = !allowPrint || !allowCopy || !allowEdit;

  return (
    <form
      className="stack"
      onSubmit={(e) => {
        e.preventDefault();
        protect();
      }}
    >
      <p className="small muted">
        {file.name} · {formatBytes(file.size)}
      </p>
      <div className="cols">
        <Field label="Password to open" hint="Needed by anyone who opens the PDF.">
          <input className="input" type={type} autoComplete="new-password" value={user} onChange={(e) => setUser(e.target.value)} />
        </Field>
        {!show && (
          <Field label="Repeat password" hint={mismatch ? 'The passwords do not match.' : undefined}>
            <input className="input" type="password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
          </Field>
        )}
      </div>
      <Check checked={show} onChange={setShow}>
        Show password
      </Check>

      <Field label="Permissions">
        <div className="actions">
          <Check checked={allowPrint} onChange={setAllowPrint}>
            Allow printing
          </Check>
          <Check checked={allowCopy} onChange={setAllowCopy}>
            Allow copying text and images
          </Check>
          <Check checked={allowEdit} onChange={setAllowEdit}>
            Allow editing
          </Check>
        </div>
      </Field>

      <Field label="Owner password (optional)" hint={restricted ? 'Needed to change the permissions later. Leave empty to use a random one nobody knows.' : 'Leave empty to use a random one.'}>
        <input className="input" type={type} autoComplete="new-password" value={owner} onChange={(e) => setOwner(e.target.value)} />
      </Field>

      {restricted && <Notice>Most PDF readers respect these permissions, but some ignore them. The open password is what keeps the content private.</Notice>}

      {busy && <Busy>Encrypting…</Busy>}
      {error && <Notice tone="error">{error}</Notice>}
      {out && (
        <Stats>
          <Stat label="Encryption" value="AES-256" />
          <Stat label="Size" value={formatBytes(out.size)} />
        </Stats>
      )}

      <Actions>
        {out ? (
          <button type="button" className="btn" onClick={() => downloadBlob(out, `${baseName(file.name)}-protected.pdf`)}>
            Download protected PDF
          </button>
        ) : (
          <button type="submit" className="btn" disabled={busy || !ready}>
            Protect PDF
          </button>
        )}
        <button type="button" className="btn ghost" disabled={busy} onClick={reset}>
          Choose another file
        </button>
      </Actions>
      {out && <p className="small muted">Keep the password safe. There is no way to recover it.</p>}
    </form>
  );
}
