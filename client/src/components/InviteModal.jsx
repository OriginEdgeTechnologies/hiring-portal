import { useEffect, useState } from 'react';
import { api } from '../api.js';
import { Icon, Modal } from './ui.jsx';

// Invite the people ticked on the People page: pick the test, set the date and time, send, then see the result here.
export default function InviteModal({ people, onClose, onDone }) {
  const [tests, setTests] = useState(null);
  const [testId, setTestId] = useState('');
  const [techs, setTechs] = useState(null); // null = all of the test's
  const [duration, setDuration] = useState('');
  const [startsAt, setStartsAt] = useState('');
  const [busy, setBusy] = useState(0); // how many are done while sending
  const [sending, setSending] = useState(false);
  const [result, setResult] = useState(null); // [{ who, ok, note }]

  useEffect(() => { api('/admin/tests').then(setTests).catch(() => setTests([])); }, []);
  const roles = [...new Set(people.map((u) => u.jobRole).filter(Boolean))];
  // Offer the tests for the selected people's job role (all tests if they have different roles or none).
  const list = (tests || []).filter((t) => roles.length !== 1 || t.role === roles[0]);
  const cur = list.find((t) => t._id === testId) || list[0];
  const picked = techs || cur?.techs || [];
  const toggleTech = (t) => setTechs(picked.includes(t) ? picked.filter((x) => x !== t) : [...picked, t]);

  const send = async (e) => {
    e.preventDefault();
    setSending(true);
    const out = [];
    for (const u of people) {
      try {
        const d = await api('/admin/invites', { method: 'POST', body: { candidateId: u._id, testId: cur._id, techs: picked, duration: duration ? Number(duration) : undefined, startsAt: startsAt ? new Date(startsAt).toISOString() : undefined } });
        out.push({ who: u, ok: true, note: d.email.status === 'failed' ? 'Invite saved, but the email failed' : d.email.status === 'logged' ? 'Invite saved (email not configured)' : 'Invite emailed' });
      } catch (e2) {
        out.push({ who: u, ok: false, note: e2.message });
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
        <p><b>{ok}</b> of {result.length} invited to <b>{cur?.title}</b>{result.length - ok ? `, ${result.length - ok} not invited` : ''}.</p>
        <div style={{ maxHeight: 320, overflow: 'auto' }}>
          <table className="t">
            <thead><tr><th>Person</th><th>Result</th></tr></thead>
            <tbody>
              {result.map((x) => (
                <tr key={x.who._id}>
                  <td className="person"><b>{x.who.name}</b><small>{x.who.email}</small></td>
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
        <div className="field">
          <label htmlFor="it">Test{roles.length === 1 ? ` (${roles[0]})` : ''}</label>
          <select id="it" value={cur?._id || ''} onChange={(e) => { setTestId(e.target.value); setTechs(null); setDuration(''); setStartsAt(''); }}>
            {list.map((t) => <option key={t._id} value={t._id}>{t.title}{roles.length === 1 ? '' : ` (${t.role})`}</option>)}
            {tests && !list.length && <option value="">{roles.length === 1 ? `No ${roles[0]} test yet` : 'No tests yet'}</option>}
          </select>
        </div>
        {cur && (
          <>
            <div className="field">
              <div className="row">
                <label className="sp">Technologies</label>
                <button type="button" className="btn sm" onClick={() => setTechs(picked.length === cur.techs.length ? [] : [...cur.techs])}>{picked.length === cur.techs.length ? 'Clear all' : 'Select all'}</button>
              </div>
              <div className="row" style={{ flexWrap: 'wrap' }}>
                {cur.techs.map((t) => <label className="chk" key={t}><input type="checkbox" checked={picked.includes(t)} onChange={() => toggleTech(t)} />{t}</label>)}
              </div>
            </div>
            <div className="g3">
              <div className="field"><label htmlFor="id">Minutes</label><input id="id" type="number" min="1" max="600" value={duration} onChange={(e) => setDuration(e.target.value)} placeholder={`Default ${cur.duration}`} /></div>
              <div className="field"><label htmlFor="is">Date and time</label><input id="is" type="datetime-local" value={startsAt} onChange={(e) => setStartsAt(e.target.value)} /></div>
            </div>
            <small className="mut">{startsAt ? 'They can sign in earlier but see the test only from this time.' : cur.startsAt ? `Blank = the test's own time (${new Date(cur.startsAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}).` : 'Blank = the test is visible straight away.'}</small>
          </>
        )}
        <div className="row" style={{ marginTop: 12 }}>
          <button className="btn pri" disabled={sending || !cur || !picked.length}>{sending ? `Sending ${busy}/${people.length}…` : <><Icon name="send" />Send invite</>}</button>
          <button type="button" className="btn" disabled={sending} onClick={onClose}>Cancel</button>
        </div>
      </form>
    </Modal>
  );
}
