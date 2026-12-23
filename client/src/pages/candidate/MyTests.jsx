import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../api.js';
import { useAuth } from '../../auth.jsx';
import { Icon, Stepper, fmtDate } from '../../components/ui.jsx';

const STAGE = { invited: 'ready', in_progress: 'progress', submitted: 'submitted', terminated: 'submitted' };

export default function MyTests() {
  const { user } = useAuth();
  const [list, setList] = useState(null);
  const load = () => api('/exam/mine').then(setList).catch(() => setList([]));
  useEffect(() => { load(); }, []);

  // A scheduled test appears by itself when its time comes (using the server's clock, not the PC's).
  useEffect(() => {
    if (!list) return;
    const waits = list.filter((a) => a.scheduled).map((a) => new Date(a.startsAt).getTime() - a.serverNow);
    if (!waits.length) return;
    const t = setTimeout(load, Math.min(Math.max(Math.min(...waits), 0) + 500, 2_000_000_000));
    return () => clearTimeout(t);
  }, [list]);

  const main = list?.find((a) => !a.scheduled);
  const state = main ? STAGE[main.status] || 'ready' : list?.length ? 'scheduled' : 'ready';

  return (
    <div className="band cand">
      <div className="wrap" style={{ maxWidth: 1000 }}>
        <p className="pgsub" style={{ margin: 0 }}>Welcome, {user.name?.split(' ')[0]}</p>
        <h1 className="pg">Your recruitment journey</h1>
        <p className="pgsub">Track the status of your application.</p>

        <div className="card" style={{ marginBottom: 22 }}>
          <h2>Recruitment progress</h2>
          <Stepper state={state} />
        </div>

        <h2>Assigned assessment</h2>
        {!list && <p className="mut">Loading…</p>}
        {list?.length === 0 && <p className="mut">No test yet. You will get an email.</p>}
        {list?.map((a) =>
          a.scheduled ? (
            <div className="card sched" key={a.id}>
              <span className="ki"><Icon name="calendar" /></span>
              <div>
                <h2 style={{ marginBottom: 2 }}>Your test is scheduled</h2>
                <p className="mut" style={{ margin: 0 }}>Your test will show here on <b>{fmtDate(a.startsAt)}</b>.</p>
              </div>
            </div>
          ) : (
            <div className="card assess" key={a.id}>
              <div className="row">
                <div className="sp">
                  <h2 style={{ fontSize: 24, marginBottom: 0 }}>{a.test?.title}</h2>
                  <p className="mut" style={{ margin: 0 }}>Assessment round</p>
                </div>
                <span className={`tag ${a.status === 'invited' ? '' : a.status === 'terminated' ? 'bad' : 'ok'}`}>
                  {a.status === 'invited' ? 'Ready to start' : a.status === 'in_progress' ? 'In progress' : a.status === 'terminated' ? 'Closed' : 'Submitted'}
                </span>
              </div>
              <div className="facts">
                <span><Icon name="file" />{a.test?.count} questions</span>
                <span><Icon name="clock" />{a.test?.duration} minutes</span>
                <span><Icon name="camera" />{a.test?.camera ? 'Camera required' : 'No camera'}</span>
              </div>
              <div className="row foot">
                {a.status === 'invited' ? (
                  <>
                    <span className="sp mut">Review instructions and complete the system check before you begin.</span>
                    <Link className="btn pri big" to={`/test/${a.id}`}>View instructions</Link>
                  </>
                ) : (
                  <span className="mut">{a.status === 'terminated' ? `Test closed: ${a.endReason || 'rules were broken'}.` : a.status === 'in_progress' ? 'Test already started. Opening it again will close it.' : 'Test done. Thank you. Our team will connect with you soon.'}</span>
                )}
              </div>
            </div>
          )
        )}
      </div>
    </div>
  );
}
