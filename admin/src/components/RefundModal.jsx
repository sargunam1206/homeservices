import { useState } from 'react';
import api, { errMsg } from '../api';
import { Modal, money } from './ui';

export default function RefundModal({ p, onClose, done }) {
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
