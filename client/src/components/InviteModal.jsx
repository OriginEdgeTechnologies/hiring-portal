import { useEffect, useState } from 'react';
import { api } from '../api.js';
import { Icon, Modal } from './ui.jsx';

// Invite the people ticked on the People page: pick the test, set the date and time, send, then see the result here.
export default function InviteModal({ people, onClose, onDone }) {
  const [tests, setTests] = useState(null);
  const [pick, setPick] = useState({}); // job role -> chosen test id (only matters when a role has several tests)
  const [duration, setDuration] = useState('');
  const [startsAt, setStartsAt] = useState('');
  const [busy, setBusy] = useState(0); // how many are done while sending
  const [sending, setSending] = useState(false);
  const [result, setResult] = useState(null); // [{ who, ok, note, test }]

  useEffect(() => { api('/admin/tests').then(setTests).catch(() => setTests([])); }, []);
  // Each person gets the test made for their own job role. Newest test first when a role has several.
  const testsFor = (role) => (tests || []).filter((t) => t.role === role);
  const testOf = (u) => { const l = testsFor(u.jobRole); return l.find((t) => t._id === pick[u.jobRole]) || l[0]; };
  const groups = [...new Set(people.map((u) => u.jobRole || ''))].map((role) => ({ role, n: people.filter((u) => (u.jobRole || '') === role).length, list: testsFor(role) }));
  const ready = people.filter((u) => testOf(u));

  const send = async (e) => {
    e.preventDefault();
    setSending(true);
    const out = [];
    for (const u of people) {
      const t = testOf(u);
      if (!t) {
        out.push({ who: u, ok: false, note: u.jobRole ? `No test made for ${u.jobRole} yet` : 'No job role set for this person' });
      } else {
        try {
          const d = await api('/admin/invites', { method: 'POST', body: { candidateId: u._id, testId: t._id, duration: duration ? Number(duration) : undefined, startsAt: startsAt ? new Date(startsAt).toISOString() : undefined } });
          out.push({ who: u, ok: true, test: t.title, note: d.email.status === 'failed' ? 'Invite saved, but the email failed' : d.email.status === 'logged' ? 'Invite saved (email not configured)' : 'Invite emailed' });
        } catch (e2) {
          out.push({ who: u, ok: false, test: t.title, note: e2.message });
        }
      }
      setBusy(out.length);
    }
    setSending(false);
    setResult(out);
  };

  if (result) {
    const ok = result.filter((x) => x.ok).length;
    return (
      <Modal onClose={onClose}>
        <h2><Icon name="send" />Invite result</h2>
        <p><b>{ok}</b> of {result.length} invited{result.length - ok ? `, ${result.length - ok} not invited` : ''}.</p>
        <div style={{ maxHeight: 320, overflow: 'auto' }}>
          <table className="t">
            <thead><tr><th>Person</th><th>Test</th><th>Result</th></tr></thead>
            <tbody>
              {result.map((x) => (
                <tr key={x.who._id}>
                  <td className="person"><b>{x.who.name}</b><small>{x.who.email}</small></td>
                  <td><small>{x.test || '—'}</small></td>
                  <td><span className={`pill ${x.ok ? 'ok' : 'bad'}`}>{x.ok ? 'Invited' : 'Not invited'}</span> <small>{x.note}</small></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="row" style={{ marginTop: 12 }}><button className="btn pri" onClick={() => { if (ok) onDone?.(); onClose(); }}>Done</button></div>
      </Modal>
    );
  }

  return (
    <Modal onClose={sending ? undefined : onClose}>
      <h2><Icon name="send" />Invite {people.length} {people.length === 1 ? 'person' : 'people'} to a test</h2>
      <form onSubmit={send}>
        <p className="mut" style={{ marginTop: 0 }}>Each person gets the test made for their own job role.</p>
        <table className="t">
          <thead><tr><th>Job role</th><th>People</th><th>Test</th></tr></thead>
          <tbody>
            {groups.map((g) => (
              <tr key={g.role || 'none'}>
                <td>{g.role || <span className="mut">No job role</span>}</td>
                <td>{g.n}</td>
                <td>
                  {!tests ? <small className="mut">Loading…</small> : !g.list.length ? <span className="pill bad">{g.role ? 'No test yet' : 'Cannot invite'}</span> : g.list.length === 1 ? g.list[0].title : (
                    <select aria-label={`Test for ${g.role}`} value={pick[g.role] || g.list[0]._id} onChange={(e) => setPick({ ...pick, [g.role]: e.target.value })}>
                      {g.list.map((t) => <option key={t._id} value={t._id}>{t.title}</option>)}
                    </select>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="g3" style={{ marginTop: 12 }}>
          <div className="field"><label htmlFor="id">Minutes (optional)</label><input id="id" type="number" min="1" max="600" value={duration} onChange={(e) => setDuration(e.target.value)} placeholder="Test default" /></div>
          <div className="field"><label htmlFor="is">Date and time</label><input id="is" type="datetime-local" value={startsAt} onChange={(e) => setStartsAt(e.target.value)} /></div>
        </div>
        <small className="mut">{startsAt ? 'They can sign in earlier but see the test only from this time.' : 'Blank = the time set on the test, or visible straight away.'}</small>
        <div className="row" style={{ marginTop: 12 }}>
          <button className="btn pri" disabled={sending || !ready.length}>{sending ? `Sending ${busy}/${people.length}…` : <><Icon name="send" />{`Send invite${ready.length > 1 ? `s (${ready.length})` : ''}`}</>}</button>
          <button type="button" className="btn" disabled={sending} onClick={onClose}>Cancel</button>
        </div>
      </form>
    </Modal>
  );
}
