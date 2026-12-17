import { useEffect, useState } from 'react';
import api, { errMsg } from '../api';
import { useAuth } from '../auth/AuthContext';
import ResourcePage from '../components/ResourcePage';
import { Modal, Badge, StatusBadge, Stars, fmtDate, money } from '../components/ui';
import { promptBox, confirmBox } from '../components/Dialog';
import { FileUpload, FileLink } from '../components/FileUpload';

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const DOC_TYPES = [['aadhaar', 'Aadhaar card'], ['pan', 'PAN card'], ['voter_id', 'Voter ID'], ['driving_licence', 'Driving licence'], ['passport', 'Passport'], ['id_proof', 'Other ID proof'], ['address_proof', 'Address proof'], ['skill_certificate', 'Skill certificate'], ['photo', 'Photo'], ['other', 'Other']];
const docLabel = (t) => DOC_TYPES.find((d) => d[0] === t)?.[1] || t;

const fields = [
  { name: 'name', label: 'Name', type: 'text', required: true },
  { name: 'phone', label: 'Phone', type: 'text', required: true },
  { name: 'email', label: 'Email', type: 'email' },
  { name: 'city', label: 'City', type: 'lookup', lookup: 'cities', placeholder: 'Select city' },
  { name: 'experienceYears', label: 'Experience (years)', type: 'number' },
  { name: 'address', label: 'Address', type: 'text' },
  { name: 'skills', label: 'Skills (categories)', type: 'multilookup', lookup: 'categories' },
  { name: 'bio', label: 'About', type: 'textarea' },
  { name: 'isAvailable', label: 'Availability', type: 'checkbox', checkLabel: 'Available for jobs' },
  { name: 'workingDays', label: 'Working days', type: 'checks', options: DAYS },
  { name: 'workingFrom', label: 'Works from', type: 'time' },
  { name: 'workingTo', label: 'Works until', type: 'time' },
  { name: 'documents', label: 'Documents', type: 'repeater', addLabel: 'Add document', newItem: { docType: 'aadhaar', number: '', fileUrl: '' },
    hint: 'Aadhaar, PAN, voter ID, licence and so on. JPG, PNG or PDF up to 5 MB each. Changed documents need approval again.',
    fields: [{ name: 'docType', type: 'select', options: DOC_TYPES }, { name: 'number', label: 'Document number' }, { name: 'fileUrl', type: 'file', purpose: 'document', titleFor: (x) => docLabel(x.docType) }, { name: 'status', type: 'status' }] },
];

