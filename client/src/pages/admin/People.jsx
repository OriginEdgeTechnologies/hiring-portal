import { useEffect, useState } from 'react';
import { api, toast, apiDownload } from '../../api.js';
import { useAuth, ROLE_LABEL, JOB_ROLES } from '../../auth.jsx';
import { Icon, Modal } from '../../components/ui.jsx';
import CsvImport from '../../components/CsvImport.jsx';

const mailMsg = (to, email) =>
  !email ? '' : email.status === 'failed' ? `Email to ${to} FAILED: ${email.error}. Check the SMTP settings, then use Resend login.` : email.status === 'logged' ? `No SMTP configured: the email to ${to} was printed in the server console.` : `Login details emailed to ${to}.`;

export default function People() {
  const { user: me } = useAuth();
  const [users, setUsers] = useState([]);
  const blank = { name: '', email: '', phone: '', role: 'candidate', jobRole: 'Backend Developer', tech: '' };
  const [f, setF] = useState(blank);
  const [err, setErr] = useState('');
  const [edit, setEdit] = useState(null); // person being edited
  const load = () => api('/admin/users').then(setUsers);
  useEffect(() => { load(); }, []);
  const add = async (e) => {
    e.preventDefault();
    setErr('');
    try {
      const d = await api('/admin/users', { method: 'POST', body: f });
      toast(`${d.user.name} added. No email was sent. Login details go out with the test invite.`);
      setF({ ...blank, role: f.role, jobRole: f.jobRole });
      load();
    } catch (e2) {
      setErr(e2.message);
    }
  };
  const [resending, setResending] = useState(null);
  const resend = async (u) => {
    if (resending) return;
    setResending(u._id);
    toast(`Sending login details to ${u.email}…`);
    try {
      const d = await api(`/admin/users/${u._id}/resend`, { method: 'POST' });
      toast(mailMsg(u.email, d.email));
    } catch (e2) {
      toast(e2.message);
    }
    setResending(null);
  };
  const saveEdit = async (e) => {
    e.preventDefault();
    try {
      const body = { name: edit.name, jobRole: edit.jobRole, tech: edit.tech };
      if (edit.phone !== (edit.orig.phone || '')) body.phone = edit.phone; // changing the phone also changes the password
      await api(`/admin/users/${edit.orig._id}`, { method: 'PATCH', body });
      toast(body.phone ? 'Saved. The new phone number is now their password.' : 'Saved.');
      setEdit(null);
      load();
    } catch (e2) {
      toast(e2.message);
    }
  };
  const toggle = async (u) => {
    await api(`/admin/users/${u._id}`, { method: 'PATCH', body: { active: !u.active } });
    load();
  };
  return (
    <div className="band">
      <div className="wrap split">
        <div className="card">
          <h2><Icon name="people" />People</h2>
          <div className="scroll">
          <table className="t">
            <thead><tr><th>Person</th><th>Role &amp; status</th><th>Actions</th></tr></thead>
            <tbody>
              {users.map((u) => (
                <tr key={u._id}>
                  <td className="person">
                    <b>{u.name}</b>
                    <small>{u.email}</small>
                    {u.phone && <small><Icon name="phone" /> {u.phone}</small>}
                    {(u.jobRole || u.tech) && <small><Icon name="briefcase" /> {[u.jobRole, u.tech].filter(Boolean).join(' · ')}</small>}
                  </td>
                  <td>
                    <div className="acts">
                      <span className="pill info">{ROLE_LABEL[u.role]}</span>
                      {!u.active ? <span className="pill bad">Disabled</span> : u.role !== 'candidate' && u.mustChangePassword ? <span className="pill warn">Not signed in yet</span> : <span className="pill ok">Active</span>}
                    </div>
                  </td>
                  <td>
                    {String(u._id) !== String(me.id) && (
                      <div className="acts">
                        {u.resumeAt && <button className="btn sm" onClick={() => apiDownload(`/admin/users/${u._id}/resume`, 'resume').catch((e) => toast(e.message))}><Icon name="upload" />Resume</button>}
                        <button className="btn sm" disabled={!!resending} onClick={() => resend(u)}><Icon name="mail" />{resending === u._id ? 'Sending…' : 'Resend login'}</button>
                        <button className="btn sm" onClick={() => setEdit({ orig: u, name: u.name, phone: u.phone || '', jobRole: u.jobRole || '', tech: u.tech || '' })}><Icon name="user" />Edit</button>
                        <button className="btn sm" onClick={() => toggle(u)}>{u.active ? 'Disable' : 'Enable'}</button>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>
        </div>
        <div style={{ display: 'grid', gap: 16 }}>
          <div className="card">
            <h2><Icon name="plus" />Add a person</h2>
            <form onSubmit={add}>
              <div className="field"><label htmlFor="un">Full name</label><input id="un" required value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></div>
              <div className="g3">
                <div className="field"><label htmlFor="ue">Email (their sign-in ID)</label><input id="ue" type="email" required value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></div>
                <div className="field"><label htmlFor="up">Phone (their password)</label><input id="up" type="tel" required minLength={7} inputMode="tel" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} placeholder="e.g. 9876543210" /></div>
              </div>
              <div className="field">
                <label htmlFor="ur">Account type</label>
                <select id="ur" value={f.role} onChange={(e) => setF({ ...f, role: e.target.value })}>
                  <option value="candidate">Candidate</option>
                  <option value="interviewer">Interviewer</option>
                  <option value="admin">Company admin</option>
                </select>
              </div>
              {f.role !== 'admin' && (
                <div className="g3">
                  <div className="field">
                    <label htmlFor="uj">Job role{f.role === 'candidate' ? '' : ' (optional)'}</label>
                    <select id="uj" value={f.jobRole} onChange={(e) => setF({ ...f, jobRole: e.target.value, tech: '' })}>
                      {JOB_ROLES.map((r) => <option key={r}>{r}</option>)}
                    </select>
                  </div>
                </div>
              )}
              {err && <p className="err">{err}</p>}
              <button className="btn pri" style={{ marginTop: 8 }}><Icon name="plus" />Add person</button>
            </form>
          </div>
          <CsvImport
            title="Import candidates from CSV"
            hint="Columns: name, email, phone (their password), jobrole, technology, role (optional, defaults to candidate). Existing emails are skipped."
            sampleName="candidates-sample.csv"
            sampleText={'name,email,phone,jobrole,technology,role\nAsha Verma,asha@example.com,9876543210,Backend Developer,Node.js,candidate\nRavi Shah,ravi@example.com,9123456780,Frontend,React,candidate\n'}
            onImport={async (rows) => {
              const d = await api('/admin/users/bulk', { method: 'POST', body: { rows } });
              load();
              return d;
            }}
          >
          </CsvImport>
        </div>
      </div>
      {edit && (
        <Modal onClose={() => setEdit(null)}>
          <h2>Edit {edit.orig.name}</h2>
          <form onSubmit={saveEdit}>
            <div className="field"><label htmlFor="en">Full name</label><input id="en" required value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} /></div>
            <div className="field"><label htmlFor="ep">Phone (their password)</label><input id="ep" type="tel" inputMode="tel" value={edit.phone} onChange={(e) => setEdit({ ...edit, phone: e.target.value })} placeholder="e.g. 9876543210" /></div>
            {edit.orig.role !== 'admin' && (
              <div className="g3">
                <div className="field">
                  <label htmlFor="ej">Job role</label>
                  <select id="ej" value={edit.jobRole} onChange={(e) => setEdit({ ...edit, jobRole: e.target.value })}>
                    <option value="">Not set</option>
                    {JOB_ROLES.map((r) => <option key={r}>{r}</option>)}
                  </select>
                </div>
              </div>
            )}
            <div className="row"><button className="btn pri">Save</button><button type="button" className="btn" onClick={() => setEdit(null)}>Cancel</button></div>
          </form>
        </Modal>
      )}
    </div>
  );
}
