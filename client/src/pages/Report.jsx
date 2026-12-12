import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api, apiDownload, apiImage, toast } from '../api.js';
import { Gauge, StatusPill, VerdictPill, fmtDate, fmtTime } from '../components/ui.jsx';

function Snap({ attemptId, snap, start }) {
  const [src, setSrc] = useState('');
  useEffect(() => {
    let url;
    apiImage(`/results/${attemptId}/snapshots/${snap._id}`).then((u) => setSrc((url = u))).catch(() => {});
    return () => url && URL.revokeObjectURL(url);
  }, [attemptId, snap._id]);
  return (
    <figure>
      {src ? <img alt="Webcam snapshot" src={src} /> : <div className="camoff" style={{ width: '100%' }}>Loading</div>}
      <figcaption>{fmtTime(new Date(snap.t) - start)} · {snap.tag}</figcaption>
    </figure>
  );
}

export default function Report() {
  const { id } = useParams();
  const [d, setD] = useState(null);
  const [err, setErr] = useState('');
  const [marks, setMarks] = useState({});
  const [verdict, setVerdict] = useState({ verdict: '', feedback: '' });

  const load = () =>
    api(`/results/${id}`)
      .then((x) => {
        setD(x);
        setMarks(Object.fromEntries(Object.entries(x.attempt.marks || {})));
        setVerdict({ verdict: x.attempt.verdict || '', feedback: x.attempt.feedback || '' });
      })
      .catch((e) => setErr(e.message));
  useEffect(() => { load(); }, [id]);

  if (err) return <div className="band"><div className="wrap card"><h2>Cannot open this report</h2><p className="mut">{err}</p><Link className="btn" to="/results">Back</Link></div></div>;
  if (!d) return <div className="center">Loading…</div>;

  const { attempt: a, questions, snapshots, grade, integrity, canReview } = d;
  const start = new Date(a.startedAt || a.createdAt);
  const kindCls = { violation: 'bad', blocked: 'warn', flag: 'warn', info: '' };

  const saveMarks = async (e) => {
    e.preventDefault();
    await api(`/results/${id}/marks`, { method: 'PATCH', body: { marks } });
    toast('Marks saved');
    load();
  };
  const saveVerdict = async (e) => {
    e.preventDefault();
    await api(`/results/${id}/verdict`, { method: 'PATCH', body: verdict });
    toast('Verdict saved');
    load();
  };

  return (
    <div className="band">
      <div className="wrap" style={{ display: 'grid', gap: 16 }}>
        <div><Link className="btn sm" to="/results">← Back</Link></div>
        <div className="card">
          <div className="row">
            <div className="sp">
              <h1 style={{ fontSize: 32 }}>{a.candidate?.name}</h1>
              <p className="mut" style={{ margin: 0 }}>
                {a.test?.title} · {fmtDate(a.startedAt)}{a.endedAt && a.startedAt ? ` · ${fmtTime(new Date(a.endedAt) - start)} taken` : ''}
              </p>
            </div>
            {a.candidate?.resumeAt && <button className="btn sm" onClick={() => apiDownload(`/results/${id}/resume`, 'resume').catch((e) => toast(e.message))}>Download resume</button>}
            <StatusPill status={a.status} />
          </div>
          {a.endReason && <p><b>Ended:</b> {a.endReason}</p>}
          <div className="kpis" style={{ marginTop: 14 }}>
            <div className="kpi"><small>Score</small><b>{grade.score}/{grade.total}</b>{grade.pending > 0 && <small>{grade.pending} written answer(s) to grade</small>}</div>
            <div className="kpi"><small>Violations</small><b>{a.strikes}/{a.test?.maxStrikes}</b></div>
            <div className="kpi"><small>Events logged</small><b>{a.events.length}</b></div>
            <div className="kpi"><small>Snapshots</small><b>{snapshots.length}</b></div>
          </div>
          <h3>Integrity reading: {integrity}%</h3>
          <Gauge value={integrity} />
        </div>

        <div className="g2" style={{ alignItems: 'start' }}>
          <div className="card">
            <h2>Answers</h2>
            <form onSubmit={saveMarks}>
              {questions.map((q, i) => {
                const ans = a.answers?.[q._id];
                if (q.type === 'mcq') {
                  const ok = ans === q.answerIndex;
                  return (
                    <div className="ans" key={q._id}>
                      <div className="row">
                        <b>Q{i + 1}</b><span className="pill">{q.tech}</span><span className="sp" />
                        {ans == null ? <span className="pill">Skipped</span> : ok ? <span className="pill ok">Correct</span> : <span className="pill bad">Wrong</span>}
                      </div>
                      <p style={{ margin: '6px 0' }}>{q.text}</p>
                      <small>Answer: {ans == null ? '—' : q.options[ans]}{!ok && ` · Correct: ${q.options[q.answerIndex]}`}</small>
                    </div>
                  );
                }
                return (
                  <div className="ans" key={q._id}>
                    <div className="row"><b>Q{i + 1}</b><span className="pill">{q.tech} · written</span></div>
                    <p style={{ margin: '6px 0' }}>{q.text}</p>
                    <p style={{ background: 'var(--pn2)', padding: 10, borderRadius: 8, whiteSpace: 'pre-wrap', margin: '0 0 8px' }}>{ans || 'No answer'}</p>
                    {canReview ? (
                      <label className="row" style={{ fontSize: 14 }}>
                        Marks (out of {q.marks})
                        <input style={{ width: 90 }} type="number" min="0" max={q.marks} value={marks[q._id] ?? ''} onChange={(e) => setMarks({ ...marks, [q._id]: e.target.value })} />
                      </label>
                    ) : (
                      <small>Marks: {a.marks?.[q._id] ?? 'not graded'}/{q.marks}</small>
                    )}
                  </div>
                );
              })}
              {canReview && questions.some((q) => q.type === 'text') && <button className="btn">Save marks</button>}
            </form>
          </div>

          <div style={{ display: 'grid', gap: 16 }}>
            <div className="card">
              <h2>Verdict</h2>
              {canReview ? (
                <form onSubmit={saveVerdict}>
                  <div className="field">
                    <label htmlFor="vv">Decision</label>
                    <select id="vv" value={verdict.verdict} onChange={(e) => setVerdict({ ...verdict, verdict: e.target.value })}>
                      <option value="">Choose…</option><option>Shortlist</option><option>Hold</option><option>Reject</option>
                    </select>
                  </div>
                  <div className="field"><label htmlFor="vf">Feedback</label><textarea id="vf" value={verdict.feedback} onChange={(e) => setVerdict({ ...verdict, feedback: e.target.value })} /></div>
                  <button className="btn pri">Save verdict</button>
                </form>
              ) : (
                <>
                  <p><VerdictPill v={a.verdict} /> {a.reviewedBy && <small className="mut">by {a.reviewedBy.name}</small>}</p>
                  <p className="mut">{a.feedback || 'No feedback yet.'}</p>
                </>
              )}
            </div>
            <div className="card">
              <h2>Proctoring timeline</h2>
              <ul className="tl">
                {a.events.map((e, i) => (
                  <li key={i}><time>{fmtTime(new Date(e.t) - start)}</time><span className={`pill ${kindCls[e.kind] || ''}`}>{e.kind}</span><span>{e.detail}</span></li>
                ))}
                {!a.events.length && <li>No events.</li>}
              </ul>
            </div>
            <div className="card">
              <h2>Camera snapshots</h2>
              {snapshots.length ? (
                <div className="snaps">{snapshots.map((s) => <Snap key={s._id} attemptId={a._id} snap={s} start={start} />)}</div>
              ) : (
                <p className="mut">No snapshots for this attempt.</p>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
