import { useEffect, useState } from 'react';
import { Undo2 } from 'lucide-react';
import api, { errMsg } from '../api';
import { useAuth } from '../auth/AuthContext';
import ResourcePage from '../components/ResourcePage';
import { Tabs, Modal, StatusBadge, Empty, fmtDate, money } from '../components/ui';

const STATUS = ['pending', 'success', 'failed', 'refunded', 'partially_refunded'];
const payFields = [
  { name: 'booking', label: 'Booking', type: 'lookup', lookup: 'bookings', hint: 'Customer, professional and amount fill in from the booking' },
  { name: 'amount', label: 'Amount (₹)', type: 'number' },
  { name: 'customer', label: 'Customer', type: 'lookup', lookup: 'customers' },
  { name: 'professional', label: 'Professional', type: 'lookup', lookup: 'professionals' },
  { name: 'gateway', label: 'Gateway', type: 'select', options: [['razorpay', 'Razorpay'], ['upi', 'UPI'], ['card', 'Card'], ['cash', 'Cash']] },
  { name: 'gatewayRef', label: 'Gateway reference', type: 'text' },
  { name: 'status', label: 'Status', type: 'select', options: STATUS.slice(0, 3).map((s) => [s, s]) },
  { name: 'failureReason', label: 'Failure reason', type: 'text', showIf: (f) => f.status === 'failed' },
];
const payoutFields = [
  { name: 'professional', label: 'Professional', type: 'lookup', lookup: 'professionals', required: true },
  { name: 'amount', label: 'Amount (₹)', type: 'number', required: true },
  { name: 'method', label: 'Method', type: 'select', options: [['bank', 'Bank transfer'], ['upi', 'UPI'], ['cash', 'Cash']] },
  { name: 'reference', label: 'Reference / UTR', type: 'text' },
  { name: 'note', label: 'Note', type: 'text', full: true },
];

function RefundModal({ p, onClose, done }) {
  const left = p.amount - p.refundAmount;
  const [amount, setAmount] = useState(left);
  const [reason, setReason] = useState('');
  const [err, setErr] = useState('');
  const go = async () => { try { await api.post(`/payments/${p._id}/refund`, { amount, reason }); done(); onClose(); } catch (e) { setErr(errMsg(e)); } };
  return (
    <Modal title={`Refund ${p.code}`} onClose={onClose}>
      {err && <div className="error">{err}</div>}
      <p className="muted" style={{ marginBottom: 10 }}>Paid {money(p.amount)} · already refunded {money(p.refundAmount)} · up to {money(left)} can be refunded.</p>
      <div className="field"><label>Refund amount (₹)</label><input className="input" type="number" min="1" max={left} value={amount} onChange={(e) => setAmount(e.target.value)} /></div>
      <div className="field"><label>Reason *</label><input className="input" value={reason} onChange={(e) => setReason(e.target.value)} autoFocus /></div>
      <div className="modal-actions"><button className="btn ghost" onClick={onClose}>Cancel</button><button className="btn danger" onClick={go}>Refund</button></div>
    </Modal>
  );
}

