import { useEffect, useState } from 'react';
import { api, toast } from '../api.js';
import { Icon, Modal } from './ui.jsx';

// Job roles are kept on the server and added by the admin. One shared list for every page.
let cache = null;
const subs = new Set();
const publish = (list) => { cache = list; subs.forEach((f) => f(list)); };
export const reloadRoles = () => api('/admin/job-roles').then(publish).catch(() => {});

export function useJobRoles() {
  const [roles, setRoles] = useState(cache || []);
  useEffect(() => {
    subs.add(setRoles);
    reloadRoles();
    return () => subs.delete(setRoles);
  }, []);
  return roles;
}

export function JobRolesModal({ onClose }) {
  const roles = useJobRoles();
  const [name, setName] = useState('');
  const [err, setErr] = useState('');
  const add = async (e) => {
    e.preventDefault();
    setErr('');
    try {
      publish(await api('/admin/job-roles', { method: 'POST', body: { name } }));
      toast(`Job role "${name.trim()}" added`);
      setName('');
    } catch (e2) { setErr(e2.message); }
  };
  const del = async (r) => {
    if (!window.confirm(`Remove the job role "${r}"?`)) return;
    try { publish(await api(`/admin/job-roles/${encodeURIComponent(r)}`, { method: 'DELETE' })); } catch (e2) { toast(e2.message); }
  };
  return (
    <Modal onClose={onClose}>
      <h2><Icon name="plus" />Job roles</h2>
      <form onSubmit={add} className="row" style={{ marginBottom: 12 }}>
        <input className="sp" required autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="New job role, e.g. Sales Executive" aria-label="New job role" maxLength={40} />
        <button className="btn pri"><Icon name="plus" />Add</button>
      </form>
      {err && <p className="err">{err}</p>}
      <div style={{ maxHeight: 320, overflow: 'auto' }}>
        {roles.map((r) => (
          <div className="row" key={r} style={{ padding: '6px 0', borderBottom: '1px solid var(--ln)' }}>
            <span className="sp">{r}</span>
            <button className="btn sm" onClick={() => del(r)}>Remove</button>
          </div>
        ))}
        {!roles.length && <p className="mut">No job roles yet. Add the first one above.</p>}
      </div>
      <small className="mut">A job role can be removed only when no question, test or person uses it.</small>
      <div className="row" style={{ marginTop: 12 }}><button className="btn" onClick={onClose}>Close</button></div>
    </Modal>
  );
}
