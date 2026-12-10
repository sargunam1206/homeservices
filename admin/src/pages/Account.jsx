import { useState } from 'react';
import api, { errMsg } from '../api';
import { useAuth } from '../auth/AuthContext';
import { Badge, ROLE_LABEL } from '../components/ui';
import { MODULE_LABEL } from '../moduleLabels';

export function Profile() {
  const { admin, setAdmin } = useAuth();
  const [f, setF] = useState({ name: admin.name, phone: admin.phone || '' });
  const [msg, setMsg] = useState({ t: '', m: '' });
  const save = async (e) => {
    e.preventDefault();
    try { const { data } = await api.put('/auth/profile', f); setAdmin(data.admin); setMsg({ t: 'ok', m: 'Profile updated' }); }
    catch (x) { setMsg({ t: 'error', m: errMsg(x) }); }
  };
  return (
    <div className="grid-2">
      <form className="card" onSubmit={save}>
        <h3 style={{ color: 'var(--navy)', marginBottom: 14 }}>My profile</h3>
        {msg.m && <div className={msg.t}>{msg.m}</div>}
        <div className="field"><label>Name</label><input className="input" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} required /></div>
        <div className="field"><label>Email</label><input className="input" value={admin.email} disabled /></div>
        <div className="field"><label>Phone</label><input className="input" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} /></div>
        <div className="field"><label>Role</label><div><Badge color="orange">{ROLE_LABEL[admin.role]}</Badge></div></div>
        <button className="btn orange">Save changes</button>
      </form>
      <div className="card">
        <h4 style={{ color: 'var(--navy)', marginBottom: 10 }}>What you can do</h4>
        {Object.entries(admin.permissions).map(([m, acts]) => (
          <div key={m} style={{ padding: '5px 0', borderBottom: '1px solid var(--line)' }}>
            <b>{MODULE_LABEL[m] || m}</b><span className="sub">{acts.join(', ')}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function ChangePassword() {
  const [f, setF] = useState({ currentPassword: '', newPassword: '', confirm: '' });
  const [msg, setMsg] = useState({ t: '', m: '' });
  const save = async (e) => {
    e.preventDefault();
    if (f.newPassword !== f.confirm) return setMsg({ t: 'error', m: 'New passwords do not match' });
    try {
      await api.post('/auth/change-password', { currentPassword: f.currentPassword, newPassword: f.newPassword });
      setF({ currentPassword: '', newPassword: '', confirm: '' }); setMsg({ t: 'ok', m: 'Password updated' });
    } catch (x) { setMsg({ t: 'error', m: errMsg(x) }); }
  };
  return (
    <form className="card" onSubmit={save} style={{ maxWidth: 420 }}>
      <h3 style={{ color: 'var(--navy)', marginBottom: 14 }}>Change password</h3>
      {msg.m && <div className={msg.t}>{msg.m}</div>}
      {[['currentPassword', 'Current password'], ['newPassword', 'New password (min 6 characters)'], ['confirm', 'Confirm new password']].map(([k, l]) => (
        <div className="field" key={k}><label>{l}</label><input className="input" type="password" value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} required minLength={k === 'currentPassword' ? 1 : 6} /></div>
      ))}
      <button className="btn orange">Update password</button>
    </form>
  );
}
