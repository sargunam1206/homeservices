import { useEffect, useState } from 'react';
import { Undo2 } from 'lucide-react';
import api, { errMsg } from '../api';
import { useAuth } from '../auth/AuthContext';
import ResourcePage from '../components/ResourcePage';
import { Tabs, StatusBadge, Empty, fmtDate, money } from '../components/ui';
import RefundModal from '../components/RefundModal';

const STATUS = ['pending', 'success', 'failed', 'refunded', 'partially_refunded'];
const payoutFields = [
  { name: 'professional', label: 'Professional', type: 'lookup', lookup: 'professionals', required: true },
  { name: 'amount', label: 'Amount (₹)', type: 'number', required: true },
  { name: 'method', label: 'Method', type: 'select', options: [['bank', 'Bank transfer'], ['upi', 'UPI'], ['cash', 'Cash']] },
  { name: 'reference', label: 'Reference / UTR', type: 'text' },
  { name: 'note', label: 'Note', type: 'text', full: true },
];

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

// Payments here are history only: they are recorded from the booking (Bookings > view > Payment)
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
          fields={[]} canCreate={false} canEdit={false} canDelete={false} refreshKey={key} onChange={bump}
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
