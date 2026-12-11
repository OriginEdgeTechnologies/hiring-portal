import { useEffect, useState } from 'react';
import { api, toast } from '../../api.js';
import { useAuth, ROLE_LABEL, JOB_ROLES } from '../../auth.jsx';
import { Icon, Modal } from '../../components/ui.jsx';
import CsvImport from '../../components/CsvImport.jsx';

const mailMsg = (to, email) =>
  !email ? '' : email.status === 'failed' ? `Email to ${to} FAILED: ${email.error}. Check the SMTP settings, then use Resend login.` : email.status === 'logged' ? `No SMTP configured: the email to ${to} was printed in the server console.` : `Login details emailed to ${to}.`;

export default function People() {
  const { user: me } = useAuth();
  const [users, setUsers] = useState([]);
  const [tests, setTests] = useState([]);
  const blank = { name: '', email: '', phone: '', role: 'candidate', jobRole: 'Backend Developer', tech: '' };
  const [f, setF] = useState(blank);
  const [techOpts, setTechOpts] = useState([]);
  const [inv, setInv] = useState({ candidateIds: [], testId: '', techs: null, duration: '', startsAt: '' }); // techs null = all of the test's, duration '' = test default
  const [err, setErr] = useState('');
  const [q, setQ] = useState('');
  const [edit, setEdit] = useState(null); // person being edited
  const [roleF, setRoleF] = useState(''); // '' = every job role
  const [sending, setSending] = useState(false);

  const load = () => api('/admin/users').then(setUsers);
  useEffect(() => {
    load();
    api('/admin/tests').then(setTests);
  }, []);
  // Technologies known for the chosen job role (from the question bank); free typing is allowed too
  useEffect(() => {
    if (f.role === 'admin') return;
    api(`/admin/techs?role=${f.jobRole}`).then((t) => setTechOpts(t.map((x) => x.tech))).catch(() => setTechOpts([]));
  }, [f.jobRole, f.role]);
  const cands = users.filter((u) => u.role === 'candidate' && u.active);
  const curTest = tests.find((t) => t._id === inv.testId) || tests[0];
  const pickedTechs = inv.techs || curTest?.techs || [];
  // Pick the test's own job role by default, so "Select all" invites everyone for that role at once.
  useEffect(() => { if (curTest?.role) setRoleF(curTest.role); }, [curTest?._id]);
  const shownCands = cands.filter((u) => (!roleF || u.jobRole === roleF) && `${u.name} ${u.email}`.toLowerCase().includes(q.trim().toLowerCase()));
  const toggleCand = (id) => setInv((p) => ({ ...p, candidateIds: p.candidateIds.includes(id) ? p.candidateIds.filter((x) => x !== id) : [...p.candidateIds, id] }));
  const allShown = shownCands.length > 0 && shownCands.every((u) => inv.candidateIds.includes(u._id));
  const toggleAll = () => setInv((p) => {
    const ids = shownCands.map((u) => u._id);
    return { ...p, candidateIds: allShown ? p.candidateIds.filter((x) => !ids.includes(x)) : [...new Set([...p.candidateIds, ...ids])] };
  });
  const toggleTech = (t) => setInv({ ...inv, techs: pickedTechs.includes(t) ? pickedTechs.filter((x) => x !== t) : [...pickedTechs, t] });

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
  const invite = async (e) => {
    e.preventDefault();
    const ids = inv.candidateIds.filter((id) => cands.some((u) => u._id === id));
    if (!ids.length) return toast('Tick at least one candidate');
    setSending(true);
    let ok = 0, mailFailed = 0;
    const problems = [];
    for (const id of ids) {
      const who = users.find((u) => u._id === id)?.email || 'candidate';
      try {
        const d = await api('/admin/invites', { method: 'POST', body: { candidateId: id, testId: curTest?._id, techs: pickedTechs, duration: inv.duration ? Number(inv.duration) : undefined, startsAt: inv.startsAt ? new Date(inv.startsAt).toISOString() : undefined } });
        ok++;
        if (d.email.status === 'failed') mailFailed++;
      } catch (e2) {
        problems.push(`${who}: ${e2.message}`);
      }
    }
    setSending(false);
    if (ok) setInv((p) => ({ ...p, candidateIds: [] }));
    toast(
      `${ok} invite${ok === 1 ? '' : 's'} sent` +
      (mailFailed ? `, ${mailFailed} email${mailFailed === 1 ? '' : 's'} failed (invite saved)` : '') +
      (problems.length ? `. Not invited: ${problems.join('; ')}` : '')
    );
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
                  <div className="field">
                    <label htmlFor="ut">Technology{f.role === 'candidate' ? '' : ' (optional)'}</label>
                    <input id="ut" list="tech-opts" required={f.role === 'candidate'} value={f.tech} onChange={(e) => setF({ ...f, tech: e.target.value })} placeholder="Pick or type" />
                    <datalist id="tech-opts"><option value="All technologies" />{techOpts.map((t) => <option key={t} value={t} />)}</datalist>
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
          <div className="card">
            <h2><Icon name="send" />Invite candidates to a test</h2>
            <form onSubmit={invite}>
              <div className="field">
                <label htmlFor="ic">Candidates ({inv.candidateIds.length} selected)</label>
                <select aria-label="Filter by job role" value={roleF} onChange={(e) => setRoleF(e.target.value)} style={{ marginBottom: 6 }}>
                  <option value="">All job roles ({cands.length})</option>
                  {JOB_ROLES.map((r) => <option key={r} value={r}>{r} ({cands.filter((u) => u.jobRole === r).length})</option>)}
                </select>
                <input id="ic" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name or email" />
                <label className="chk" style={{ marginTop: 6 }}><input type="checkbox" checked={allShown} onChange={toggleAll} disabled={!shownCands.length} /><b>Select all {shownCands.length} shown{roleF ? ` (${roleF})` : ''}</b></label>
                <div style={{ maxHeight: 200, overflow: 'auto', border: '1px solid var(--ln)', borderRadius: 10, padding: '4px 10px' }}>
                  {shownCands.map((u) => (
                    <label className="chk" key={u._id}><input type="checkbox" checked={inv.candidateIds.includes(u._id)} onChange={() => toggleCand(u._id)} />{u.name} · {u.email}{u.jobRole ? ` · ${u.jobRole}` : ''}{u.tech ? ` / ${u.tech}` : ''}</label>
                  ))}
                  {!shownCands.length && <p className="mut" style={{ fontSize: 14 }}>No candidates found for this job role. Set each candidate's job role when adding them.</p>}
                </div>
              </div>
              <div className="field">
                <label htmlFor="it">Test</label>
                <select id="it" value={inv.testId} onChange={(e) => setInv({ ...inv, testId: e.target.value, techs: null, duration: '', startsAt: '' })}>
                  {tests.map((t) => <option key={t._id} value={t._id}>{t.title}</option>)}
                </select>
              </div>
              {curTest && (
                <>
                  <div className="field">
                    <div className="row">
                      <label className="sp">Technologies (applies to everyone selected)</label>
                      <button type="button" className="btn sm" onClick={() => setInv({ ...inv, techs: pickedTechs.length === curTest.techs.length ? [] : [...curTest.techs] })}>
                        {pickedTechs.length === curTest.techs.length ? 'Clear all' : 'Select all'}
                      </button>
                    </div>
                    <div className="row" style={{ flexWrap: 'wrap' }}>
                      {curTest.techs.map((t) => (
                        <label className="chk" key={t}><input type="checkbox" checked={pickedTechs.includes(t)} onChange={() => toggleTech(t)} />{t}</label>
                      ))}
                    </div>
                  </div>
                  <div className="field">
                    <label htmlFor="id">Time (minutes, applies to everyone selected)</label>
                    <input id="id" type="number" min="1" max="600" value={inv.duration} onChange={(e) => setInv({ ...inv, duration: e.target.value })} placeholder={`Blank = test default (${curTest.duration})`} />
                  </div>
                  <div className="field">
                    <label htmlFor="is">Test opens at (applies to everyone selected)</label>
                    <input id="is" type="datetime-local" value={inv.startsAt} onChange={(e) => setInv({ ...inv, startsAt: e.target.value })} />
                    <small>{inv.startsAt ? 'Candidates can sign in earlier, but will not see the test until this time.' : curTest.startsAt ? `Blank = the test's own time (${new Date(curTest.startsAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}).` : 'Blank = visible immediately.'}</small>
                  </div>
                </>
              )}
              <button className="btn pri" disabled={sending || !inv.candidateIds.length || !tests.length || !pickedTechs.length}>{sending ? 'Sending…' : <><Icon name="send" />{`Send invite${inv.candidateIds.length > 1 ? `s to ${inv.candidateIds.length} candidates` : ''}`}</>}</button>
              <p className="mut" style={{ fontSize: 14 }}>Each candidate gets an invite email and sees the test after signing in. Anyone already invited to this test is skipped.</p>
            </form>
          </div>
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
                <div className="field"><label htmlFor="et">Technology</label><input id="et" value={edit.tech} onChange={(e) => setEdit({ ...edit, tech: e.target.value })} placeholder="e.g. Node.js" /></div>
              </div>
            )}
            <div className="row"><button className="btn pri">Save</button><button type="button" className="btn" onClick={() => setEdit(null)}>Cancel</button></div>
          </form>
        </Modal>
      )}
    </div>
  );
}
