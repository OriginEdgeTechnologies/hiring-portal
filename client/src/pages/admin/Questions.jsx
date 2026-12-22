import { useEffect, useState } from 'react';
import { api, toast } from '../../api.js';
import { useJobRoles, JobRolesModal } from '../../components/JobRoles.jsx';
import CsvImport from '../../components/CsvImport.jsx';
import { Icon } from '../../components/ui.jsx';

export default function Questions() {
  const JOB_ROLES = useJobRoles();
  const [role, setRole] = useState('');
  const [rolesOpen, setRolesOpen] = useState(false);
  const [list, setList] = useState([]);
  const blank = { tech: '', type: 'mcq', text: '', options: ['', '', '', ''], answerIndex: 0, marks: 1 };
  const [f, setF] = useState(blank);
  const [err, setErr] = useState('');
  const [sel, setSel] = useState([]); // ticked question ids
  const [techF, setTechF] = useState(''); // technology filter

  const load = () => !role ? setList([]) : api(`/admin/questions?role=${encodeURIComponent(role)}`).then((l) => { setList(l); setSel([]); });
  useEffect(() => { if (JOB_ROLES.length && !JOB_ROLES.includes(role)) setRole(JOB_ROLES[0]); }, [JOB_ROLES, role]);
  useEffect(() => { setTechF(''); load(); }, [role]);
  const techs = [...new Set(list.map((q) => q.tech).filter(Boolean))].sort();
  const all = list;
  const shown = techF ? all.filter((q) => q.tech === techF) : all;

  const submit = async (e) => {
    e.preventDefault();
    setErr('');
    try {
      await api('/admin/questions', { method: 'POST', body: { ...f, role } });
      toast('Question added');
      setF({ ...blank, tech: f.tech, type: f.type });
      load();
    } catch (e2) {
      setErr(e2.message);
    }
  };
  const del = async (id) => {
    if (!window.confirm('Delete this question and its answer?')) return;
    await api(`/admin/questions/${id}`, { method: 'DELETE' });
    toast('Question deleted');
    load();
  };
  const WARN = ' Tests already taken keep their scores, but deleted questions will no longer show in their reports. This cannot be undone.';
  const delMany = async (body, what) => {
    if (!window.confirm(`Delete ${what}?${WARN}`)) return;
    try {
      const d = await api('/admin/questions/delete-many', { method: 'POST', body });
      toast(`${d.deleted} question${d.deleted === 1 ? '' : 's'} deleted`);
      load();
    } catch (e2) {
      toast(e2.message);
    }
  };
  const allTicked = shown.length > 0 && shown.every((q) => sel.includes(q._id));
  const toggleOne = (id) => setSel((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));

  return (
    <div className="band">
      {rolesOpen && <JobRolesModal onClose={() => setRolesOpen(false)} />}
      <div className="wrap g2" style={{ alignItems: 'start' }}>
        <div className="card">
          <div className="row">
            <h2 className="sp"><Icon name="questions" />Question bank</h2>
            <button className="btn sm" onClick={() => setRolesOpen(true)}><Icon name="plus" />Add job role</button>
            <select style={{ width: 'auto' }} value={role} onChange={(e) => setRole(e.target.value)} aria-label="Job role">
              {JOB_ROLES.map((r) => <option key={r}>{r}</option>)}
            </select>
          </div>
          <div className="row" style={{ marginBottom: 6 }}>
            <p className="mut sp" style={{ fontSize: 14, margin: 0 }}>{techF ? `${shown.length} of ${list.length} questions` : `${list.length} questions`} for {role}</p>
            <select style={{ width: 'auto' }} value={techF} onChange={(e) => { setTechF(e.target.value); setSel([]); }} aria-label="Technology">
              <option value="">All technologies</option>
              {techs.map((t) => <option key={t} value={t}>{t} ({list.filter((q) => q.tech === t).length})</option>)}
            </select>
          </div>
          {shown.length > 0 && (
            <div className="row" style={{ marginBottom: 12 }}>
              <label className="chk"><input type="checkbox" checked={allTicked} onChange={() => setSel(allTicked ? [] : shown.map((q) => q._id))} /><b>Select all {shown.length}</b></label>
              <span className="sp" />
              <button className="btn sm" disabled={!sel.length} onClick={() => delMany({ ids: sel }, `${sel.length} selected question${sel.length === 1 ? '' : 's'}`)}>Delete selected ({sel.length})</button>
              <button className="btn sm" style={{ color: 'var(--bad)', borderColor: 'var(--bad)' }} onClick={() => (techF ? delMany({ ids: shown.map((q) => q._id) }, `ALL ${shown.length} ${techF} questions`) : delMany({ role, all: true }, `ALL ${list.length} questions for ${role}`))}>Delete all {shown.length}</button>
            </div>
          )}
          {shown.map((q, qi) => (
            <div className="ans" key={q._id}>
              <div className="row">
                <input type="checkbox" style={{ width: 18, minHeight: 18, accentColor: 'var(--ac)' }} checked={sel.includes(q._id)} onChange={() => toggleOne(q._id)} aria-label="Select question" />
                <b className="mut">{qi + 1}.</b>
                <span className="pill">{q.tech}</span>
                <span className="pill">{q.type === 'mcq' ? 'Multiple choice' : `Written · ${q.marks} marks`}</span>
                <span className="sp" />
                <button className="btn sm" onClick={() => del(q._id)}>Delete</button>
              </div>
              <p style={{ margin: '8px 0 4px' }}>{q.text}</p>
              {q.type === 'mcq' && (
                <small>
                  {q.options.map((o, i) => (
                    <span key={i}>{i > 0 && ' · '}{i === q.answerIndex ? <b style={{ color: 'var(--ok)' }}>{o}</b> : o}</span>
                  ))}
                </small>
              )}
            </div>
          ))}
        </div>
        <div style={{ display: 'grid', gap: 16 }}>
        <CsvImport
          title="Import interview questions from CSV"
          hint={`Columns: role (optional, defaults to ${role}), tech, type (mcq or text), question, option1 to option6, answer (1, 2, 3… or A, B, C… or the option text), marks.`}
          sampleName="questions-sample.csv"
          sampleText={`role,tech,type,question,option1,option2,option3,option4,answer,marks\n${role},Node.js,mcq,Which keyword declares a block-scoped variable?,var,let,function,define,2,1\n${role},Node.js,text,Explain the event loop in Node.js.,,,,,,5\n`}
          onImport={async (rows) => {
            const d = await api('/admin/questions/bulk', { method: 'POST', body: { rows, defaultRole: role } });
            load();
            return d;
          }}
        />
        <div className="card">
          <h2>Add a question to {role}</h2>
          <form onSubmit={submit}>
            <div className="field"><label htmlFor="qt">Technology / topic</label><input id="qt" required list="techlist" value={f.tech} onChange={(e) => setF({ ...f, tech: e.target.value })} placeholder="Pick one or type a new technology" /><datalist id="techlist">{techs.map((t) => <option key={t} value={t} />)}</datalist></div>
            <div className="field">
              <label htmlFor="qty">Type</label>
              <select id="qty" value={f.type} onChange={(e) => setF({ ...f, type: e.target.value })}>
                <option value="mcq">Multiple choice (auto-graded)</option>
                <option value="text">Written answer (interviewer grades)</option>
              </select>
            </div>
            <div className="field"><label htmlFor="qq">Question</label><textarea id="qq" required value={f.text} onChange={(e) => setF({ ...f, text: e.target.value })} /></div>
            {f.type === 'mcq' && (
              <>
                {f.options.map((o, i) => (
                  <div className="field" key={i}>
                    <label htmlFor={`o${i}`}>Option {i + 1}</label>
                    <input id={`o${i}`} value={o} onChange={(e) => setF({ ...f, options: f.options.map((x, j) => (j === i ? e.target.value : x)) })} />
                  </div>
                ))}
                <div className="field">
                  <label htmlFor="qa">Correct option</label>
                  <select id="qa" value={f.answerIndex} onChange={(e) => setF({ ...f, answerIndex: Number(e.target.value) })}>
                    {[0, 1, 2, 3].map((i) => <option key={i} value={i}>Option {i + 1}</option>)}
                  </select>
                </div>
              </>
            )}
            <div className="field"><label htmlFor="qm">Marks</label><input id="qm" type="number" min="1" value={f.marks} onChange={(e) => setF({ ...f, marks: e.target.value })} /></div>
            {err && <p className="err">{err}</p>}
            <button className="btn pri">Add question</button>
          </form>
        </div>
        </div>
      </div>
    </div>
  );
}
