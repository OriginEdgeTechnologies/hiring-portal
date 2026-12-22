import { useEffect, useState } from 'react';
import { api, toast } from '../../api.js';
import { useJobRoles } from '../../components/JobRoles.jsx';
import { Icon } from '../../components/ui.jsx';

export default function Invite() {
  const JOB_ROLES = useJobRoles();
  const [users, setUsers] = useState([]);
  const [tests, setTests] = useState([]);
  const [inv, setInv] = useState({ candidateIds: [], testId: '', techs: null, duration: '', startsAt: '' }); // techs null = all of the test's, duration '' = test default
  const [q, setQ] = useState('');
  const [roleF, setRoleF] = useState(''); // '' = every job role
  const [sending, setSending] = useState(false);
  useEffect(() => {
    api('/admin/users').then(setUsers);
    api('/admin/tests').then(setTests);
  }, []);
  const cands = users.filter((u) => u.role === 'candidate' && u.active);
  // The job-role filter decides which tests are offered: pick BA and only BA tests are listed.
  const testList = roleF ? tests.filter((t) => t.role === roleF) : tests;
  const curTest = testList.find((t) => t._id === inv.testId) || testList[0];
  const pickedTechs = inv.techs || curTest?.techs || [];
  const shownCands = cands.filter((u) => (!roleF || u.jobRole === roleF) && `${u.name} ${u.email}`.toLowerCase().includes(q.trim().toLowerCase()));
  const toggleCand = (id) => setInv((p) => ({ ...p, candidateIds: p.candidateIds.includes(id) ? p.candidateIds.filter((x) => x !== id) : [...p.candidateIds, id] }));
  const allShown = shownCands.length > 0 && shownCands.every((u) => inv.candidateIds.includes(u._id));
  const toggleAll = () => setInv((p) => {
    const ids = shownCands.map((u) => u._id);
    return { ...p, candidateIds: allShown ? p.candidateIds.filter((x) => !ids.includes(x)) : [...new Set([...p.candidateIds, ...ids])] };
  });
  const toggleTech = (t) => setInv({ ...inv, techs: pickedTechs.includes(t) ? pickedTechs.filter((x) => x !== t) : [...pickedTechs, t] });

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
      <form className="wrap split even" onSubmit={invite}>
        <div className="card">
          <h2><Icon name="people" />1. Choose candidates</h2>
          <div className="field">
            <label htmlFor="ic">Candidates ({inv.candidateIds.length} selected)</label>
            <select aria-label="Filter by job role" value={roleF} onChange={(e) => { setRoleF(e.target.value); setInv((p) => ({ ...p, candidateIds: [], testId: '', techs: null, duration: '', startsAt: '' })); }} style={{ marginBottom: 6 }}>
              <option value="">All job roles ({cands.length})</option>
              {JOB_ROLES.map((r) => <option key={r} value={r}>{r} ({cands.filter((u) => u.jobRole === r).length})</option>)}
            </select>
            <input id="ic" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name or email" />
            <label className="chk" style={{ marginTop: 6 }}><input type="checkbox" checked={allShown} onChange={toggleAll} disabled={!shownCands.length} /><b>Select all {shownCands.length} shown{roleF ? ` (${roleF})` : ''}</b></label>
            <div style={{ maxHeight: 'min(52vh, 460px)', overflow: 'auto', border: '1px solid var(--ln)', borderRadius: 10, padding: '4px 10px' }}>
              {shownCands.map((u) => (
                <label className="chk" key={u._id}><input type="checkbox" checked={inv.candidateIds.includes(u._id)} onChange={() => toggleCand(u._id)} /><span><b>{u.name}</b><br /><small>{u.email}{u.jobRole ? ` · ${u.jobRole}` : ''}</small></span></label>
              ))}
              {!shownCands.length && <p className="mut" style={{ fontSize: 14 }}>No candidates found for this job role. Set each candidate's job role when adding them.</p>}
            </div>
          </div>
        </div>
        <div className="card">
          <h2><Icon name="send" />2. Test and time</h2>
          <div className="field">
            <label htmlFor="it">Test</label>
            <select id="it" value={inv.testId} onChange={(e) => setInv({ ...inv, testId: e.target.value, techs: null, duration: '', startsAt: '' })}>
              {testList.map((t) => <option key={t._id} value={t._id}>{t.title}{roleF ? '' : ` (${t.role})`}</option>)}
              {!testList.length && <option value="">{roleF ? `No ${roleF} test yet` : 'No tests yet'}</option>}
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
          <button className="btn pri" disabled={sending || !inv.candidateIds.length || !curTest || !pickedTechs.length}>{sending ? 'Sending…' : <><Icon name="send" />{`Send invite${inv.candidateIds.length > 1 ? `s to ${inv.candidateIds.length} candidates` : ''}`}</>}</button>
          <p className="mut" style={{ fontSize: 14 }}>Each candidate gets an invite email and sees the test after signing in. Anyone already invited to this test is skipped.</p>
        </div>
      </form>
    </div>
  );
}
