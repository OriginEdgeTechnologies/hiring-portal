import { useEffect, useState } from 'react';

// Line icons (Lucide-style, 24px grid) used across the portal.
const PATHS = {
  dashboard: 'M3 3h7v9H3zM14 3h7v5h-7zM14 12h7v9h-7zM3 16h7v5H3z',
  tests: 'M9 11l3 3 8-8M20 12v7a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h9',
  questions: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3M12 17h.01',
  people: 'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM22 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8',
  results: 'M3 3v18h18M7 15v3M12 9v9M17 5v13',
  mail: 'M4 4h16a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zM22 6l-10 7L2 6',
  logout: 'M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9',
  clock: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM12 6v6l4 2',
  calendar: 'M8 2v4M16 2v4M3 10h18M5 4h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z',
  camera: 'M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2zM12 17a4 4 0 1 0 0-8 4 4 0 0 0 0 8z',
  lock: 'M5 11h14a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2zM7 11V7a5 5 0 0 1 10 0v4',
  user: 'M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z',
  phone: 'M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8.1 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2z',
  plus: 'M12 5v14M5 12h14',
  search: 'M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM21 21l-4.3-4.3',
  shield: 'M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10zM9 12l2 2 4-4',
  send: 'M22 2L11 13M22 2l-7 20-4-9-9-4z',
  upload: 'M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M17 8l-5-5-5 5M12 3v12',
  briefcase: 'M4 7h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2zM16 7V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v2',
  code: 'M16 18l6-6-6-6M8 6l-6 6 6 6',
  alert: 'M10.3 3.9L1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0zM12 9v4M12 17h.01',
  check: 'M20 6L9 17l-5-5',
  key: 'M21 2l-2 2m-7.6 7.6a5.5 5.5 0 1 1-7.8 7.8 5.5 5.5 0 0 1 7.8-7.8zm0 0L15.5 7.5m0 0l3 3L22 7l-3-3m-3.5 3.5L19 4',
  eyeoff: 'M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24M1 1l22 22',
  file: 'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zM14 2v6h6M8 13h8M8 17h5',
  laptop: 'M4 5h16v11H4zM2 20h20',
  expand: 'M8 3H5a2 2 0 0 0-2 2v3M21 8V5a2 2 0 0 0-2-2h-3M3 16v3a2 2 0 0 0 2 2h3M16 21h3a2 2 0 0 0 2-2v-3',
  ban: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM4.9 4.9l14.2 14.2',
  chevl: 'M15 18l-6-6 6-6',
  chevr: 'M9 18l6-6-6-6',
  ext: 'M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6M15 3h6v6M10 14L21 3',
  eye: 'M1 12s4-8 11-8 11 8 11 8-4 8-11 8S1 12 1 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
};
export function Icon({ name, className = '' }) {
  return (
    <svg className={`ic ${className}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={PATHS[name] || PATHS.shield} />
    </svg>
  );
}

export function Logo({ size = 36 }) {
  return (
    <div className="brand">
      <img className="logo" src={`${import.meta.env.BASE_URL}logo.png`} style={{ height: size + 6 }} alt="OriginEdge Technologies" />
      <small>Hiring</small>
    </div>
  );
}

export function Modal({ children, onClose }) {
  useEffect(() => {
    const k = (e) => e.key === 'Escape' && onClose?.();
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onClose]);
  return (
    <div id="modal">
      <div className="card" role="dialog" aria-modal="true">{children}</div>
    </div>
  );
}

export function Toaster() {
  const [msg, setMsg] = useState('');
  useEffect(() => {
    let t;
    const on = (e) => {
      setMsg(e.detail);
      clearTimeout(t);
      t = setTimeout(() => setMsg(''), 3500);
    };
    window.addEventListener('oe-toast', on);
    return () => window.removeEventListener('oe-toast', on);
  }, []);
  return msg ? <div id="toast" role="status">{msg}</div> : null;
}

export const fmtTime = (ms) => {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};
export const fmtDate = (d) => (d ? new Date(d).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }) : '—');

export function StatusPill({ status }) {
  const map = {
    invited: ['', 'Not started'],
    in_progress: ['warn', 'In progress'],
    submitted: ['ok', 'Submitted'],
    terminated: ['bad', 'Closed: violations'],
  };
  const [cls, label] = map[status] || ['', status];
  return <span className={`pill ${cls}`}>{label}</span>;
}

export function VerdictPill({ v }) {
  if (!v) return <span className="mut">Pending</span>;
  return <span className={`pill ${v === 'Shortlist' ? 'ok' : v === 'Reject' ? 'bad' : 'warn'}`}>{v}</span>;
}

export function Gauge({ value }) {
  const ticks = [0, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100];
  return (
    <div className="gauge" aria-label={`Integrity ${value} percent`}>
      {ticks.map((v) => (
        <span key={v} style={{ left: `${v}%` }} />
      ))}
      {[0, 50, 100].map((v) => (
        <em key={'l' + v} style={{ left: `${v}%` }}>
          {v}
        </em>
      ))}
      <div className="ptr" style={{ left: `${value}%` }} />
    </div>
  );
}

// Page controls for long lists: slice with pageSlice(), show <Pager/> under it.
export const PAGE_SIZE = 10;
export function Pager({ page, total, size = PAGE_SIZE, onPage }) {
  const pages = Math.max(1, Math.ceil(total / size));
  if (total <= size) return null;
  const from = (page - 1) * size + 1;
  const to = Math.min(total, page * size);
  return (
    <div className="row pager" style={{ justifyContent: 'space-between', marginTop: 12 }}>
      <small className="mut">{from}–{to} of {total}</small>
      <div className="row">
        <button className="btn sm" disabled={page <= 1} onClick={() => onPage(page - 1)}>‹ Previous</button>
        <small>Page {page} of {pages}</small>
        <button className="btn sm" disabled={page >= pages} onClick={() => onPage(page + 1)}>Next ›</button>
      </div>
    </div>
  );
}

// Adds the illustrated page background while the page is mounted.
export function useIllustration() {
  useEffect(() => {
    document.body.classList.add('illus');
    return () => document.body.classList.remove('illus');
  }, []);
}

export const LINKEDIN_URL = 'https://www.linkedin.com/company/originedgetechnologies/posts/';

export function LinkedInBadge() {
  return (
    <svg viewBox="0 0 24 24" width="40" height="40" aria-hidden="true">
      <rect width="24" height="24" rx="4" fill="#0a66c2" />
      <path fill="#fff" d="M6.5 9.5h2.4V18H6.5zM7.7 5.8a1.4 1.4 0 1 1 0 2.8 1.4 1.4 0 0 1 0-2.8zM10.6 9.5h2.3v1.2c.4-.7 1.3-1.4 2.6-1.4 2.6 0 3.1 1.7 3.1 3.9V18h-2.4v-4.2c0-1 0-2.2-1.4-2.2s-1.6 1.1-1.6 2.2V18h-2.4z" />
    </svg>
  );
}

// Recruitment progress. state: ready | progress | submitted | scheduled
export function Stepper({ state = 'ready', done = false }) {
  const first = { ready: 'Ready to start', progress: 'In progress', submitted: 'Submitted · Result awaited', scheduled: 'Scheduled' }[state];
  const steps = [['Assessment Round', first], ['Role-Based Interview', 'Pending'], ['HR Round', 'Pending']];
  return (
    <ol className={`stepper ${done ? 'sdone' : ''}`}>
      {steps.map(([t, s], i) => (
        <li key={t} className={i === 0 ? (state === 'submitted' ? 'done' : 'now') : ''}>
          <span className="dot">{i === 0 && state === 'submitted' ? <Icon name="check" /> : done ? '' : i + 1}</span>
          <span><b>{t}</b><small className={i === 0 ? 'cur' : ''}>{s}</small></span>
        </li>
      ))}
    </ol>
  );
}
