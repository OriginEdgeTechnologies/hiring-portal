import { useRef, useState } from 'react';
import { api, toast } from '../../api.js';
import { useAuth } from '../../auth.jsx';
import { Icon } from '../../components/ui.jsx';

const MAX = 2 * 1024 * 1024;

const toBase64 = (file) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(',')[1] || '');
    reader.onerror = () => reject(new Error('Could not read the file'));
    reader.readAsDataURL(file);
  });

// The first screen a candidate sees. Their tests appear after the resume is submitted.
export default function ResumeUpload() {
  const { refresh } = useAuth();
  const [file, setFile] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [over, setOver] = useState(false);
  const input = useRef(null);

  const choose = (f) => {
    setFile(f || null);
    setError(f && !/\.(pdf|docx?)$/i.test(f.name) ? 'Choose a PDF or Word file (.pdf, .doc, .docx)' : f && f.size > MAX ? 'The file is too large. The limit is 2 MB.' : '');
  };

  const submit = async (e) => {
    e.preventDefault();
    if (!file || error || busy) return;
    setBusy(true);
    try {
      await api('/exam/resume', { method: 'POST', body: { filename: file.name, data: await toBase64(file) } });
      toast('Resume submitted');
      await refresh();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="band cand">
      <div className="wrap" style={{ maxWidth: 820 }}>
        <h1 className="pg">Upload your resume</h1>
        <p className="pgsub">Submit your latest resume to continue to your assessment.</p>
        <form className="card" onSubmit={submit}>
          <div
            className={`drop ${over ? 'over' : ''}`}
            onDragOver={(e) => { e.preventDefault(); setOver(true); }}
            onDragLeave={() => setOver(false)}
            onDrop={(e) => { e.preventDefault(); setOver(false); choose(e.dataTransfer.files[0]); }}
          >
            <Icon name="file" />
            {file ? <b className="fname">{file.name}</b> : <b>Drag and drop your resume here</b>}
            <button type="button" className="linkbtn" onClick={() => input.current.click()}>{file ? 'Choose another file' : 'Browse files'}</button>
            <small>PDF or Word · Maximum 2 MB</small>
            <input ref={input} type="file" accept=".pdf,.doc,.docx" hidden onChange={(e) => choose(e.target.files[0])} />
          </div>
          {error && <p role="alert" className="err" style={{ marginTop: 10 }}>{error}</p>}
          <div className="row" style={{ justifyContent: 'flex-end', marginTop: 16 }}>
            <button className="btn pri big" disabled={!file || !!error || busy}>{busy ? 'Uploading…' : 'Upload & Continue'}</button>
          </div>
        </form>
      </div>
    </div>
  );
}