function Ledger({ refreshKey }) {
  const [rows, setRows] = useState([]);
  useEffect(() => { api.get('/payments/ledger').then((r) => setRows(r.data.items)); }, [refreshKey]);
  return (
    <div className="card">
      <p className="muted" style={{ marginBottom: 12 }}>Net = gross − refunds − platform commission. "Due" is what the professional is still owed after payouts (record payouts in the Payouts tab).</p>
      <div className="table-wrap">
        <table>
          <thead><tr><th>Professional</th><th>Jobs paid</th><th>Gross</th><th>Refunds</th><th>Commission</th><th>Net earned</th><th>Paid out</th><th>Due</th></tr></thead>
          <tbody>
            {rows.length === 0 && <Empty cols={8} />}
            {rows.map((r) => (
              <tr key={r.professional._id}>
                <td><b>{r.professional.name}</b></td><td>{r.jobs}</td><td>{money(r.gross)}</td><td>{money(r.refunds)}</td><td>{money(r.commission)}</td>
                <td><b>{money(r.net)}</b></td><td>{money(r.paid)}</td><td style={{ color: r.due > 0 ? 'var(--orange)' : 'inherit', fontWeight: 600 }}>{money(r.due)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export default function Payments() {
  const { can } = useAuth();
  const [tab, setTab] = useState('tx');
  const [sum, setSum] = useState(null);
  const [key, setKey] = useState(0);
  const [refund, setRefund] = useState(null);
  const bump = () => setKey((k) => k + 1);
  useEffect(() => { api.get('/payments/summary').then((r) => setSum(r.data)); }, [key]);

  return (
    <>
      {sum && (
        <div className="stats small">
          <div className="card stat"><small>Collected</small><div className="num">{money(sum.collected)}</div></div>
          <div className="card stat"><small>Pending ({sum.pendingCount})</small><div className="num">{money(sum.pending)}</div></div>
          <div className="card stat"><small>Failed ({sum.failedCount})</small><div className="num">{money(sum.failed)}</div></div>
          <div className="card stat"><small>Refunded</small><div className="num">{money(sum.refunded)}</div></div>
        </div>
      )}
      <Tabs value={tab} onChange={setTab} tabs={[['tx', 'Transactions'], ['ledger', 'Earnings ledger'], ['payouts', 'Payouts']]} />
      {tab === 'tx' && (
        <ResourcePage
          module="payments" endpoint="/payments" label="Payment" searchPlaceholder="Search code or gateway ref…" dateFilter
          fields={payFields} defaults={{ gateway: 'razorpay', status: 'pending' }} refreshKey={key} onChange={bump}
          filters={[
            { name: 'status', label: 'All status', options: STATUS.map((s) => [s, s.replace('_', ' ')]) },
            { name: 'gateway', label: 'All gateways', options: [['razorpay', 'Razorpay'], ['upi', 'UPI'], ['card', 'Card'], ['cash', 'Cash']] },
            { name: 'professional', label: 'All professionals', lookup: 'professionals' },
          ]}
          columns={[
            { label: 'Payment', render: (p) => <><b>{p.code}</b><span className="sub">{fmtDate(p.createdAt)}</span></> },
            { label: 'Booking', render: (p) => p.booking?.code || '-' },
            { label: 'Customer', render: (p) => p.customer?.name || '-' },
            { label: 'Amount', render: (p) => <>{money(p.amount)}{p.refundAmount > 0 && <span className="sub">refunded {money(p.refundAmount)}</span>}</> },
            { label: 'Gateway', render: (p) => <>{p.gateway}<span className="sub">{p.gatewayRef}</span></> },
            { label: 'Status', render: (p) => <><StatusBadge status={p.status} />{p.failureReason && <span className="sub">{p.failureReason}</span>}</> },
          ]}
          rowActions={(p) => can('payments', 'edit') && ['success', 'partially_refunded'].includes(p.status) && <button className="btn ghost sm" title="Refund" onClick={() => setRefund(p)}><Undo2 size={13} /></button>}
        />
      )}
      {tab === 'ledger' && <Ledger refreshKey={key} />}
      {tab === 'payouts' && (
        <ResourcePage module="payments" endpoint="/payouts" label="Payout" searchPlaceholder="Search reference…" fields={payoutFields} defaults={{ method: 'bank' }} onChange={bump}
          filters={[{ name: 'professional', label: 'All professionals', lookup: 'professionals' }]}
          columns={[
            { label: 'Professional', render: (p) => <b>{p.professional?.name}</b> },
            { label: 'Amount', render: (p) => money(p.amount) },
            { label: 'Method', render: (p) => p.method },
            { label: 'Reference', render: (p) => p.reference || '-' },
            { label: 'Paid on', render: (p) => fmtDate(p.paidAt) },
          ]} />
      )}
      {refund && <RefundModal p={refund} onClose={() => setRefund(null)} done={bump} />}
    </>
  );
}
