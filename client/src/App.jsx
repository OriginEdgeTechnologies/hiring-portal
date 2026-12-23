import { Navigate, NavLink, Outlet, Route, Routes } from 'react-router-dom';
import { useAuth, ROLE_LABEL, HOME } from './auth.jsx';
import CandidateHeader from './components/CandidateHeader.jsx';
import { Icon, Logo, Toaster, useIllustration } from './components/ui.jsx';
import Login from './pages/Login.jsx';
import ChangePassword from './pages/ChangePassword.jsx';
import Dashboard from './pages/admin/Dashboard.jsx';
import Tests from './pages/admin/Tests.jsx';
import Questions from './pages/admin/Questions.jsx';
import People from './pages/admin/People.jsx';
import Emails from './pages/admin/Emails.jsx';
import Results from './pages/Results.jsx';
import Report from './pages/Report.jsx';
import MyTests from './pages/candidate/MyTests.jsx';
import TakeTest from './pages/candidate/TakeTest.jsx';
import ResumeUpload from './pages/candidate/ResumeUpload.jsx';

const TABS = {
  admin: [['/dashboard', 'Dashboard', 'dashboard'], ['/tests', 'Tests', 'tests'], ['/questions', 'Question bank', 'questions'], ['/people', 'People', 'people'], ['/results', 'Results', 'results'], ['/emails', 'Emails', 'mail']],
  interviewer: [['/results', 'My candidates', 'people']],
  candidate: [['/my-tests', 'My tests', 'tests']],
};

// Authentication gate: signed in, and on their own password.
function RequireAuth() {
  const { user, loading } = useAuth();
  if (loading) return <div className="center">Loading…</div>;
  if (!user) return <Navigate to="/login" replace />;
  if (user.mustChangePassword) return <Navigate to="/change-password" replace />;
  return <Outlet />;
}

// Authorization gate: the role must hold at least one of the permissions.
function RequirePerm({ perms }) {
  const { can, user } = useAuth();
  if (!can(...perms)) {
    return (
      <div className="band">
        <div className="wrap card">
          <h2>403 · Not allowed</h2>
          <p className="mut">Your role ({ROLE_LABEL[user.role]}) does not have permission for this page.</p>
          <NavLink className="btn" to={HOME[user.role]}>Go to my home</NavLink>
        </div>
      </div>
    );
  }
  return <Outlet />;
}

// A candidate submits their resume before any test is shown.
function ResumeGate() {
  const { user } = useAuth();
  return user.needsResume ? <ResumeUpload /> : <Outlet />;
}

function CandidateBg() {
  useIllustration();
  return null;
}

function Shell() {
  const { user, logout } = useAuth();
  if (user.role === 'candidate') {
    return (
      <>
        <CandidateBg />
        <CandidateHeader />
        <Outlet />
      </>
    );
  }
  return (
    <>
      <header className="top">
        <Logo />
        <span className="sp" />
        <span className="who"><span className="av">{user.name?.[0]?.toUpperCase()}</span>{user.name}</span>
        <span className="pill info">{ROLE_LABEL[user.role]}</span>
        <button className="btn sm" onClick={logout}><Icon name="logout" />Log out</button>
      </header>
      <nav className="tabs">
        {TABS[user.role].map(([to, label, icon]) => (
          <NavLink key={to} to={to}><Icon name={icon} />{label}</NavLink>
        ))}
      </nav>
      <Outlet />
    </>
  );
}

function Home() {
  const { user } = useAuth();
  return <Navigate to={user ? HOME[user.role] : '/login'} replace />;
}

export default function App() {
  return (
    <>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/change-password" element={<ChangePassword />} />
        <Route element={<RequireAuth />}>
          {/* The exam runs outside the shell, full screen */}
          <Route element={<RequirePerm perms={['test.take_own']} />}>
            <Route element={<ResumeGate />}>
              <Route path="/test/:id" element={<TakeTest />} />
            </Route>
          </Route>
          <Route element={<Shell />}>
            <Route element={<RequirePerm perms={['results.view_all']} />}>
              <Route path="/dashboard" element={<Dashboard />} />
            </Route>
            <Route element={<RequirePerm perms={['tests.manage']} />}>
              <Route path="/tests" element={<Tests />} />
            </Route>
            <Route element={<RequirePerm perms={['questions.manage']} />}>
              <Route path="/questions" element={<Questions />} />
            </Route>
            <Route element={<RequirePerm perms={['users.manage']} />}>
              <Route path="/people" element={<People />} />
            </Route>
            <Route element={<RequirePerm perms={['emails.view']} />}>
              <Route path="/emails" element={<Emails />} />
            </Route>
            <Route element={<RequirePerm perms={['results.view_all', 'results.view_assigned']} />}>
              <Route path="/results" element={<Results />} />
              <Route path="/report/:id" element={<Report />} />
            </Route>
            <Route element={<RequirePerm perms={['test.take_own']} />}>
              <Route element={<ResumeGate />}>
                <Route path="/my-tests" element={<MyTests />} />
              </Route>
            </Route>
          </Route>
        </Route>
        <Route path="*" element={<Home />} />
      </Routes>
      <Toaster />
    </>
  );
}
