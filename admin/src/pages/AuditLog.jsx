import { useEffect, useState } from 'react';
import api from '../api';
import { Badge, Pager, fmtDate, ROLE_LABEL } from '../components/ui';

export default function AuditLog() {
  const [data, setData] = useState({ items: [], total: 0, pages: 1 });
  const [q, setQ] = useState({ action: '', page: 1 });

  useEffect(() => { api.get('/audit-logs', { params: q }).then((r) => setData(r.data)); }, [q]);

  return (
    <div className="card">
      <div className="toolbar">
        <input className="input" placeholder="Filter by action (e.g. LOGIN)…" value={q.action} onChange={(e) => setQ({ action: e.target.value, page: 1 })} />
      </div>
      <div className="table-wrap">
        <table>
          <thead><tr><th>When</th><th>Admin</th><th>Action</th><th>Module</th><th>Details</th><th>IP</th></tr></thead>
          <tbody>
            {data.items.length === 0 && <tr><td colSpan="6" className="empty">No activity yet</td></tr>}
            {data.items.map((l) => (
              <tr key={l._id}>
                <td>{fmtDate(l.createdAt)}</td>
                <td><b>{l.adminName}</b><br /><small style={{ color: 'var(--muted)' }}>{ROLE_LABEL[l.role] || l.role}</small></td>
                <td><Badge color="orange">{l.action}</Badge></td>
                <td>{l.module}</td>
                <td>{l.details}</td>
                <td>{l.ip}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Pager page={q.page} pages={data.pages} total={data.total} onPage={(page) => setQ({ ...q, page })} />
    </div>
  );
}
