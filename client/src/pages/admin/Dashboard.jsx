import { useEffect, useState } from 'react';
import { api } from '../../api.js';
import { Icon } from '../../components/ui.jsx';
import { ResultsTable } from '../Results.jsx';

export default function Dashboard() {
  const [stats, setStats] = useState(null);
  const [live, setLive] = useState(null);
  const [recent, setRecent] = useState(null);

  useEffect(() => {
    const load = () => {
      api('/admin/stats').then(setStats).catch(() => {});
      api('/results?status=in_progress').then(setLive).catch(() => setLive([]));
      api('/results').then((l) => setRecent(l.filter((a) => a.status !== 'invited').slice(0, 10))).catch(() => setRecent([]));
    };
    load();
    const t = setInterval(load, 15000); // keep "Live now" fresh
    return () => clearInterval(t);
  }, []);

  const k = (label, v, icon, hot) => (
    <div className={`kpi${hot ? ' hot' : ''}`}><span className="ki"><Icon name={icon} /></span><div><small>{label}</small><b>{v ?? '—'}</b></div></div>
  );
  return (
    <div className="band">
      <div className="wrap">
        <h1>Hiring tests at a glance</h1>
        <div className="kpis">
          {k('Active tests', stats?.tests, 'tests')}
          {k('Invited, not started', stats?.invited, 'send')}
          {k('Live now', stats?.live, 'eye')}
          {k('Submitted', stats?.submitted, 'check')}
          {k('Closed for violations', stats?.terminated, 'alert', true)}
        </div>
        {live?.length > 0 && (
          <div className="card" style={{ marginBottom: 16 }}>
            <h2><Icon name="eye" />Live now</h2>
            <ResultsTable list={live} />
          </div>
        )}
        <div className="card">
          <h2><Icon name="results" />Recent attempts</h2>
          <ResultsTable list={recent} />
        </div>
      </div>
    </div>
  );
}
