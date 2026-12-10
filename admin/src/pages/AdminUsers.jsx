import { useEffect, useState, useCallback } from 'react';
import { Plus, Pencil, Trash2 } from 'lucide-react';
import api, { errMsg } from '../api';
import { useAuth } from '../auth/AuthContext';
import { Modal, Badge, Pager, fmtDate, ROLE_LABEL } from '../components/ui';

const empty = { name: '', email: '', phone: '', password: '', role: 'support', isActive: true };

export default function AdminUsers() {
  const { can, admin: me } = useAuth();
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
    if (!confirm(`Delete ${a.name}?`)) return;
    try { await api.delete(`/admins/${a._id}`); load(); } catch (err) { alert(errMsg(err)); }
  };
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });

  return (
    <div className="card">
      <div className="toolbar">
        <input className="input" placeholder="Search name or email…" value={q.search} onChange={(e) => setQ({ ...q, search: e.target.value, page: 1 })} />
        <select className="input" style={{ maxWidth: 180 }} value={q.role} onChange={(e) => setQ({ ...q, role: e.target.value, page: 1 })}>
          <option value="">All roles</option>
          {Object.entries(ROLE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        <div className="spacer" />
        {can('admins', 'create') && <button className="btn orange" onClick={() => { setError(''); setForm(empty); }}><Plus size={16} /> Add Admin</button>}
      </div>
      {error && !form && <div className="error">{error}</div>}

      <div className="table-wrap">
        <table>
          <thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Status</th><th>Last login</th><th></th></tr></thead>
          <tbody>
            {data.items.length === 0 && <tr><td colSpan="6" className="empty">No admins found</td></tr>}
            {data.items.map((a) => (
              <tr key={a._id}>
                <td><b>{a.name}</b></td>
                <td>{a.email}</td>
                <td><Badge color="orange">{ROLE_LABEL[a.role]}</Badge></td>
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
        <Modal title={form._id ? 'Edit Admin' : 'Add Admin'} onClose={() => setForm(null)}>
          <form onSubmit={save}>
            {error && <div className="error">{error}</div>}
            <div className="field"><label>Name</label><input className="input" value={form.name} onChange={set('name')} required /></div>
            <div className="field"><label>Email</label><input className="input" type="email" value={form.email} onChange={set('email')} required disabled={!!form._id} /></div>
            <div className="field"><label>Phone</label><input className="input" value={form.phone || ''} onChange={set('phone')} /></div>
            <div className="field"><label>{form._id ? 'New password (leave blank to keep)' : 'Password'}</label><input className="input" type="password" value={form.password} onChange={set('password')} required={!form._id} minLength={form._id ? 0 : 6} /></div>
            <div className="field"><label>Role</label>
              <select className="input" value={form.role} onChange={set('role')}>
                {Object.entries(ROLE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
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
