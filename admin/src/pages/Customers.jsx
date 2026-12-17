import { useEffect, useState } from 'react';
import { Ban, CheckCircle2 } from 'lucide-react';
import api, { errMsg } from '../api';
import { useAuth } from '../auth/AuthContext';
import ResourcePage from '../components/ResourcePage';
import { Modal, Badge, StatusBadge, fmtDate } from '../components/ui';
import { promptBox, alertBox } from '../components/Dialog';

const fields = [
  { name: 'name', label: 'Name', type: 'text', required: true },
  { name: 'phone', label: 'Phone', type: 'text', required: true },
  { name: 'email', label: 'Email', type: 'email', full: true },
  {
    name: 'addresses', label: 'Saved addresses', type: 'repeater', addLabel: 'Add address', newItem: { label: 'Home' },
    fields: [{ name: 'label', label: 'Label', flex: 0.6 }, { name: 'line1', label: 'Address', flex: 2 }, { name: 'area', label: 'Area' }, { name: 'city', label: 'City', flex: 0.8 }, { name: 'pincode', label: 'Pincode', flex: 0.7 }],
  },
];

async function changeStatus(c, status, reload) {
  let reason;
  if (status === 'blocked') {
    reason = await promptBox(`Why is ${c.name} being blocked?`, { title: 'Block customer', multiline: true, okText: 'Block', danger: true });
    if (!reason) return;
  }
  try { await api.patch(`/customers/${c._id}/status`, { status, reason }); reload(); } catch (e) { alertBox(errMsg(e), { title: 'Could not update' }); }
}

function CustomerDetail({ id, onClose, reload }) {
  const { can } = useAuth();
  const [d, setD] = useState(null);
  const load = () => api.get(`/customers/${id}`).then((r) => setD(r.data));
  useEffect(() => { load(); }, [id]);
  if (!d) return null;
  const c = d.customer;
  return (
    <Modal wide title="Customer Profile" onClose={onClose}>
      <div className="row-flex" style={{ justifyContent: 'space-between' }}>
        <div><h3 style={{ marginBottom: 2 }}>{c.name}</h3><div>{c.phone}</div><small className="muted">{c.email || 'No email'}</small></div>
        <StatusBadge status={c.status} />
      </div>
      {c.status === 'blocked' && <div className="error" style={{ marginTop: 12 }}>Blocked: {c.blockReason}<br /><small>{fmtDate(c.blockedAt)}{c.blockedBy && ` by ${c.blockedBy.name}`}</small></div>}
      <div className="section-title">Saved addresses</div>
      {c.addresses.length === 0 && <small className="muted">No addresses saved</small>}
      {c.addresses.map((a) => (
        <div key={a._id} style={{ padding: '8px 0', borderBottom: '1px solid var(--line)' }}>
          <Badge color="orange">{a.label}</Badge>{a.isDefault && <> <Badge color="green">Default</Badge></>}
          <div style={{ marginTop: 4 }}>{[a.line1, a.area, a.city, a.pincode].filter(Boolean).join(', ')}</div>
        </div>
      ))}
      <div className="section-title">Booking history ({d.bookings.length})</div>
      {d.bookings.length === 0 && <small className="muted">No bookings yet</small>}
      {d.bookings.map((b) => (
        <div key={b._id} className="row-flex" style={{ justifyContent: 'space-between', padding: '6px 0', borderBottom: '1px solid var(--line)' }}>
          <span><b>{b.code}</b> · {b.service?.name} <span className="sub">{fmtDate(b.scheduledAt)}</span></span><StatusBadge status={b.status} />
        </div>
      ))}
      <div className="modal-actions" style={{ marginTop: 16 }}>
        {can('customers', 'edit') && (c.status === 'active'
          ? <button className="btn danger" onClick={async () => { await changeStatus(c, 'blocked', () => {}); load(); reload(); }}>Block</button>
          : <button className="btn" onClick={async () => { await changeStatus(c, 'active', () => {}); load(); reload(); }}>Unblock</button>)}
        <button className="btn ghost" onClick={onClose}>Close</button>
      </div>
    </Modal>
  );
}

export default function Customers() {
  const { can } = useAuth();
  return (
    <ResourcePage
      module="customers" endpoint="/customers" label="Customer" searchPlaceholder="Search name, phone or email…"
      fields={fields} defaults={{ addresses: [{ label: 'Home' }] }} detail={CustomerDetail}
      filters={[{ name: 'status', label: 'All status', options: [['active', 'Active'], ['blocked', 'Blocked']] }]}
      columns={[
        { label: 'Customer', render: (c) => <><b>{c.name}</b><span className="sub">{c.email}</span></> },
        { label: 'Phone', render: (c) => c.phone },
        { label: 'City', render: (c) => c.addresses.find((a) => a.isDefault)?.city || c.addresses[0]?.city || '-' },
        { label: 'Addresses', render: (c) => c.addresses.length },
        { label: 'Status', render: (c) => <StatusBadge status={c.status} /> },
        { label: 'Joined', render: (c) => fmtDate(c.createdAt) },
      ]}
      rowActions={(c, reload) => can('customers', 'edit') && (c.status === 'active'
        ? <button className="btn danger sm" title="Block" onClick={() => changeStatus(c, 'blocked', reload)}><Ban size={13} /></button>
        : <button className="btn sm" title="Unblock" onClick={() => changeStatus(c, 'active', reload)}><CheckCircle2 size={13} /></button>)}
    />
  );
}
