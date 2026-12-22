import { useEffect, useState } from 'react';
import { api, toast } from '../../api.js';
import { useJobRoles } from '../../components/JobRoles.jsx';
import { Icon, fmtDate, Pager } from '../../components/ui.jsx';

const blank = { title: '', role: '', techs: [], count: 5, duration: 15, maxStrikes: 3, camera: true, fullscreen: true, interviewer: '', startsAt: '' };

export default function Tests() {
  const JOB_ROLES = useJobRoles();
  const [tests, setTests] = useState([]);
  const [ivs, setIvs] = useState([]);
  const [techs, setTechs] = useState([]);
  const [f, setF] = useState(blank);
  const [err, setErr] = useState('');
  const [q, setQ] = useState('');
  const [roleF, setRoleF] = useState('');
  const [page, setPage] = useState(1);

  const load = () => api('/admin/tests').then(setTests);
  useEffect(() => {
    load();
    api('/admin/users').then((u) => {
      const list = u.filter((x) => x.role === 'interviewer' && x.active);
      setIvs(list);
    });
  }, []);
  useEffect(() => { if (JOB_ROLES.length && !JOB_ROLES.includes(f.role)) setF((p) => ({ ...p, role: JOB_ROLES[0] })); }, [JOB_ROLES, f.role]);
  useEffect(() => {
    if (!f.role) return;
    api(`/admin/techs?role=${encodeURIComponent(f.role)}`).then((t) => {
      setTechs(t);
      setF((p) => ({ ...p, techs: t.map((x) => x.tech) }));
    });
  }, [f.role]);

  const set = (k) => (e) => setF({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });
  const toggleTech = (t) => setF({ ...f, techs: f.techs.includes(t) ? f.techs.filter((x) => x !== t) : [...f.techs, t] });

  const submit = async (e) => {
    e.preventDefault();
    setErr('');
    try {
      const t = await api('/admin/tests', { method: 'POST', body: { ...f, startsAt: f.startsAt ? new Date(f.startsAt).toISOString() : undefined } });
      toast(`Test created with ${t.count} questions.${t.interviewer ? ' The interviewer has been emailed.' : ''}`);
      setF({ ...blank, role: f.role, interviewer: f.interviewer, techs: f.techs });
      load();
    } catch (e2) {
      setErr(e2.message);
    }
  };

  const needle = q.trim().toLowerCase();
  const shown = tests.filter((t) =>
    (!roleF || t.role === roleF) &&
    (!needle || [t.title, t.role, (t.techs || []).join(' '), t.interviewer?.name].some((v) => String(v || '').toLowerCase().includes(needle))));

  return (
    <div className="band">
      <div className="wrap split">
        <div className="card">
          <h2><Icon name="tests" />Tests</h2>
          {!tests.length && <p className="mut">No tests yet. Create one on the right.</p>}
          {tests.length > 0 && (
            <div className="row" style={{ margin: '8px 0 12px' }}>
              <input className="sp" type="search" aria-label="Search tests" placeholder="Search by title, role or technology" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} />
              <select aria-label="Filter by job role" value={roleF} onChange={(e) => { setRoleF(e.target.value); setPage(1); }} style={{ maxWidth: 200 }}>
                <option value="">All job roles</option>
                {[...new Set(tests.map((t) => t.role))].sort().map((r) => <option key={r}>{r}</option>)}
              </select>
            </div>
          )}
          {tests.length > 0 && !shown.length && <p className="mut">No tests match your search.</p>}
          {shown.length > 0 && (
            <table className="t stack">
              <thead><tr><th className="idx">#</th><th>Test</th><th>Rules</th><th>Interviewer</th></tr></thead>
              <tbody>
                {shown.slice((Math.min(page, Math.ceil(shown.length / 8)) - 1) * 8, Math.min(page, Math.ceil(shown.length / 8)) * 8).map((t, i0) => { const i = (Math.min(page, Math.ceil(shown.length / 8)) - 1) * 8 + i0; return (
                  <tr key={t._id}>
                    <td className="idx" data-l="#">{i + 1}</td>
                    <td><b>{t.title}</b><br /><small>{t.role} · {t.techs.join(', ')}</small></td>
                    <td><small>{t.count} questions · {t.duration} min · {t.startsAt ? `opens ${fmtDate(t.startsAt)}` : 'open any time'}<br />Closes on violation {t.maxStrikes} · {t.camera ? 'Camera' : 'No camera'} · {t.fullscreen ? 'Fullscreen' : 'Windowed'}</small></td>
                    <td>{t.interviewer?.name || '—'}</td>
                  </tr>
                ); })}
              </tbody>
            </table>
          )}
          <Pager page={Math.min(page, Math.max(1, Math.ceil(shown.length / 8)))} total={shown.length} size={8} onPage={setPage} />
        </div>
        <div className="card">
          <h2><Icon name="plus" />Create a test</h2>
          <form onSubmit={submit}>
            <div className="field"><label htmlFor="tt">Title</label><input id="tt" required value={f.title} onChange={set('title')} placeholder="e.g. Backend Intern — Node.js" /></div>
            <div className="field">
              <label htmlFor="tr">Job role</label>
              <select id="tr" value={f.role} onChange={set('role')}>{JOB_ROLES.map((r) => <option key={r}>{r}</option>)}</select>
            </div>
            <div className="field">
              <div className="row">
                <label className="sp">Technologies (questions are drawn at random from these)</label>
                {techs.length > 0 && (
                  <button type="button" className="btn sm" onClick={() => setF({ ...f, techs: f.techs.length === techs.length ? [] : techs.map((x) => x.tech) })}>
                    {f.techs.length === techs.length ? 'Clear all' : 'Select all'}
                  </button>
                )}
              </div>
              <div className="row">
                {techs.map((t) => (
                  <label className="chk" key={t.tech}>
                    <input type="checkbox" checked={f.techs.includes(t.tech)} onChange={() => toggleTech(t.tech)} />
                    {t.tech} <small>({t.count})</small>
                  </label>
                ))}
                {!techs.length && <small className="mut">No questions for this role yet. Add some in the Question bank.</small>}
              </div>
            </div>
            <div className="g3">
              <div className="field"><label htmlFor="tc">Questions</label><input id="tc" type="number" min="1" value={f.count} onChange={set('count')} /></div>
              <div className="field"><label htmlFor="td">Minutes</label><input id="td" type="number" min="1" value={f.duration} onChange={set('duration')} /></div>
              <div className="field"><label htmlFor="ts">Close on violation</label><input id="ts" type="number" min="1" max="10" value={f.maxStrikes} onChange={set('maxStrikes')} /></div>
            </div>
            <div className="field">
              <label htmlFor="tw">Test opens at (optional)</label>
              <input id="tw" type="datetime-local" value={f.startsAt} onChange={set('startsAt')} />
              <small>Candidates can sign in before this time, but the test is not visible to them until it opens.</small>
            </div>
            <label className="chk"><input type="checkbox" checked={f.camera} onChange={set('camera')} />Require live camera</label>
            <label className="chk"><input type="checkbox" checked={f.fullscreen} onChange={set('fullscreen')} />Require fullscreen</label>
            <div className="field" style={{ marginTop: 8 }}>
              <label htmlFor="ti">Interviewer (optional)</label>
              <select id="ti" value={f.interviewer} onChange={set('interviewer')}>
                <option value="">No interviewer (admin reviews)</option>
                {ivs.map((u) => <option key={u._id} value={u._id}>{u.name}</option>)}
              </select>
            </div>
            {err && <p className="err">{err}</p>}
            <button className="btn pri"><Icon name="plus" />Create test</button>
          </form>
        </div>
      </div>
    </div>
  );
}
