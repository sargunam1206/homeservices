import { useEffect, useState } from 'react';
import api, { errMsg } from '../api';
import { useAuth } from '../auth/AuthContext';
import ResourcePage from '../components/ResourcePage';
import LookupSelect from '../components/LookupSelect';
import { Modal, Badge, StatusBadge, fmtDate } from '../components/ui';
import { confirmBox } from '../components/Dialog';

const STATUS = [['open', 'Open'], ['in_progress', 'In progress'], ['resolved', 'Resolved'], ['closed', 'Closed']];
const CATS = [['service_quality', 'Service quality'], ['payment', 'Payment'], ['behaviour', 'Behaviour'], ['delay', 'Delay'], ['other', 'Other']];
const PRI = [['low', 'Low'], ['medium', 'Medium'], ['high', 'High']];

const fields = [
  { name: 'customer', label: 'Customer', type: 'lookup', lookup: 'customers', required: true },
  { name: 'booking', label: 'Linked booking', type: 'lookup', lookup: 'bookings' },
  { name: 'professional', label: 'Professional involved', type: 'lookup', lookup: 'professionals' },
  { name: 'assignedTo', label: 'Assigned to', type: 'lookup', lookup: 'admins', placeholder: 'Unassigned' },
  { name: 'subject', label: 'Subject', type: 'text', required: true, full: true },
  { name: 'description', label: 'Description', type: 'textarea' },
  { name: 'category', label: 'Category', type: 'select', options: CATS },
  { name: 'priority', label: 'Priority', type: 'select', options: PRI },
  { name: 'status', label: 'Status', type: 'select', options: STATUS },
  { name: 'resolution', label: 'Resolution', type: 'text', hint: 'Required before resolving or closing' },
];

function ComplaintDetail({ id, onClose, reload }) {
  const { can } = useAuth();
  const [c, setC] = useState(null);
  const [err, setErr] = useState('');
  const [text, setText] = useState('');
  const [internal, setInternal] = useState(true);
  const [edit, setEdit] = useState({});
  const canEdit = can('complaints', 'edit');
  const load = () => api.get(`/complaints/${id}`).then((r) => { setC(r.data); setEdit({ status: r.data.status, assignedTo: r.data.assignedTo?._id || '', resolution: r.data.resolution || '' }); });
  useEffect(() => { load(); }, [id]);
  const run = async (fn) => { setErr(''); try { await fn(); await load(); reload(); } catch (e) { setErr(errMsg(e)); } };

  if (!c) return null;
  const save = () => run(() => api.put(`/complaints/${id}`, { status: edit.status, resolution: edit.resolution, assignedTo: edit.assignedTo || null }));

  return (
    <Modal wide title={`Ticket ${c.code}`} onClose={onClose}>
      {err && <div className="error">{err}</div>}
      <div className="row-flex" style={{ justifyContent: 'space-between' }}>
        <div><b>{c.subject}</b><span className="sub">{fmtDate(c.createdAt)}</span></div>
        <span className="row-flex"><StatusBadge status={c.priority} /><StatusBadge status={c.status} /></span>
      </div>
      <div className="kv" style={{ marginTop: 8 }}><span>Customer</span><span>{c.customer?.name} · {c.customer?.phone}</span></div>
      <div className="kv"><span>Booking</span><span>{c.booking?.code || '-'}</span></div>
      <div className="kv"><span>Professional</span><span>{c.professional?.name || '-'}</span></div>
      <div className="kv"><span>Category</span><span>{c.category.replace('_', ' ')}</span></div>
      {c.description && <div className="kv"><span>Description</span><span>{c.description}</span></div>}

      {canEdit && (
        <>
          <div className="section-title">Assign and resolve</div>
          <div className="row-flex">
            <select className="input" style={{ maxWidth: 150 }} value={edit.status} onChange={(e) => setEdit({ ...edit, status: e.target.value })}>{STATUS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
            <LookupSelect name="admins" value={edit.assignedTo} onChange={(v) => setEdit({ ...edit, assignedTo: v })} placeholder="Unassigned" style={{ maxWidth: 180 }} />
            <input className="input" style={{ maxWidth: 260 }} placeholder="Resolution (needed to resolve/close)" value={edit.resolution} onChange={(e) => setEdit({ ...edit, resolution: e.target.value })} />
            <button className="btn orange sm" onClick={save}>Save</button>
          </div>
          <small className="muted">Changing the status posts an update the customer can see.</small>
        </>
      )}

      <div className="section-title">Notes and updates</div>
      {c.notes.length === 0 && <small className="muted">No notes yet</small>}
      {c.notes.map((n) => (
        <div key={n._id} className={`note ${n.internal ? '' : 'public'}`}>
          <div className="row-flex" style={{ justifyContent: 'space-between' }}>
            <small><b>{n.byName}</b> · {fmtDate(n.at)} · {n.internal ? <Badge>Internal</Badge> : <Badge color="orange">Sent to customer</Badge>}</small>
            {canEdit && <button className="btn ghost sm" onClick={async () => (await confirmBox('Delete this note?', { title: 'Delete note', okText: 'Delete', danger: true })) && run(() => api.delete(`/complaints/${id}/notes/${n._id}`))}>✕</button>}
          </div>
          <div>{n.text}</div>
        </div>
      ))}
      {canEdit && (
        <div style={{ marginTop: 8 }}>
          <textarea className="input" rows={2} placeholder="Write a note…" value={text} onChange={(e) => setText(e.target.value)} />
          <div className="row-flex" style={{ marginTop: 6 }}>
            <label className="row-flex"><input type="checkbox" checked={internal} onChange={(e) => setInternal(e.target.checked)} /> Internal only (hidden from customer)</label>
            <div className="spacer" />
            <button className="btn sm" disabled={!text.trim()} onClick={() => run(() => api.post(`/complaints/${id}/notes`, { text, internal }).then(() => setText('')))}>{internal ? 'Add note' : 'Send update'}</button>
          </div>
        </div>
      )}
      <div className="modal-actions"><button className="btn ghost" onClick={onClose}>Close</button></div>
    </Modal>
  );
}

export default function Complaints() {
  return (
    <ResourcePage
      module="complaints" endpoint="/complaints" label="Ticket" searchPlaceholder="Search ticket, subject…" dateFilter
      fields={fields} defaults={{ category: 'other', priority: 'medium', status: 'open' }} detail={ComplaintDetail}
      filters={[
        { name: 'status', label: 'All status', options: STATUS },
        { name: 'priority', label: 'All priority', options: PRI },
        { name: 'category', label: 'All categories', options: CATS },
        { name: 'assignedTo', label: 'Any assignee', lookup: 'admins' },
      ]}
      columns={[
        { label: 'Ticket', render: (c) => <><b>{c.code}</b><span className="sub">{c.subject}</span></> },
        { label: 'Customer', render: (c) => c.customer?.name },
        { label: 'Booking', render: (c) => c.booking?.code || '-' },
        { label: 'Priority', render: (c) => <StatusBadge status={c.priority} /> },
        { label: 'Assigned', render: (c) => c.assignedTo?.name || <span className="muted">Unassigned</span> },
        { label: 'Status', render: (c) => <StatusBadge status={c.status} /> },
        { label: 'Raised', render: (c) => fmtDate(c.createdAt) },
      ]}
    />
  );
}
