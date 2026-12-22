import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../api.js';
import { Icon, StatusPill, fmtDate } from '../../components/ui.jsx';

export default function MyTests() {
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

  return (
    <div className="band">
      <div className="wrap">
        <h1>Your tests</h1>
        {!list && <p className="mut">Loading…</p>}
        {list?.length === 0 && <p className="mut">No test yet. You will get an email.</p>}
        <div className="g2">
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
              <div className="card" key={a.id}>
                <div className="row"><h2 className="sp">{a.test?.title}</h2><StatusPill status={a.status} /></div>
                <p className="mut">
                  <Icon name="questions" /> {a.test?.count} questions · <Icon name="clock" /> {a.test?.duration} minutes · <Icon name="camera" /> {a.test?.camera ? 'camera on' : 'no camera'}
                </p>
                {a.status === 'invited' ? (
                  <>
                    <ul className="rules-red">
                      <li>Use a laptop with Chrome{a.test?.camera ? ' and a webcam' : ''}.</li>
                      <li>Do not switch tabs or leave the screen during the test.</li>
                      <li>Your camera is checked while you write. Rule breaks can close the test.</li>
                      <li>Once started, you cannot reopen the test.</li>
                    </ul>
                    <Link className="btn pri" to={`/test/${a.id}`}><Icon name="shield" />Start test</Link>
                  </>
                ) : (
                  <p>{a.status === 'terminated' ? `Test closed: ${a.endReason || 'rules were broken'}.` : a.status === 'in_progress' ? 'Test already started. Opening it again will close it.' : 'Test done. Thank you.'}</p>
                )}
              </div>
            )
          )}
        </div>
      </div>
    </div>
  );
}
