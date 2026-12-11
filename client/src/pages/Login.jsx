import { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { useAuth, HOME } from '../auth.jsx';
import { Icon, Logo } from '../components/ui.jsx';

const ROLE_INFO = [
  ['Company admin', 'briefcase', ['Builds tests per job role', 'Manages the question bank', 'Adds people; login details are emailed', 'Invites candidates', 'Sees all results']],
  ['Interviewer', 'eye', ['Sees only tests assigned to them', 'Grades written answers', 'Reviews timeline and snapshots', 'Records the verdict']],
  ['Candidate', 'user', ['Sees only their own invites', 'Takes the proctored test', 'Never sees answers or scores']],
];

export default function Login() {
  const { user, login } = useAuth();
  const nav = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  if (user) return <Navigate to={user.mustChangePassword ? '/change-password' : HOME[user.role]} replace />;

  const submit = async (e) => {
    e.preventDefault();
    setErr('');
    setBusy(true);
    try {
      const u = await login(email, password);
      nav(u.mustChangePassword ? '/change-password' : HOME[u.role], { replace: true });
    } catch (e2) {
      setErr(e2.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="band">
      <div className="login">
        <div className="card">
          <div style={{ marginBottom: 18 }}><Logo /></div>
          <h1>Sign in</h1>
          <p className="mut">Sign in with your email address. Your password is your registered phone number.</p>
          <form onSubmit={submit}>
            <div className="field">
              <label htmlFor="le">Email (your ID)</label>
              <div className="ico-in"><Icon name="mail" /><input id="le" type="email" required autoComplete="username" placeholder="you@example.com" value={email} onChange={(e) => setEmail(e.target.value)} /></div>
            </div>
            <div className="field">
              <label htmlFor="lp">Password (phone number)</label>
              <div className="ico-in"><Icon name="lock" /><input id="lp" type="password" required autoComplete="current-password" placeholder="Phone number" value={password} onChange={(e) => setPassword(e.target.value)} /></div>
            </div>
            {err && <p className="err">{err}</p>}
            <button className="btn pri" style={{ width: '100%' }} disabled={busy}>{busy ? 'Signing in…' : <><Icon name="lock" />Sign in</>}</button>
          </form>
        </div>
        <div className="panel">
          <h2><Icon name="shield" /> Every attempt gets an integrity reading</h2>
          <p className="mut">Tab switches, focus loss, fullscreen exits, camera changes and blocked shortcuts are timestamped. Tests close automatically at the violation limit.</p>
          <div className="scale" aria-hidden="true">
            {[0, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100].map((v) => (
              <span key={v} style={{ left: `${v}%`, height: v % 50 ? 14 : 28 }} />
            ))}
            <div className="ptr" />
          </div>
          <div className="roles">
            {ROLE_INFO.map(([title, icon, items]) => (
              <div className="role" key={title}>
                <h3><Icon name={icon} />{title}</h3>
                <ul>{items.map((i) => <li key={i}>{i}</li>)}</ul>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
