import { useState } from 'react';
import { Banknote, Smartphone, CreditCard, Zap, Plus, Undo2, Check } from 'lucide-react';
import api from '../api';
import { Modal, StatusBadge, fmtDate, money } from './ui';
import RefundModal from './RefundModal';

const METHODS = [
  { id: 'cash', label: 'Cash', icon: Banknote },
  { id: 'upi', label: 'UPI', icon: Smartphone },
  { id: 'card', label: 'Card', icon: CreditCard },
];
const ICON = { cash: Banknote, upi: Smartphone, card: CreditCard, razorpay: Zap };
const label = (g) => (g === 'upi' ? 'UPI' : g === 'razorpay' ? 'Razorpay' : g[0].toUpperCase() + g.slice(1));
const COUNTED = ['success', 'partially_refunded'];

function RecordModal({ due, onSave, onClose }) {
  const [f, setF] = useState({ amount: due > 0 ? due : '', gateway: 'cash', gatewayRef: '', status: 'success', failureReason: '' });
  const [busy, setBusy] = useState(false);
  const set = (k, v) => setF((x) => ({ ...x, [k]: v }));
  const save = async () => { setBusy(true); await onSave({ ...f, amount: Number(f.amount) }); setBusy(false); };
  return (
    <Modal title="Record payment" onClose={onClose}>
      <div className="field"><label>Amount (₹)</label><input className="input" type="number" min="1" value={f.amount} autoFocus onChange={(e) => set('amount', e.target.value)} />
        {due > 0 && <small className="muted">Balance due: {money(due)}</small>}</div>
      <div className="field"><label>Payment method</label>
        <div className="pay-methods">
          {METHODS.map(({ id, label: l, icon: Icon }) => <button type="button" key={id} className={`pay-method ${f.gateway === id ? 'on' : ''}`} onClick={() => set('gateway', id)}><Icon size={16} />{l}</button>)}
          <button type="button" className="pay-method" disabled title="Available once Razorpay is connected"><Zap size={16} />Razorpay <em>soon</em></button>
        </div>
      </div>
      <div className="field"><label>Reference (UPI ID / transaction no., optional)</label><input className="input" value={f.gatewayRef} onChange={(e) => set('gatewayRef', e.target.value)} /></div>
      <div className="field"><label>Status</label>
        <div className="pay-methods">
          {[['success', 'Paid'], ['pending', 'Pending'], ['failed', 'Failed']].map(([v, l]) => <button type="button" key={v} className={`pay-method ${f.status === v ? 'on' : ''}`} onClick={() => set('status', v)}>{l}</button>)}
        </div>
      </div>
      {f.status === 'failed' && <div className="field"><label>Failure reason *</label><input className="input" value={f.failureReason} onChange={(e) => set('failureReason', e.target.value)} /></div>}
      <div className="modal-actions">
        <button type="button" className="btn ghost" onClick={onClose}>Cancel</button>
        <button type="button" className="btn orange" disabled={busy || !(Number(f.amount) > 0) || (f.status === 'failed' && !f.failureReason)} onClick={save}>{busy ? 'Saving…' : 'Save payment'}</button>
      </div>
    </Modal>
  );
}

/** Payment panel inside the booking view. run(fn) runs an action, then reloads the booking. */
export default function BookingPayments({ booking: b, payments, bookingId, canRecord, canEdit, run }) {
  const [recording, setRecording] = useState(false);
  const [refund, setRefund] = useState(null);
  const paid = payments.filter((p) => COUNTED.includes(p.status)).reduce((s, p) => s + p.amount - (p.refundAmount || 0), 0);
  const due = Math.max(0, b.total - paid);
  const pct = b.total > 0 ? Math.min(100, Math.round((paid / b.total) * 100)) : 0;
  const settled = b.total > 0 && due === 0;
  const open = b.status !== 'cancelled';

  return (
    <div className="pay-panel">
      <div className="pay-head">
        <span className="section-title" style={{ margin: 0 }}>Payment</span>
        <StatusBadge status={b.paymentStatus === 'refunded' ? 'refunded' : settled ? 'paid' : paid > 0 ? 'partially paid' : 'unpaid'} />
      </div>
      <div className="pay-tiles">
        <div className="pay-tile"><small>Total</small><b>{money(b.total)}</b></div>
        <div className="pay-tile ok"><small>Paid</small><b>{money(paid)}</b></div>
        <div className={`pay-tile ${due > 0 ? 'due' : 'ok'}`}><small>Balance due</small><b>{money(due)}</b></div>
      </div>
      <div className="pay-bar" title={`${pct}% paid`}><span style={{ width: `${pct}%` }} /></div>

      {payments.length === 0
        ? <div className="pay-empty">No payments recorded yet</div>
        : (
          <div className="pay-list">
            {payments.map((p) => {
              const Icon = ICON[p.gateway] || Banknote;
              return (
                <div key={p._id} className="pay-item">
                  <span className="pay-ico"><Icon size={16} /></span>
                  <div className="pay-main">
                    <b>{label(p.gateway)}</b> <span className="muted">{p.code}{p.gatewayRef ? ` · ${p.gatewayRef}` : ''}</span>
                    <small className="sub">{fmtDate(p.createdAt)}{p.refundAmount > 0 ? ` · refunded ${money(p.refundAmount)}` : ''}{p.failureReason ? ` · ${p.failureReason}` : ''}</small>
                  </div>
                  <div className="pay-amt">{money(p.amount)}<StatusBadge status={p.status} /></div>
                  <div className="pay-act">
                    {canEdit && p.status === 'pending' && <button type="button" className="btn sm" onClick={() => run(() => api.put(`/payments/${p._id}`, { status: 'success' }))}><Check size={13} /> Mark paid</button>}
                    {canEdit && COUNTED.includes(p.status) && <button type="button" className="btn ghost sm" onClick={() => setRefund(p)}><Undo2 size={13} /> Refund</button>}
                  </div>
                </div>
              );
            })}
          </div>
        )}

      {open && (
        <div className="pay-actions">
          {canRecord && <button type="button" className="btn orange sm" onClick={() => setRecording(true)}><Plus size={14} /> Record payment</button>}
          {/* Placeholder for the Razorpay integration: creates an order / payment link for the balance */}
          <button type="button" className="btn ghost sm" disabled title="Online payment will be available once Razorpay is connected"><Zap size={14} /> Collect online with Razorpay <em className="soon">Coming soon</em></button>
        </div>
      )}

      {recording && <RecordModal due={due} onClose={() => setRecording(false)}
        onSave={(f) => run(async () => { await api.post('/payments', { ...f, booking: bookingId }); setRecording(false); })} />}
      {refund && <RefundModal p={refund} onClose={() => setRefund(null)} done={() => run(async () => {})} />}
    </div>
  );
}
