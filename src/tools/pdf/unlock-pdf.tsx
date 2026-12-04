import { useEffect, useState } from 'react';
import { Actions, Busy, Check, Dropzone, Field, Notice, downloadBlob, formatBytes } from '../../components/ui';
import { baseName } from '../../lib/files';
import { pdfBlob } from '../../lib/pdf';

type Stage = 'checking' | 'needs-password' | 'done' | 'not-encrypted' | 'error';

export default function UnlockPdf() {
  const [file, setFile] = useState<File | null>(null);
  const [stage, setStage] = useState<Stage>('checking');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [out, setOut] = useState<Blob | null>(null);
  const [error, setError] = useState('');
  const [restrictionsOnly, setRestrictionsOnly] = useState(false);

  const attempt = async (f: File, pw?: string) => {
    setBusy(true);
    setError('');
    try {
      const { unlockPdf, QpdfError } = await import('../../lib/qpdf');
      try {
        const res = await unlockPdf(new Uint8Array(await f.arrayBuffer()), pw);
        if (!res.wasEncrypted) return setStage('not-encrypted');
        setOut(pdfBlob(res.bytes));
        setRestrictionsOnly(!pw);
        setStage('done');
      } catch (e) {
        const kind = e instanceof QpdfError ? e.kind : 'failed';
        if (kind === 'password') {
          setStage('needs-password');
          if (pw !== undefined) setError('Wrong password. Check it and try again.');
        } else {
          setStage('error');
          setError(kind === 'invalid' ? 'This file could not be read as a PDF. It may be damaged.' : kind === 'load' ? 'The decryption engine could not start in this browser.' : 'Could not unlock this PDF.');
        }
      }
    } catch {
      setStage('error');
      setError('The decryption engine could not start in this browser.');
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    if (!file) return;
    setStage('checking');
    setOut(null);
    setPassword('');
    attempt(file);
  }, [file]);

  if (!file) return <Dropzone accept="application/pdf,.pdf" label="Drop a locked PDF here, or click to choose" hint="You need the password that opens it" onFiles={(f) => setFile(f[0])} />;

  const reset = () => {
    setFile(null);
    setOut(null);
    setError('');
  };

  return (
    <div className="stack">
      <p className="small muted">
        {file.name} · {formatBytes(file.size)}
      </p>

      {stage === 'checking' && <Busy>Checking the PDF…</Busy>}

      {stage === 'needs-password' && (
        <form
          className="stack tight"
          onSubmit={(e) => {
            e.preventDefault();
            if (password) attempt(file, password);
          }}
        >
          <Field label="Password" hint="The password you use to open this PDF.">
            <input className="input" type={show ? 'text' : 'password'} autoComplete="off" autoFocus value={password} onChange={(e) => setPassword(e.target.value)} />
          </Field>
          <Check checked={show} onChange={setShow}>
            Show password
          </Check>
          <Actions>
            <button type="submit" className="btn" disabled={busy || !password}>
              Unlock PDF
            </button>
            {busy && <Busy>Decrypting…</Busy>}
          </Actions>
        </form>
      )}

      {stage === 'not-encrypted' && <Notice>This PDF has no password or restrictions. There is nothing to remove.</Notice>}

      {stage === 'done' && out && (
        <>
          <Notice>{restrictionsOnly ? 'This PDF had no open password, only restrictions on printing, copying or editing. They have been removed.' : 'The password has been removed. The new PDF opens without one.'}</Notice>
          <Actions>
            <button className="btn" onClick={() => downloadBlob(out, `${baseName(file.name)}-unlocked.pdf`)}>
              Download unlocked PDF
            </button>
            <span className="small muted">{formatBytes(out.size)}</span>
          </Actions>
        </>
      )}

      {error && <Notice tone="error">{error}</Notice>}

      <Actions>
        <button className="btn ghost" disabled={busy} onClick={reset}>
          Choose another file
        </button>
      </Actions>
    </div>
  );
}
