import { useEffect, useState } from 'react';
import { api, toast } from '../../api.js';
import { Icon, fmtDate } from '../../components/ui.jsx';

export default function Emails() {
  const [list, setList] = useState(null);
  const [st, setSt] = useState(null);
  const [busy, setBusy] = useState(false);
  const [q, setQ] = useState('');
  const load = () => api('/admin/emails').then(setList).catch(() => setList([]));
  useEffect(() => { load(); api('/admin/emails/status').then(setSt).catch(() => {}); }, []);
  const test = async () => {
    setBusy(true);
    try {
      const d = await api('/admin/emails/test', { method: 'POST' });
      toast(d.status === 'sent' ? `Test email sent to ${d.to}. Check the inbox (and spam).` : d.status === 'logged' ? 'Email is not set up: nothing was sent.' : `FAILED: ${d.error}`);
      load();
    } catch (e) {
      toast(e.message);
    }
    setBusy(false);
  };
  const needle = q.trim().toLowerCase();
  const shown = list?.filter((m) => !needle || [m.subject, m.to, m.kind, m.status].some((v) => String(v || '').toLowerCase().includes(needle)));
  const how = { resend: 'Resend (over HTTPS)', brevo: 'Brevo (over HTTPS)', smtp: 'SMTP (Gmail or similar)', log: 'Not set up (emails are only logged)' };
  const pill = { sent: 'ok', logged: 'warn', failed: 'bad' };
  return (
    <div className="band">
      <div className="wrap card">
        <div className="row" style={{ marginBottom: 8 }}>
          <h2 className="sp" style={{ margin: 0 }}><Icon name="mail" />Emails sent by the portal</h2>
          {st && <span className={`pill ${st.method === 'log' ? 'warn' : 'info'}`}>Sending with: {how[st.method]}</span>}
          <button className="btn sm" onClick={test} disabled={busy}><Icon name="send" />{busy ? 'Sending…' : 'Send me a test email'}</button>
        </div>
        <p className="mut" style={{ fontSize: 14 }}>Login details, test invites, interviewer assignments and submission alerts go out automatically. “Logged” means no SMTP server is set, so the email was printed in the server console instead.</p>
        <input type="search" aria-label="Search emails" placeholder="Search by subject, recipient or type" value={q} onChange={(e) => setQ(e.target.value)} style={{ marginBottom: 12 }} />
        {!list && <p className="mut">Loading…</p>}
        {list?.length === 0 && <p className="mut">No emails yet.</p>}
        {list?.length > 0 && !shown.length && <p className="mut">No emails match your search.</p>}
        {shown?.map((m, i) => (
          <details className="ans" key={m._id}>
            <summary className="row" style={{ cursor: 'pointer' }}>
              <b className="mut">{i + 1}.</b>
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
