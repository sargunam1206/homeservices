import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import api from '../api';
import { useAuth } from '../auth/AuthContext';
import { StatusBadge, fmtDate, money } from '../components/ui';

export default function Dashboard() {
  const { admin, can } = useAuth();
  const [d, setD] = useState(null);
  useEffect(() => { api.get('/dashboard').then((r) => setD(r.data)); }, []);

  const cards = d && [
    { label: "Today's bookings", value: d.todaysBookings, to: '/bookings', module: 'bookings' },
    { label: 'Pending verifications', value: d.pendingVerifications, sub: `${d.pendingDocuments} documents to review`, to: '/professionals', module: 'professionals' },
    { label: 'Open enquiries', value: d.openEnquiries, sub: `${d.noResponseEnquiries} with no responses`, to: '/quotations', module: 'quotations' },
    { label: 'Open complaints', value: d.openComplaints, to: '/complaints', module: 'complaints' },
    { label: 'Revenue today', value: money(d.revenueToday), to: '/payments', module: 'payments' },
  ];

  return (
    <>
      <div className="card" style={{ marginBottom: 20 }}>
        <h2 style={{ color: 'var(--navy)' }}>Welcome, {admin.name} 👋</h2>
        <p className="muted" style={{ marginTop: 4 }}>Build · Innovate · Grow. Here is what needs your attention today.</p>
      </div>
      {!d && <div className="card">Loading…</div>}
      {d && (
        <>
          <div className="stats">
            {cards.map((c) => {
              const body = <><small>{c.label}</small><div className="num">{c.value}</div>{c.sub && <small className="sub">{c.sub}</small>}</>;
              return can(c.module) ? <Link key={c.label} to={c.to} className="card stat">{body}</Link> : <div key={c.label} className="card stat">{body}</div>;
            })}
          </div>
          <div className="grid-2">
            <div className="card">
              <h4 style={{ color: 'var(--navy)', marginBottom: 12 }}>Bookings, last 7 days</h4>
              <ResponsiveContainer width="100%" height={220}>
                <BarChart data={d.series}><CartesianGrid strokeDasharray="3 3" stroke="#d6e6fa" /><XAxis dataKey="date" /><YAxis allowDecimals={false} /><Tooltip />
                  <Bar dataKey="bookings" fill="#14257a" radius={[4, 4, 0, 0]} /></BarChart>
              </ResponsiveContainer>
            </div>
            <div className="card">
              <h4 style={{ color: 'var(--navy)', marginBottom: 12 }}>Bookings by status</h4>
              {Object.entries(d.byStatus).map(([s, n]) => <div key={s} className="row-flex" style={{ justifyContent: 'space-between', padding: '6px 0', borderBottom: '1px solid var(--line)' }}><StatusBadge status={s} /><b>{n}</b></div>)}
            </div>
          </div>
          <div className="grid-2" style={{ marginTop: 16 }}>
            <div className="card">
              <h4 style={{ color: 'var(--navy)', marginBottom: 12 }}>Revenue, last 7 days</h4>
              <ResponsiveContainer width="100%" height={200}>
                <LineChart data={d.series}><CartesianGrid strokeDasharray="3 3" stroke="#d6e6fa" /><XAxis dataKey="date" /><YAxis /><Tooltip formatter={(v) => money(v)} />
                  <Line dataKey="revenue" stroke="#f7941d" strokeWidth={3} dot={{ r: 4 }} /></LineChart>
              </ResponsiveContainer>
            </div>
            <div className="card">
              <h4 style={{ color: 'var(--navy)', marginBottom: 12 }}>Latest bookings</h4>
              {d.recent.map((b) => <div key={b._id} style={{ padding: '6px 0', borderBottom: '1px solid var(--line)' }}><b>{b.code}</b> · {b.service?.name} <StatusBadge status={b.status} /><span className="sub">{b.customer?.name} · {fmtDate(b.scheduledAt)}</span></div>)}
            </div>
          </div>
        </>
      )}
    </>
  );
}
