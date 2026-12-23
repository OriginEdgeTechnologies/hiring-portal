import { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { useAuth, HOME } from '../auth.jsx';
import { Icon, Logo, useIllustration } from '../components/ui.jsx';

export default function Login() {
  useIllustration();
  const { user, login } = useAuth();
  const nav = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [show, setShow] = useState(false); // show the password while typing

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
      <div className="login solo">
        <div className="card">
          <div style={{ marginBottom: 18 }}><Logo size={52} /></div>
          <h1>Sign in</h1>
          
          <form onSubmit={submit}>
            <div className="field">
              <label htmlFor="le">ID</label>
              <div className="ico-in"><Icon name="mail" /><input id="le" type="email" required autoComplete="username" placeholder="Your ID" value={email} onChange={(e) => setEmail(e.target.value)} /></div>
            </div>
            <div className="field">
              <label htmlFor="lp">Password</label>
              <div className="ico-in"><Icon name="lock" /><input id="lp" type={show ? 'text' : 'password'} required autoComplete="current-password" placeholder="Your password" value={password} onChange={(e) => setPassword(e.target.value)} />
                <button type="button" className="tog" onClick={() => setShow((v) => !v)} aria-label={show ? 'Hide password' : 'Show password'} title={show ? 'Hide password' : 'Show password'}><Icon name={show ? 'eyeoff' : 'eye'} /></button>
              </div>
            </div>
            {err && <p className="err">{err}</p>}
            <button className="btn pri" style={{ width: '100%' }} disabled={busy}>{busy ? 'Signing in…' : <><Icon name="lock" />Sign in</>}</button>
          </form>
        </div>
      </div>
    </div>
  );
}
