import { useEffect, useState } from 'react';
import { api, toast, apiDownload } from '../../api.js';
import { useAuth, ROLE_LABEL } from '../../auth.jsx';
import { useJobRoles, JobRolesModal } from '../../components/JobRoles.jsx';
import { Icon, Modal, Pager } from '../../components/ui.jsx';
import InviteModal from '../../components/InviteModal.jsx';
import { downloadCsv, toCsv } from '../../csv.js';

const SIZE = 15;
import CsvImport from '../../components/CsvImport.jsx';

const mailMsg = (to, email) =>
  !email ? '' : email.status === 'failed' ? `Email to ${to} FAILED: ${email.error}. Check the SMTP settings, then use Resend login.` : email.status === 'logged' ? `No SMTP configured: the email to ${to} was printed in the server console.` : `Login details emailed to ${to}.`;

export default function People() {
  const JOB_ROLES = useJobRoles();
  const { user: me } = useAuth();
  const [users, setUsers] = useState([]);
  const blank = { name: '', email: '', phone: '', role: 'candidate', jobRole: '', tech: '' };
  const [f, setF] = useState(blank);
  const [tab, setTab] = useState('candidate'); // candidates open first
  const [popup, setPopup] = useState(null); // 'add' | 'csv' | null
  const [err, setErr] = useState('');
  const [edit, setEdit] = useState(null); // person being edited
  const [q, setQ] = useState('');
  const [roleF, setRoleF] = useState('');
  const [page, setPage] = useState(1);
  const [sel, setSel] = useState([]); // ticked candidate ids
  const load = () => api('/admin/users').then(setUsers);
  useEffect(() => { load(); }, []);
  const add = async (e) => {
    e.preventDefault();
    setErr('');
    try {
      const d = await api('/admin/users', { method: 'POST', body: f });
      toast(`${d.user.name} added. No email was sent. Login details go out with the test invite.`);
      setF({ ...blank, role: f.role, jobRole: f.jobRole });
      setPopup(null);
      setTab(d.user.role === 'candidate' ? 'candidate' : 'team');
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
  const candidates = users.filter((u) => u.role === 'candidate');
  const team = users.filter((u) => u.role !== 'candidate');
  const isCand = tab === 'candidate';
  const needle = q.trim().toLowerCase();
  const list = (isCand ? candidates : team).filter((u) =>
    (!isCand || !roleF || u.jobRole === roleF) &&
    (!needle || [u.name, u.email, u.phone, u.jobRole].some((v) => String(v || '').toLowerCase().includes(needle))));
  const pages = Math.max(1, Math.ceil(list.length / SIZE));
  const pg = Math.min(page, pages);
  const pageRows = list.slice((pg - 1) * SIZE, pg * SIZE);
  const tickable = list.filter((u) => u.active);
  const allTicked = tickable.length > 0 && tickable.every((u) => sel.includes(u._id));
  const chosen = candidates.filter((u) => sel.includes(u._id) && u.active);
  const roleOpts = [...new Set(candidates.map((u) => u.jobRole).filter(Boolean))].sort();
  const withResume = list.filter((u) => u.resumeAt).length;
  const exportCsv = () => {
    const head = isCand ? ['Name', 'Email', 'Phone', 'Job role', 'Technology', 'Status', 'Resume'] : ['Name', 'Email', 'Phone', 'Type', 'Status'];
    const rows = list.map((u) => (isCand
      ? [u.name, u.email, u.phone, u.jobRole, u.tech, u.active ? 'Active' : 'Disabled', u.resumeAt ? 'Yes' : 'No']
      : [u.name, u.email, u.phone, ROLE_LABEL[u.role], u.active ? 'Active' : 'Disabled']));
    downloadCsv(`${isCand ? 'candidates' : 'team'}${isCand && roleF ? '-' + roleF.replace(/\W+/g, '_') : ''}.csv`, toCsv([head, ...rows]));
  };
  const [zipping, setZipping] = useState(false);
  const downloadResumes = async () => {
    if (zipping) return;
    setZipping(true);
    toast('Preparing the resume zip…');
    try {
      const qs = new URLSearchParams({ ...(roleF ? { role: roleF } : {}), ...(q.trim() ? { q: q.trim() } : {}) }).toString();
      await apiDownload(`/admin/resumes.zip${qs ? '?' + qs : ''}`, `resumes${roleF ? '-' + roleF.replace(/\W+/g, '_') : ''}.zip`);
    } catch (e) {
      toast(e.message);
    }
    setZipping(false);
  };
  const openAdd = () => { setF({ ...blank, role: isCand ? 'candidate' : 'interviewer' }); setErr(''); setPopup('add'); };

  return (
    <div className="band">
      <div className="wrap card">
        <div className="row" style={{ marginBottom: 14 }}>
          <h2 className="sp" style={{ margin: 0 }}><Icon name="people" />People</h2>
          {isCand && <button className="btn pri" disabled={!chosen.length} onClick={() => setPopup('invite')}><Icon name="send" />Invite selected ({chosen.length})</button>}
          <button className="btn" onClick={() => setPopup('roles')}><Icon name="tests" />Job roles</button>
          <button className="btn" onClick={() => setPopup('csv')}><Icon name="upload" />Import CSV</button>
          <button className="btn pri" onClick={openAdd}><Icon name="plus" />Add person</button>
        </div>
        <div className="seg" role="tablist">
          <button role="tab" aria-selected={isCand} className={isCand ? 'on' : ''} onClick={() => { setTab('candidate'); setPage(1); }}>Candidates <span>{candidates.length}</span></button>
          <button role="tab" aria-selected={!isCand} className={!isCand ? 'on' : ''} onClick={() => { setTab('team'); setPage(1); }}>Company team <span>{team.length}</span></button>
        </div>
        <div className="row" style={{ margin: '12px 0' }}>
          <input className="sp" type="search" aria-label="Search people" placeholder="Search by name, email, phone or job role" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} />
          {isCand && (
            <select aria-label="Filter by job role" value={roleF} onChange={(e) => { setRoleF(e.target.value); setPage(1); }} style={{ maxWidth: 220 }}>
              <option value="">All job roles</option>
              {roleOpts.map((r) => <option key={r}>{r}</option>)}
            </select>
          )}
          <button className="btn" disabled={!list.length} onClick={exportCsv} title="Download the list shown (with the filters) as a CSV file"><Icon name="file" />Download CSV ({list.length})</button>
          {isCand && <button className="btn" disabled={!withResume || zipping} onClick={downloadResumes} title="Download the resumes of the people shown (with the filters) as one zip"><Icon name="upload" />{zipping ? 'Preparing…' : `Resumes zip (${withResume})`}</button>}
        </div>
        <div className="scroll">
          <table className="t">
            <thead><tr>{isCand && <th className="idx"><input type="checkbox" aria-label="Select all candidates" checked={allTicked} onChange={() => setSel(allTicked ? [] : tickable.map((u) => u._id))} /></th>}<th className="idx">#</th><th>Person</th>{isCand ? <th>Job role</th> : <th>Type</th>}<th>Status</th><th>Actions</th></tr></thead>
            <tbody>
              {pageRows.map((u, i) => (
                <tr key={u._id}>
                  {isCand && <td className="idx"><input type="checkbox" aria-label={`Select ${u.name}`} disabled={!u.active} checked={sel.includes(u._id)} onChange={() => setSel((p) => (p.includes(u._id) ? p.filter((x) => x !== u._id) : [...p, u._id]))} /></td>}
                  <td className="idx" data-l="#">{(pg - 1) * SIZE + i + 1}</td>
                  <td className="person">
                    <b>{u.name}</b>
                    <small>{u.email}</small>
                    {u.phone && <small><Icon name="phone" /> {u.phone}</small>}
                  </td>
                  <td>{isCand ? (u.jobRole || <span className="mut">Not set</span>) : <span className="pill info">{ROLE_LABEL[u.role]}</span>}</td>
                  <td>
                    {!u.active ? <span className="pill bad">Disabled</span> : u.role !== 'candidate' && u.mustChangePassword ? <span className="pill warn">Not signed in yet</span> : <span className="pill ok">Active</span>}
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
              {!list.length && <tr><td colSpan={6} className="mut">{needle || roleF ? 'No one matches your search.' : isCand ? 'No candidates yet. Click Add person or Import CSV.' : 'No company team members yet.'}</td></tr>}
            </tbody>
          </table>
        </div>
        <Pager page={pg} total={list.length} size={SIZE} onPage={setPage} />
      </div>

      {popup === 'invite' && <InviteModal people={chosen} onClose={() => setPopup(null)} onDone={() => setSel([])} />}
      {popup === 'roles' && <JobRolesModal onClose={() => setPopup(null)} />}
      {popup === 'add' && (
        <Modal onClose={() => setPopup(null)}>
          <h2><Icon name="plus" />Add a person</h2>
          <form onSubmit={add}>
            <div className="field"><label htmlFor="un">Full name</label><input id="un" required autoFocus value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></div>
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
              <div className="field">
                <label htmlFor="uj">Job role (optional)</label>
                <select id="uj" value={f.jobRole} onChange={(e) => setF({ ...f, jobRole: e.target.value, tech: '' })}>
                  <option value="">No job role</option>
                  {JOB_ROLES.map((r) => <option key={r}>{r}</option>)}
                </select>
              </div>
            )}
            {err && <p className="err">{err}</p>}
            <div className="row"><button className="btn pri"><Icon name="plus" />Add person</button><button type="button" className="btn" onClick={() => setPopup(null)}>Cancel</button></div>
          </form>
        </Modal>
      )}
      {popup === 'csv' && (
        <Modal onClose={() => setPopup(null)}>
          <CsvImport
            bare
            title="Import people from CSV"
            hint="Columns: name, email, phone (their password), jobrole (optional), role (optional, defaults to candidate). Existing emails are skipped."
            sampleName="candidates-sample.csv"
            sampleText={'name,email,phone,jobrole,role\nAsha Verma,asha@example.com,9876543210,Backend Developer,candidate\nRavi Shah,ravi@example.com,9123456780,Frontend,candidate\n'}
            onImport={async (rows) => {
              const d = await api('/admin/users/bulk', { method: 'POST', body: { rows } });
              load();
              return d;
            }}
          />
          <div className="row" style={{ marginTop: 12 }}><button className="btn" onClick={() => setPopup(null)}>Close</button></div>
        </Modal>
      )}
      {edit && (
        <Modal onClose={() => setEdit(null)}>
          <h2>Edit {edit.orig.name}</h2>
          <form onSubmit={saveEdit}>
            <div className="field"><label htmlFor="en">Full name</label><input id="en" required value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} /></div>
            <div className="field"><label htmlFor="ep">Phone (their password)</label><input id="ep" type="tel" inputMode="tel" value={edit.phone} onChange={(e) => setEdit({ ...edit, phone: e.target.value })} placeholder="e.g. 9876543210" /></div>
            {edit.orig.role !== 'admin' && (
              <div className="g3">
                <div className="field">
                  <label htmlFor="ej">Job role (optional)</label>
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
