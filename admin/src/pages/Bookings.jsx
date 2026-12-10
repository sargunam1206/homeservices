import { useEffect, useState } from 'react';
import api, { errMsg } from '../api';
import { useAuth } from '../auth/AuthContext';
import ResourcePage from '../components/ResourcePage';
import LookupSelect from '../components/LookupSelect';
import { Modal, StatusBadge, fmtDate, money } from '../components/ui';

const STATUSES = ['pending', 'assigned', 'in_progress', 'completed', 'cancelled'];
const NEXT = { pending: ['cancelled'], assigned: ['in_progress', 'cancelled'], in_progress: ['completed', 'cancelled'], completed: [], cancelled: [] };

const fields = [
  { name: 'customer', label: 'Customer', type: 'lookup', lookup: 'customers', required: true },
  { name: 'service', label: 'Service', type: 'lookup', lookup: 'services', required: true },
  { name: 'professional', label: 'Assign professional (optional)', type: 'lookup', lookup: 'professionals', createOnly: true, lookupParams: () => ({ status: 'active' }), hint: 'Active professionals only. Reassign later from the booking view' },
  { name: 'scheduledAt', label: 'Scheduled for', type: 'datetime', required: true },
  { name: 'city', label: 'City', type: 'lookup', lookup: 'cities' },
  { name: 'zone', label: 'Zone', type: 'text' },
  { name: 'addressText', label: 'Service address', type: 'text', full: true },
  { name: 'basePrice', label: 'Base price (₹)', type: 'number', hint: 'Leave blank to auto-fill from Pricing' },
  { name: 'visitCharge', label: 'Visit charge (₹)', type: 'number' },
  { name: 'taxAmount', label: 'Tax (₹)', type: 'number' },
  { name: 'customerNote', label: 'Customer note', type: 'textarea' },
  { name: 'adminNote', label: 'Admin note', type: 'textarea' },
  { name: 'media', label: 'Customer photos / videos (URLs, comma separated)', type: 'tags' },
  { name: 'rescheduleNote', label: 'Reschedule note', type: 'text', editOnly: true, hint: 'Saved in the timeline if you change the date' },
];

