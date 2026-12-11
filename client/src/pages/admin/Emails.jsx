import { useEffect, useState } from 'react';
import { api } from '../../api.js';
import { fmtDate } from '../../components/ui.jsx';

export default function Emails() {
  const [list, setList] = useState(null);
  useEffect(() => { api('/admin/emails').then(setList).catch(() => setList([])); }, []);
  const pill = { sent: 'ok', logged: 'warn', failed: 'bad' };
  return (
    <div className="band">
      <div className="wrap card">
        <h2>Emails sent by the portal</h2>
        <p className="mut" style={{ fontSize: 14 }}>Login details, test invites, interviewer assignments and submission alerts go out automatically. “Logged” means no SMTP server is set, so the email was printed in the server console instead.</p>
        {!list && <p className="mut">Loading…</p>}
        {list?.length === 0 && <p className="mut">No emails yet.</p>}
        {list?.map((m) => (
          <details className="ans" key={m._id}>
            <summary className="row" style={{ cursor: 'pointer' }}>
              <span className="pill">{m.kind}</span>
              <span className={`pill ${pill[m.status]}`}>{m.status}</span>
              <b>{m.subject}</b>
              <span className="sp" />
              <small>{m.to} · {fmtDate(m.createdAt)}</small>
            </summary>
            {m.error && <p className="err">{m.error}</p>}
            <pre style={{ whiteSpace: 'pre-wrap', font: '14px/1.5 Geist, system-ui', margin: '10px 0 0' }}>
              {/* Hide temporary passwords in the log */}
              {String(m.text || '').replace(/(Temporary password: )\S+/, '$1••••••••')}
            </pre>
          </details>
        ))}
      </div>
    </div>
  );
}
