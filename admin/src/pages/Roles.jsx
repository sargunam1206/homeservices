import { Fragment, useEffect, useState, useCallback } from 'react';
import { Plus, Pencil, Trash2, Eye, ShieldCheck } from 'lucide-react';
import api, { errMsg } from '../api';
import { useAuth } from '../auth/AuthContext';
import { Modal, Badge } from '../components/ui';
import { confirmBox, alertBox } from '../components/Dialog';

const ACTION_LABEL = { view: 'View', create: 'Add', edit: 'Edit', delete: 'Delete' };

// the table of modules x actions; readOnly just shows it
function Matrix({ modules, actions, value, onChange, readOnly }) {
  const set = (m, a, on) => {
    const cur = new Set(value[m] || []);
    if (on) { cur.add(a); if (a !== 'view') cur.add('view'); } else { cur.delete(a); if (a === 'view') cur.clear(); }
    const next = { ...value, [m]: actions.filter((x) => cur.has(x)) };
    if (!next[m].length) delete next[m];
    onChange(next);
  };
  const setAll = (m, on) => { const next = { ...value }; if (on) next[m] = [...actions]; else delete next[m]; onChange(next); };
  const groups = [...new Set(modules.map((m) => m.group))];
  return (
    <div className="matrix-wrap">
      <table className="matrix">
        <thead><tr><th>Module</th><th>Everything</th>{actions.map((a) => <th key={a}>{ACTION_LABEL[a]}</th>)}</tr></thead>
        <tbody>
          {groups.map((g) => (
            <Fragment key={g}>
              <tr className="matrix-group"><td colSpan={actions.length + 2}>{g}</td></tr>
              {modules.filter((m) => m.group === g).map((m) => {
                const cur = value[m.key] || [];
                return (
                  <tr key={m.key}>
                    <td>{m.label}</td>
                    <td><input type="checkbox" disabled={readOnly} checked={cur.length === actions.length} onChange={(e) => setAll(m.key, e.target.checked)} /></td>
                    {actions.map((a) => <td key={a}><input type="checkbox" disabled={readOnly} checked={cur.includes(a)} onChange={(e) => set(m.key, a, e.target.checked)} /></td>)}
                  </tr>
                );
              })}
            </Fragment>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function Roles() {
  const { admin, allCompanies } = useAuth();
  const [data, setData] = useState({ roles: [], modules: [], actions: [], canManage: false });
  const [form, setForm] = useState(null); // { key?, name, description, permissions, readOnly }
  const [error, setError] = useState('');
  const load = useCallback(() => { api.get('/roles').then((r) => setData(r.data)).catch((e) => setError(errMsg(e))); }, []);
  useEffect(() => { load(); }, [load]);
  const canManage = data.canManage && !allCompanies;

  const save = async (e) => {
    e.preventDefault(); setError('');
    try {
      const body = { name: form.name, description: form.description, permissions: form.permissions };
      if (form.key) await api.put(`/roles/${form.key}`, body); else await api.post('/roles', body);
      setForm(null); load();
    } catch (err) { setError(errMsg(err)); }
  };
  const remove = async (r) => {
    if (!(await confirmBox(`Delete the role "${r.name}"?`, { title: 'Delete role', okText: 'Delete', danger: true }))) return;
    try { await api.delete(`/roles/${r.key}`); load(); } catch (err) { alertBox(errMsg(err), { title: 'Could not delete' }); }
  };
  const summary = (r) => { const n = Object.keys(r.permissions).length; return `${n} of ${data.modules.length} modules`; };

  return (
    <div className="card">
      <div className="toolbar">
        <div className="muted">Roles decide what each user can see and do. {canManage ? 'Add, change or remove roles to suit your team.' : data.canManage ? 'Choose a company at the top to change its roles.' : 'Only a company admin can change roles.'}</div>
        <div className="spacer" />
        {canManage && <button className="btn orange" onClick={() => { setError(''); setForm({ name: '', description: '', permissions: {} }); }}><Plus size={16} /> Add Role</button>}
      </div>
      {error && !form && <div className="error">{error}</div>}
      {allCompanies && <div className="notice">Choose a company at the top to see its roles.</div>}
      <div className="role-grid">
        {data.roles.map((r) => (
          <div key={r.key} className="role-card">
            <div className="row-flex" style={{ justifyContent: 'space-between' }}>
              <b style={{ color: 'var(--navy)' }}>{r.isSystem && <ShieldCheck size={15} style={{ verticalAlign: -2, marginRight: 4 }} />}{r.name}</b>
              {r.isSystem && <Badge color="green">Built in</Badge>}
            </div>
            <p className="muted" style={{ minHeight: 36, margin: '6px 0' }}>{r.description || 'No description'}</p>
            <small className="muted">{summary(r)} · {r.users} user{r.users === 1 ? '' : 's'}</small>
            <div className="actions" style={{ marginTop: 10 }}>
              <button className="btn ghost sm" onClick={() => { setError(''); setForm({ ...r, readOnly: true }); }}><Eye size={13} /> View access</button>
              {canManage && !r.isSystem && <button className="btn ghost sm" onClick={() => { setError(''); setForm({ ...r }); }}><Pencil size={13} /> Edit</button>}
              {canManage && !r.isSystem && <button className="btn danger sm" onClick={() => remove(r)}><Trash2 size={13} /></button>}
            </div>
          </div>
        ))}
      </div>

      {form && (
        <Modal wide title={form.readOnly ? form.name : form.key ? 'Edit Role' : 'Add Role'} onClose={() => setForm(null)}>
          <form onSubmit={save}>
            {error && <div className="error">{error}</div>}
            {!form.readOnly && (
              <div className="form-grid">
                <div className="field"><label>Role name *</label><input className="input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required autoFocus /></div>
                <div className="field"><label>Description</label><input className="input" value={form.description || ''} onChange={(e) => setForm({ ...form, description: e.target.value })} /></div>
              </div>
            )}
            <Matrix modules={data.modules} actions={data.actions} value={form.permissions} readOnly={form.readOnly} onChange={(permissions) => setForm({ ...form, permissions })} />
            <small className="muted">Only the modules your company has are listed. Adding, editing or deleting always includes viewing.</small>
            <div className="modal-actions">
              <button type="button" className="btn ghost" onClick={() => setForm(null)}>{form.readOnly ? 'Close' : 'Cancel'}</button>
              {!form.readOnly && <button className="btn orange">Save role</button>}
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
