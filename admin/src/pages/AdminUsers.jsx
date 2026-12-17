import { useEffect, useState, useCallback } from 'react';
import { Plus, Pencil, Trash2 } from 'lucide-react';
import api, { errMsg } from '../api';
import { useAuth } from '../auth/AuthContext';
import { Modal, Badge, Pager, fmtDate } from '../components/ui';
import { confirmBox, alertBox } from '../components/Dialog';

const empty = { name: '', email: '', phone: '', password: '', role: '', isActive: true };

export default function AdminUsers() {
  const { can, admin: me, allCompanies, companies } = useAuth();
  const [roles, setRoles] = useState([]); // this company's roles, from the database
  useEffect(() => { api.get('/roles').then((r) => setRoles(r.data.roles)).catch(() => {}); }, []);
  const [data, setData] = useState({ items: [], total: 0, pages: 1 });
  const [q, setQ] = useState({ search: '', role: '', page: 1 });
  const [form, setForm] = useState(null); // null = closed
  const [error, setError] = useState('');

  const load = useCallback(() => {
    api.get('/admins', { params: q }).then((r) => setData(r.data)).catch((e) => setError(errMsg(e)));
  }, [q]);
  useEffect(() => { load(); }, [load]);

  const save = async (e) => {
    e.preventDefault(); setError('');
    try {
      if (form._id) await api.put(`/admins/${form._id}`, form);
      else await api.post('/admins', form);
      setForm(null); load();
    } catch (err) { setError(errMsg(err)); }
  };
  const remove = async (a) => {
    if (!(await confirmBox(`Delete ${a.name}? They will no longer be able to sign in.`, { title: 'Delete admin', okText: 'Delete', danger: true }))) return;
    try { await api.delete(`/admins/${a._id}`); load(); } catch (err) { alertBox(errMsg(err), { title: 'Could not delete' }); }
  };
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });

  return (
    <div className="card">
      <div className="toolbar">
        <input className="input" placeholder="Search name or email…" value={q.search} onChange={(e) => setQ({ ...q, search: e.target.value, page: 1 })} />
        <select className="input" style={{ maxWidth: 180 }} value={q.role} onChange={(e) => setQ({ ...q, role: e.target.value, page: 1 })}>
          <option value="">All roles</option>
          {roles.map((r) => <option key={r.key} value={r.key}>{r.name}</option>)}
        </select>
        <div className="spacer" />
        {can('admins', 'create') && <button className="btn orange" onClick={() => { setError(''); setForm(empty); }}><Plus size={16} /> Add User</button>}
      </div>
      {error && !form && <div className="error">{error}</div>}

      <div className="table-wrap">
        <table>
          <thead><tr><th>Name</th><th>Email</th><th>Role</th>{allCompanies && <th>Company</th>}<th>Status</th><th>Last login</th><th></th></tr></thead>
          <tbody>
            {data.items.length === 0 && <tr><td colSpan="7" className="empty">No admins found</td></tr>}
            {data.items.map((a) => (
              <tr key={a._id}>
                <td><b>{a.name}</b></td>
                <td>{a.email}</td>
                <td><Badge color="orange">{a.roleName}</Badge></td>
                {allCompanies && <td>{companies.find((c) => c._id === a.company)?.name || '-'}</td>}
                <td><Badge color={a.isActive ? 'green' : 'red'}>{a.isActive ? 'Active' : 'Disabled'}</Badge></td>
                <td>{fmtDate(a.lastLoginAt)}</td>
                <td>
                  <div className="actions">
                    {can('admins', 'edit') && <button className="btn ghost sm" onClick={() => { setError(''); setForm({ ...a, password: '' }); }}><Pencil size={13} /></button>}
                    {can('admins', 'delete') && a._id !== me.id && <button className="btn danger sm" onClick={() => remove(a)}><Trash2 size={13} /></button>}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Pager page={q.page} pages={data.pages} total={data.total} onPage={(page) => setQ({ ...q, page })} />

      {form && (
        <Modal title={form._id ? 'Edit User' : 'Add User'} onClose={() => setForm(null)}>
          <form onSubmit={save}>
            {error && <div className="error">{error}</div>}
            <div className="field"><label>Name</label><input className="input" value={form.name} onChange={set('name')} required /></div>
            <div className="field"><label>Email</label><input className="input" type="email" value={form.email} onChange={set('email')} required disabled={!!form._id} /></div>
            <div className="field"><label>Phone</label><input className="input" value={form.phone || ''} onChange={set('phone')} /></div>
            <div className="field"><label>{form._id ? 'New password (leave blank to keep)' : 'Password'}</label><input className="input" type="password" value={form.password} onChange={set('password')} required={!form._id} minLength={form._id ? 0 : 6} /></div>
            <div className="field"><label>Role</label>
              <select className="input" value={form.role} onChange={set('role')} required>
                <option value="" disabled>Choose a role…</option>
                {roles.map((r) => <option key={r.key} value={r.key}>{r.name}</option>)}
              </select>
            </div>
            {form._id && <label style={{ display: 'flex', gap: 8, marginBottom: 12 }}><input type="checkbox" checked={form.isActive} onChange={set('isActive')} /> Active</label>}
            <div className="modal-actions">
              <button type="button" className="btn ghost" onClick={() => setForm(null)}>Cancel</button>
              <button className="btn orange">Save</button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
