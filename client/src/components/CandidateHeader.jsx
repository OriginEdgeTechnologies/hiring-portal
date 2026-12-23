import { NavLink } from 'react-router-dom';
import { useAuth } from '../auth.jsx';
import { Logo } from './ui.jsx';

export default function CandidateHeader() {
  const { user, logout } = useAuth();
  return (
    <header className="top ctop cand">
      <Logo />
      <span className="sp" />
      <NavLink className="ctab" to="/my-tests">My Recruitment</NavLink>
      <span className="vsep" />
      <span className="who"><span className="av">{user.name?.[0]?.toUpperCase()}</span><b>{user.name}</b></span>
      <span className="vsep" />
      <button className="btn sm" onClick={logout}>Log out</button>
    </header>
  );
}