function BookingDetail({ id, onClose, reload }) {
  const { can } = useAuth();
  const [d, setD] = useState(null);
  const [err, setErr] = useState('');
  const [pro, setPro] = useState('');
  const [note, setNote] = useState('');
  const [force, setForce] = useState('');
  const canEdit = can('bookings', 'edit');
  const load = () => api.get(`/bookings/${id}`).then((r) => setD(r.data));
  useEffect(() => { load(); }, [id]);
  const run = async (fn) => { setErr(''); try { await fn(); await load(); reload(); } catch (e) { setErr(errMsg(e)); } };

  if (!d) return null;
  const b = d.booking;
  const move = (status, isForce) => {
    let n = note;
    if (status === 'cancelled' && !n) { n = prompt('Reason for cancelling?'); if (!n) return; }
    run(() => api.post(`/bookings/${id}/status`, { status, note: n, force: isForce }).then(() => setNote('')));
  };

  return (
    <Modal wide title={`Booking ${b.code}`} onClose={onClose}>
      {err && <div className="error">{err}</div>}
      <div className="row-flex" style={{ justifyContent: 'space-between' }}>
        <div><b>{b.service?.name}</b><span className="sub">{fmtDate(b.scheduledAt)}</span></div>
        <span className="row-flex"><StatusBadge status={b.status} /><StatusBadge status={b.paymentStatus} /></span>
      </div>
      <div className="section-title">Details</div>
      <div className="kv"><span>Customer</span><span>{b.customer?.name} · {b.customer?.phone}</span></div>
      <div className="kv"><span>Professional</span><span>{b.professional ? `${b.professional.name} · ${b.professional.phone}` : <i className="muted">Not assigned</i>}</span></div>
      <div className="kv"><span>Address</span><span>{b.addressText || '-'}{b.city && `, ${b.city}`}{b.zone && ` (${b.zone})`}</span></div>
      <div className="kv"><span>Amount</span><span>{money(b.total)} <span className="muted">(base {money(b.basePrice)} + visit {money(b.visitCharge)} + tax {money(b.taxAmount)})</span></span></div>
      {b.customerNote && <div className="kv"><span>Customer note</span><span>{b.customerNote}</span></div>}
      {b.adminNote && <div className="kv"><span>Admin note</span><span>{b.adminNote}</span></div>}
      {b.cancelReason && <div className="kv"><span>Cancelled because</span><span style={{ color: 'var(--danger)' }}>{b.cancelReason}</span></div>}
      {b.media?.length > 0 && (
        <>
          <div className="section-title">Customer photos / videos</div>
          <div className="row-flex">{b.media.map((u, i) => (
            /\.(mp4|mov|webm)$/i.test(u) ? <video key={i} src={u} controls width={150} /> : <a key={i} href={u} target="_blank" rel="noreferrer"><img className="thumb" src={u} width={90} height={90} alt="" /></a>
          ))}</div>
        </>
      )}

      {canEdit && !['completed', 'cancelled'].includes(b.status) && (
        <>
          <div className="section-title">{b.professional ? 'Reassign professional' : 'Assign professional'}</div>
          <div className="row-flex">
            <LookupSelect name="professionals" params={{ status: 'active' }} value={pro} onChange={setPro} placeholder="Choose active professional" style={{ maxWidth: 280 }} />
            <button className="btn orange sm" disabled={!pro} onClick={() => run(() => api.post(`/bookings/${id}/assign`, { professionalId: pro, note }).then(() => { setPro(''); setNote(''); }))}>{b.professional ? 'Reassign' : 'Assign'}</button>
          </div>
        </>
      )}

      {canEdit && (
        <>
          <div className="section-title">Update status</div>
          <div className="row-flex">
            <input className="input" style={{ maxWidth: 260 }} placeholder="Note / reason (optional)" value={note} onChange={(e) => setNote(e.target.value)} />
            {NEXT[b.status].map((s) => <button key={s} className={`btn sm ${s === 'cancelled' ? 'danger' : ''}`} onClick={() => move(s)}>{s === 'cancelled' ? 'Cancel booking' : `Mark ${s.replace('_', ' ')}`}</button>)}
          </div>
          <div className="row-flex" style={{ marginTop: 8 }}>
            <small className="muted">Admin override:</small>
            <select className="input" style={{ maxWidth: 160 }} value={force} onChange={(e) => setForce(e.target.value)}>
              <option value="">Any status…</option>{STATUSES.filter((s) => s !== b.status).map((s) => <option key={s} value={s}>{s.replace('_', ' ')}</option>)}
            </select>
            <button className="btn ghost sm" disabled={!force} onClick={() => { if (confirm(`Force this booking to "${force}"? It is recorded in the timeline.`)) move(force, true); }}>Apply override</button>
          </div>
        </>
      )}

      <div className="section-title">Status timeline</div>
      <div className="timeline">
        {[...b.timeline].reverse().map((t, i) => (
          <div key={i} className="item"><StatusBadge status={t.status} /> <small className="muted">{fmtDate(t.at)} · {t.byName}</small>{t.note && <div>{t.note}</div>}</div>
        ))}
      </div>

      {d.payments.length > 0 && (
        <>
          <div className="section-title">Payments</div>
          {d.payments.map((p) => <div key={p._id} className="row-flex" style={{ justifyContent: 'space-between' }}><span>{p.code} · {p.gateway}</span><span>{money(p.amount)} <StatusBadge status={p.status} /></span></div>)}
        </>
      )}
      <div className="modal-actions"><button className="btn ghost" onClick={onClose}>Close</button></div>
    </Modal>
  );
}

export default function Bookings() {
  return (
    <ResourcePage
      module="bookings" endpoint="/bookings" label="Booking" searchPlaceholder="Search code, address…" dateFilter
      fields={fields} detail={BookingDetail}
      filters={[
        { name: 'status', label: 'All status', options: STATUSES.map((s) => [s, s.replace('_', ' ')]) },
        { name: 'city', label: 'All cities', lookup: 'cities' },
        { name: 'service', label: 'All services', lookup: 'services' },
        { name: 'paymentStatus', label: 'Payment', options: [['unpaid', 'Unpaid'], ['paid', 'Paid'], ['refunded', 'Refunded']] },
      ]}
      columns={[
        { label: 'Booking', render: (b) => <><b>{b.code}</b><span className="sub">{fmtDate(b.scheduledAt)}</span></> },
        { label: 'Customer', render: (b) => b.customer?.name },
        { label: 'Service', render: (b) => <>{b.service?.name}<span className="sub">{b.city}</span></> },
        { label: 'Professional', render: (b) => b.professional?.name || <span className="muted">Unassigned</span> },
        { label: 'Total', render: (b) => money(b.total) },
        { label: 'Status', render: (b) => <StatusBadge status={b.status} /> },
        { label: 'Payment', render: (b) => <StatusBadge status={b.paymentStatus} /> },
      ]}
    />
  );
}
