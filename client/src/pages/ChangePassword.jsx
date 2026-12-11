import { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { useAuth, HOME } from '../auth.jsx';
import { Logo } from '../components/ui.jsx';

export default function ChangePassword() {
  const { user, loading, changePassword, logout } = useAuth();
  const nav = useNavigate();
  const [f, setF] = useState({ current: '', p1: '', p2: '' });
  const [err, setErr] = useState('');
  if (loading) return null;
  if (!user) return <Navigate to="/login" replace />;

  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const submit = async (e) => {
    e.preventDefault();
    setErr('');
    if (f.p1 !== f.p2) return setErr('The two new passwords do not match');
    try {
      const u = await changePassword(f.current, f.p1);
      nav(HOME[u.role], { replace: true });
    } catch (e2) {
      setErr(e2.message);
    }
  };

  return (
    <div className="band">
      <div className="wrap card" style={{ maxWidth: 520 }}>
        <div style={{ marginBottom: 16 }}><Logo /></div>
        <h1 style={{ fontSize: 32 }}>{user.mustChangePassword ? 'Set your password' : 'Change password'}</h1>
        <p className="mut">{user.mustChangePassword ? 'You signed in with the temporary password from your email. Choose your own to continue.' : ''}</p>
        <form onSubmit={submit}>
          <div className="field">
            <label htmlFor="cp">{user.mustChangePassword ? 'Temporary password (from the email)' : 'Current password'}</label>
            <input id="cp" type="password" required value={f.current} onChange={set('current')} autoComplete="current-password" />
          </div>
          <div className="field">
            <label htmlFor="np">New password (at least 8 characters)</label>
            <input id="np" type="password" minLength={8} required value={f.p1} onChange={set('p1')} autoComplete="new-password" />
          </div>
          <div className="field">
            <label htmlFor="np2">Confirm new password</label>
            <input id="np2" type="password" minLength={8} required value={f.p2} onChange={set('p2')} autoComplete="new-password" />
          </div>
          {err && <p className="err">{err}</p>}
          <div className="row">
            <button className="btn pri">Save and continue</button>
            <span className="sp" />
            <button type="button" className="btn sm" onClick={logout}>Log out</button>
          </div>
        </form>
      </div>
    </div>
  );
}