function ProfessionalDetail({ id, onClose, reload }) {
  const { can } = useAuth();
  const [d, setD] = useState(null);
  const [err, setErr] = useState('');
  const [doc, setDoc] = useState({ docType: 'aadhaar', number: '', fileUrl: '' });
  const canEdit = can('professionals', 'edit');
  const load = () => api.get(`/professionals/${id}/profile`).then((r) => setD(r.data));
  useEffect(() => { load(); }, [id]);

  const run = async (fn) => { setErr(''); try { await fn(); await load(); reload(); } catch (e) { setErr(errMsg(e)); } };
  const setStatus = async (status) => {
    let reason;
    if (['rejected', 'suspended'].includes(status)) { reason = await promptBox(`Why is this professional being marked as ${status}?`, { title: `Mark as ${status}`, multiline: true, okText: 'Confirm', danger: true }); if (!reason) return; }
    run(() => api.patch(`/professionals/${id}/status`, { status, reason }));
  };
  const review = async (docId, status) => {
    let rejectReason;
    if (status === 'rejected') { rejectReason = await promptBox('Why is this document being rejected?', { title: 'Reject document', multiline: true, okText: 'Reject', danger: true }); if (!rejectReason) return; }
    run(() => api.patch(`/professionals/${id}/documents/${docId}`, { status, rejectReason }));
  };

  if (!d) return null;
  const p = d.professional, e = d.earnings;
  return (
    <Modal wide title="Professional Profile" onClose={onClose}>
      {err && <div className="error">{err}</div>}
      <div className="row-flex" style={{ justifyContent: 'space-between' }}>
        <div>
          <h3 style={{ marginBottom: 2 }}>{p.name}</h3>
          <div>{p.phone} · {p.city || 'No city'}</div>
          <small className="muted">{p.email} · {p.experienceYears} yrs experience</small>
        </div>
        <div style={{ textAlign: 'right' }}>
          <StatusBadge status={p.status} /> {p.isAvailable ? <Badge color="green">Available</Badge> : <Badge>Unavailable</Badge>}
          <div style={{ marginTop: 6 }}><Stars n={Math.round(p.rating.avg)} /> <small className="muted">{p.rating.avg || '-'} ({p.rating.count})</small></div>
        </div>
      </div>
      {p.statusReason && ['suspended', 'rejected'].includes(p.status) && <div className="error" style={{ marginTop: 10 }}>{p.statusReason}</div>}
      <div className="row-flex" style={{ marginTop: 8 }}>{p.skills.map((s) => <Badge key={s._id} color="orange">{s.name}</Badge>)}</div>
      <small className="muted">Works {p.workingDays.join(', ')} · {p.workingFrom} - {p.workingTo}</small>

      {canEdit && (
        <div className="row-flex" style={{ margin: '14px 0 0' }}>
          {p.status !== 'active' && <button className="btn" onClick={() => setStatus('active')}>Activate</button>}
          {p.status === 'active' && <button className="btn danger" onClick={() => setStatus('suspended')}>Suspend</button>}
          {['pending', 'active'].includes(p.status) && p.status !== 'rejected' && <button className="btn ghost" onClick={() => setStatus('rejected')}>Reject application</button>}
          {['rejected', 'suspended'].includes(p.status) && <button className="btn ghost" onClick={() => setStatus('pending')}>Move to pending review</button>}
        </div>
      )}

      <div className="section-title">Documents</div>
      {p.documents.length === 0 && <small className="muted">No documents uploaded</small>}
      {p.documents.map((x) => (
        <div key={x._id} className="note">
          <div className="row-flex" style={{ justifyContent: 'space-between' }}>
            <span><b>{docLabel(x.docType)}</b> <span className="muted">{x.number}</span> {x.fileUrl ? <FileLink url={x.fileUrl} title={docLabel(x.docType)} /> : <small className="muted">No file uploaded{canEdit ? ' (add it from Edit)' : ''}</small>}</span>
            <span className="row-flex"><StatusBadge status={x.status} />
              {canEdit && <>
                {x.status !== 'approved' && <button className="btn sm" onClick={() => review(x._id, 'approved')}>Approve</button>}
                {x.status !== 'rejected' && <button className="btn danger sm" onClick={() => review(x._id, 'rejected')}>Reject</button>}
                <button className="btn ghost sm" onClick={async () => (await confirmBox('Remove this document?', { title: 'Remove document', okText: 'Remove', danger: true })) && run(() => api.delete(`/professionals/${id}/documents/${x._id}`))}>✕</button>
              </>}
            </span>
          </div>
          {x.rejectReason && <small style={{ color: 'var(--danger)' }}>Rejected: {x.rejectReason}</small>}
          {x.reviewedBy && <small className="sub">Reviewed by {x.reviewedBy} · {fmtDate(x.reviewedAt)}</small>}
        </div>
      ))}
      {canEdit && (
        <div className="row-flex" style={{ marginTop: 6 }}>
          <select className="input" style={{ maxWidth: 160 }} value={doc.docType} onChange={(e) => setDoc({ ...doc, docType: e.target.value })}>{DOC_TYPES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
          <input className="input" style={{ maxWidth: 160 }} placeholder="Number" value={doc.number} onChange={(e) => setDoc({ ...doc, number: e.target.value })} />
          <FileUpload key={p.documents.length} value={doc.fileUrl} purpose="document" onChange={(fileUrl) => setDoc((d) => ({ ...d, fileUrl }))} />
          <button className="btn ghost sm" onClick={() => run(async () => { await api.post(`/professionals/${id}/documents`, doc); setDoc({ docType: 'aadhaar', number: '', fileUrl: '' }); })}>+ Add document</button>
        </div>
      )}

      <div className="section-title">Earnings</div>
      <div className="stats small">
        {[['Gross', e.gross], ['Commission', e.commission], ['Net earned', e.net], ['Paid out', e.paid], ['Due', e.due]].map(([l, v]) => <div key={l} className="card stat"><small>{l}</small><div className="num">{money(v)}</div></div>)}
      </div>

      <div className="section-title">Job history ({Object.values(d.jobStats).reduce((a, b) => a + b, 0)} total)</div>
      {d.jobs.length === 0 && <small className="muted">No jobs yet</small>}
      {d.jobs.map((b) => (
        <div key={b._id} className="row-flex" style={{ justifyContent: 'space-between', padding: '6px 0', borderBottom: '1px solid var(--line)' }}>
          <span><b>{b.code}</b> · {b.service?.name} · {b.customer?.name} <span className="sub">{fmtDate(b.scheduledAt)}</span></span>
          <span className="row-flex">{money(b.total)} <StatusBadge status={b.status} /></span>
        </div>
      ))}
      {d.reviews.length > 0 && <div className="section-title">Recent reviews</div>}
      {d.reviews.map((r) => <div key={r._id} className="note"><Stars n={r.rating} /> {r.status === 'hidden' && <Badge color="red">hidden</Badge>}<div>{r.comment}</div><small className="sub">{r.customer?.name}</small></div>)}
      <div className="modal-actions"><button className="btn ghost" onClick={onClose}>Close</button></div>
    </Modal>
  );
}

export default function Professionals() {
  return (
    <ResourcePage
      module="professionals" endpoint="/professionals" label="Professional" searchPlaceholder="Search name, phone, email…"
      fields={fields} defaults={{ documents: [], isAvailable: true, workingDays: DAYS.slice(0, 6), workingFrom: '09:00', workingTo: '18:00', experienceYears: 0 }}
      detail={ProfessionalDetail}
      filters={[
        { name: 'status', label: 'All status', options: [['pending', 'Pending verification'], ['active', 'Active'], ['suspended', 'Suspended'], ['rejected', 'Rejected']] },
        { name: 'city', label: 'All cities', lookup: 'cities' },
        { name: 'isAvailable', label: 'Availability', options: [['true', 'Available'], ['false', 'Unavailable']] },
        { name: 'docStatus', label: 'Documents', options: [['pending', 'Pending review'], ['rejected', 'Has rejected']] },
      ]}
      columns={[
        { label: 'Professional', render: (p) => <><b>{p.name}</b><span className="sub">{p.phone}</span></> },
        { label: 'City', render: (p) => p.city || '-' },
        { label: 'Skills', render: (p) => p.skills.map((s) => s.name).join(', ') || '-' },
        { label: 'Docs', render: (p) => { const pend = p.documents.filter((d) => d.status === 'pending').length; return pend ? <Badge color="orange">{pend} pending</Badge> : <span className="muted">{p.documents.length} ok</span>; } },
        { label: 'Rating', render: (p) => (p.rating.count ? `${p.rating.avg} ★ (${p.rating.count})` : '-') },
        { label: 'Availability', render: (p) => (p.isAvailable ? <Badge color="green">Available</Badge> : <Badge>Off</Badge>) },
        { label: 'Status', render: (p) => <StatusBadge status={p.status} /> },
      ]}
    />
  );
}
