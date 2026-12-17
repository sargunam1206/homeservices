import { useEffect, useState } from 'react';
import { Flag } from 'lucide-react';
import api, { errMsg } from '../api';
import { useAuth } from '../auth/AuthContext';
import ResourcePage from '../components/ResourcePage';
import LookupSelect from '../components/LookupSelect';
import { Modal, Badge, StatusBadge, fmtDate, money } from '../components/ui';
import { promptBox, confirmBox } from '../components/Dialog';
import { FileLink } from '../components/FileUpload';

const fields = [
  { name: 'customer', label: 'Customer', type: 'lookup', lookup: 'customers', required: true },
  { name: 'service', label: 'Service', type: 'lookup', lookup: 'services', required: true },
  { name: 'title', label: 'Title', type: 'text', required: true, full: true },
  { name: 'description', label: 'Requirement details', type: 'textarea' },
  { name: 'city', label: 'City', type: 'lookup', lookup: 'cities' },
  { name: 'media', label: 'Photos / documents', type: 'files', purpose: 'attachment' },
  { name: 'adminNote', label: 'Admin note', type: 'textarea' },
];

function EnquiryDetail({ id, onClose, reload }) {
  const { can } = useAuth();
  const [e, setE] = useState(null);
  const [err, setErr] = useState('');
  const [nq, setNq] = useState({ professional: '', amount: '', message: '', etaDays: '' });
  const canEdit = can('quotations', 'edit');
  const load = () => api.get(`/enquiries/${id}`).then((r) => setE(r.data));
  useEffect(() => { load(); }, [id]);
  const run = async (fn) => { setErr(''); try { const r = await fn(); if (r?.data?.quotes) setE(r.data); else await load(); reload(); } catch (x) { setErr(errMsg(x)); } };

  if (!e) return null;
  const qp = (qid, body) => run(() => api.patch(`/enquiries/${id}/quotes/${qid}`, body));
  const open = e.status !== 'closed';

  return (
    <Modal wide title={`Enquiry ${e.code}`} onClose={onClose}>
      {err && <div className="error">{err}</div>}
      <div className="row-flex" style={{ justifyContent: 'space-between' }}>
        <div><b>{e.title}</b><span className="sub">{e.service?.name} · {e.city} · {fmtDate(e.createdAt)}</span></div>
        <StatusBadge status={e.status} />
      </div>
      <div className="kv" style={{ marginTop: 8 }}><span>Customer</span><span>{e.customer?.name} · {e.customer?.phone}</span></div>
      {e.description && <div className="kv"><span>Details</span><span>{e.description}</span></div>}
      {e.closeReason && <div className="kv"><span>Closed because</span><span>{e.closeReason}</span></div>}
      {e.media?.length > 0 && <div className="row-flex">{e.media.map((u, i) => <FileLink key={i} url={u} label={`File ${i + 1}`} />)}</div>}
      {e.status === 'open' && e.quotes.length === 0 && <div className="error" style={{ marginTop: 10 }}>No professional has responded yet. Add a quote on a professional's behalf below, or close the enquiry.</div>}

      <div className="section-title">Quotes ({e.quotes.length})</div>
      {e.quotes.length === 0 && <small className="muted">No quotes yet</small>}
      {e.quotes.map((q) => (
        <div key={q._id} className="note" style={q.flagged ? { borderLeft: '3px solid var(--danger)' } : {}}>
          <div className="row-flex" style={{ justifyContent: 'space-between' }}>
            <span><b>{q.professional?.name}</b> · <b>{money(q.amount)}</b>{q.etaDays ? ` · ${q.etaDays} days` : ''} {q.flagged && <Badge color="red"><Flag size={10} /> flagged</Badge>}</span>
            <StatusBadge status={q.customerStatus} />
          </div>
          {q.message && <div>{q.message}</div>}
          {q.flagReason && <small style={{ color: 'var(--danger)' }}>{q.flagReason}</small>}
          {canEdit && (
            <div className="row-flex" style={{ marginTop: 6 }}>
              {q.customerStatus !== 'approved' && <button className="btn sm" onClick={() => qp(q._id, { customerStatus: 'approved' })}>Customer approved</button>}
              {q.customerStatus !== 'rejected' && <button className="btn ghost sm" onClick={() => qp(q._id, { customerStatus: 'rejected' })}>Customer rejected</button>}
              {q.customerStatus !== 'pending' && <button className="btn ghost sm" onClick={() => qp(q._id, { customerStatus: 'pending' })}>Reset</button>}
              <button className="btn ghost sm" onClick={async () => { if (q.flagged) return qp(q._id, { flagged: false }); const r = await promptBox('Why is this quote unusual?', { title: 'Flag quote', required: false, okText: 'Flag' }); if (r !== null) qp(q._id, { flagged: true, flagReason: r || 'Flagged by admin' }); }}>{q.flagged ? 'Unflag' : 'Flag'}</button>
              <button className="btn ghost sm" onClick={async () => { const a = await promptBox('New quote amount (₹)', { title: 'Edit amount', type: 'number', defaultValue: q.amount }); if (a !== null) qp(q._id, { amount: a }); }}>Edit amount</button>
              {can('quotations', 'delete') && <button className="btn danger sm" onClick={async () => (await confirmBox('Remove this quote?', { title: 'Remove quote', okText: 'Remove', danger: true })) && run(() => api.delete(`/enquiries/${id}/quotes/${q._id}`))}>Remove</button>}
            </div>
          )}
        </div>
      ))}

      {canEdit && open && (
        <>
          <div className="section-title">Step in: add a quote for a professional</div>
          <div className="row-flex">
            <LookupSelect name="professionals" params={{ status: 'active' }} value={nq.professional} onChange={(v) => setNq({ ...nq, professional: v })} placeholder="Professional" style={{ maxWidth: 220 }} />
            <input className="input" type="number" min="0" style={{ maxWidth: 110 }} placeholder="Amount ₹" value={nq.amount} onChange={(x) => setNq({ ...nq, amount: x.target.value })} />
            <input className="input" type="number" min="0" style={{ maxWidth: 90 }} placeholder="Days" value={nq.etaDays} onChange={(x) => setNq({ ...nq, etaDays: x.target.value })} />
            <input className="input" style={{ maxWidth: 200 }} placeholder="Message" value={nq.message} onChange={(x) => setNq({ ...nq, message: x.target.value })} />
            <button className="btn orange sm" onClick={() => run(() => api.post(`/enquiries/${id}/quotes`, nq).then((r) => { setNq({ professional: '', amount: '', message: '', etaDays: '' }); return r; }))}>Add quote</button>
          </div>
        </>
      )}
      <div className="modal-actions">
        {canEdit && open && <button className="btn danger" onClick={async () => { const r = await promptBox('Why is this enquiry being closed?', { title: 'Close enquiry', multiline: true, okText: 'Close enquiry', danger: true }); if (r) run(() => api.post(`/enquiries/${id}/status`, { status: 'closed', reason: r })); }}>Close enquiry</button>}
        {canEdit && !open && <button className="btn" onClick={() => run(() => api.post(`/enquiries/${id}/status`, { status: 'open' }))}>Reopen</button>}
        <button className="btn ghost" onClick={onClose}>Close window</button>
      </div>
    </Modal>
  );
}

export default function Quotations() {
  return (
    <ResourcePage
      module="quotations" endpoint="/enquiries" label="Enquiry" searchPlaceholder="Search code, title…"
      fields={fields} detail={EnquiryDetail}
      filters={[
        { name: 'status', label: 'All status', options: [['open', 'Open'], ['quoted', 'Quoted'], ['accepted', 'Accepted'], ['closed', 'Closed']] },
        { name: 'noResponse', label: 'Responses', options: [['true', 'No responses yet']] },
        { name: 'city', label: 'All cities', lookup: 'cities' },
      ]}
      columns={[
        { label: 'Enquiry', render: (e) => <><b>{e.code}</b><span className="sub">{e.title}</span></> },
        { label: 'Customer', render: (e) => e.customer?.name },
        { label: 'Service', render: (e) => <>{e.service?.name}<span className="sub">{e.city}</span></> },
        { label: 'Quotes', render: (e) => (e.status === 'open' && !e.quotes.length ? <Badge color="red">No responses</Badge> : <>{e.quotes.length}{e.quotes.some((q) => q.flagged) && <Badge color="red"> flagged</Badge>}</>) },
        { label: 'Status', render: (e) => <StatusBadge status={e.status} /> },
        { label: 'Created', render: (e) => fmtDate(e.createdAt) },
      ]}
    />
  );
}
