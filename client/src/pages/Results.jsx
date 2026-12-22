import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, toast } from '../api.js';
import { useAuth } from '../auth.jsx';
import { StatusPill, VerdictPill } from '../components/ui.jsx';

// The technologies an attempt was drawn from (the invite may narrow the test's own list).
const techsOf = (a) => (a.techs?.length ? a.techs : a.test?.techs || []);

export function ResultsTable({ list }) {
  const { can, user } = useAuth();
  const showVerdict = user.role === 'interviewer'; // only interviewers record a verdict
  const [busyId, setBusyId] = useState(null);
  const resend = async (id) => {
    if (busyId) return;
    setBusyId(id);
    toast('Sending invite email…');
    try {
      const d = await api(`/admin/invites/${id}/resend`, { method: 'POST' });
      toast(d.email.status === 'failed' ? `Email failed: ${d.email.error}` : d.email.status === 'logged' ? 'No email service set up: the email was only logged.' : 'Invite email sent again.');
    } catch (e) {
      toast(e.message);
    }
    setBusyId(null);
  };
  if (!list) return <p className="mut">Loading…</p>;
  if (!list.length) return <p className="mut">No attempts yet.</p>;
  return (
    <div className="scroll">
      <table className="t stack">
        <thead>
          <tr><th className="idx">#</th><th>Candidate</th><th>Test</th><th>Status</th><th className="n">Score</th><th className="n">Strikes</th>{showVerdict && <th>Verdict</th>}<th></th></tr>
        </thead>
        <tbody>
          {list.map((a, i) => {
            const started = a.status !== 'invited';
            return (
              <tr key={a._id}>
                <td className="idx" data-l="#">{i + 1}</td>
                <td><b>{a.candidate?.name}</b><br /><small>{a.candidate?.email}</small></td>
                <td>{a.test?.title}<br /><small>{a.test?.role}{techsOf(a).length ? ` · ${techsOf(a).join(', ')}` : ''}</small></td>
                <td><StatusPill status={a.status} /></td>
                <td className="n">{a.score != null ? `${a.score}/${a.total}` : '—'}</td>
                <td className="n">{started ? `${a.strikes}/${a.test?.maxStrikes ?? 3}` : '—'}</td>
                {showVerdict && <td><VerdictPill v={a.verdict} /></td>}
                <td>{started ? <Link className="btn sm" to={`/report/${a._id}`}>Open report</Link> : can('candidates.invite') && <button className="btn sm" disabled={!!busyId} onClick={() => resend(a._id)}>{busyId === a._id ? 'Sending…' : 'Resend email'}</button>}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export default function Results() {
  const { user } = useAuth();
  const [list, setList] = useState(null);
  const [status, setStatus] = useState('');
  const [tech, setTech] = useState('');
  useEffect(() => {
    api('/results' + (status ? `?status=${status}` : '')).then(setList).catch(() => setList([]));
  }, [status]);
  const allTechs = [...new Set((list || []).flatMap(techsOf))].sort();
  return (
    <div className="band">
      <div className="wrap card">
        <div className="row">
          <h2 className="sp">{user.role === 'admin' ? 'All results' : 'Candidates assigned to you'}</h2>
          <select style={{ width: 'auto' }} value={tech} onChange={(e) => setTech(e.target.value)} aria-label="Filter by technology">
            <option value="">All technologies</option>
            {allTechs.map((t) => <option key={t}>{t}</option>)}
          </select>
          <select style={{ width: 'auto' }} value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Filter by status">
            <option value="">All statuses</option>
            <option value="invited">Not started</option>
            <option value="in_progress">In progress</option>
            <option value="submitted">Submitted</option>
            <option value="terminated">Closed for violations</option>
          </select>
        </div>
        <p className="mut" style={{ fontSize: 14 }}>
          {user.role === 'interviewer' ? 'You only see tests where you are the interviewer.' : 'Verdicts are recorded by the assigned interviewer.'}
        </p>
        <ResultsTable list={tech ? list?.filter((a) => techsOf(a).includes(tech)) : list} />
      </div>
    </div>
  );
}
