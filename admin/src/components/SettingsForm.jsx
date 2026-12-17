import { useEffect, useState } from 'react';
import api, { errMsg } from '../api';
import { useAuth } from '../auth/AuthContext';

// fields: [{ name, label, type: 'number'|'text'|'toggle', hint, suffix }]
export default function SettingsForm({ group, module, fields, title, note }) {
  const { can } = useAuth();
  const [v, setV] = useState(null);
  const [msg, setMsg] = useState({ type: '', text: '' });
  const editable = can(module, 'edit');

  useEffect(() => { api.get(`/settings/${group}`).then((r) => setV(r.data)).catch((e) => setMsg({ type: 'err', text: errMsg(e) })); }, [group]);

  const save = async (e) => {
    e.preventDefault(); setMsg({ type: '', text: '' });
    try {
      const { data } = await api.put(`/settings/${group}`, v);
      setV(data); setMsg({ type: 'ok', text: 'Settings saved' });
    } catch (err) { setMsg({ type: 'err', text: errMsg(err) }); }
  };

  if (!v) return <div className="card">{msg.text || 'Loading…'}</div>;
  return (
    <form className="card" onSubmit={save} style={{ maxWidth: 720 }}>
      {title && <h3 style={{ color: 'var(--navy)', marginBottom: 4 }}>{title}</h3>}
      {note && <p style={{ color: 'var(--muted)', marginBottom: 14 }}>{note}</p>}
      {msg.text && <div className={msg.type === 'ok' ? 'ok' : 'error'}>{msg.text}</div>}
      <div className="form-grid">
        {fields.map((f) => (
          <div key={f.name} className="field">
            <label>{f.label}</label>
            {f.type === 'toggle' ? (
              <label style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <input type="checkbox" disabled={!editable} checked={!!v[f.name]} onChange={(e) => setV({ ...v, [f.name]: e.target.checked })} /> {v[f.name] ? 'On' : 'Off'}
              </label>
            ) : (
              <input className="input" type={f.type === 'number' ? 'number' : 'text'} min={0} step="any" disabled={!editable} value={v[f.name] ?? ''}
                onChange={(e) => setV({ ...v, [f.name]: e.target.value })} />
            )}
            {f.hint && <small style={{ color: 'var(--muted)' }}>{f.hint}</small>}
          </div>
        ))}
      </div>
      {editable && <button className="btn orange">Save settings</button>}
    </form>
  );
}
