const crud = require('../lib/crud');
const { Payment, Payout, Booking } = require('../models/ops');
const Professional = require('../models/Professional');
const { nextCode } = require('../models/Counter');
const { getSettings } = require('../lib/settings');
const { audit } = require('../middleware/auth');

const bad = (message) => Object.assign(new Error(message), { status: 400 });
const POP = [
  { path: 'booking', select: 'code' },
  { path: 'customer', select: 'name phone' },
  { path: 'professional', select: 'name' },
];

// Keep booking.paymentStatus in step with its payments
async function syncBooking(bookingId) {
  if (!bookingId) return;
  const pays = await Payment.find({ booking: bookingId });
  let s = 'unpaid';
  if (pays.some((p) => p.status === 'refunded')) s = 'refunded';
  else if (pays.some((p) => ['success', 'partially_refunded'].includes(p.status))) s = 'paid';
  await Booking.findByIdAndUpdate(bookingId, { paymentStatus: s });
}

const base = crud({
  Model: Payment, module: 'payments', label: 'Payment', populate: POP,
  search: ['code', 'gatewayRef'], filters: ['status', 'gateway', 'professional', 'customer', 'booking'],
  beforeSave: async (body, req, doc) => {
    // refunds go through the refund action
    delete body.refundAmount; delete body.refundReason; delete body.refundedAt; delete body.code;
    if (!doc) body.code = await nextCode('PAY');
    if (body.booking) {
      const b = await Booking.findById(body.booking);
      if (!b) throw bad('Booking not found');
      body.customer = body.customer || b.customer;
      body.professional = body.professional || b.professional;
      if (body.amount === undefined || body.amount === '') body.amount = b.total;
    }
    for (const k of ['booking', 'customer', 'professional']) if (body[k] === '') body[k] = undefined;
    const status = body.status ?? doc?.status;
    if (doc && ['refunded', 'partially_refunded'].includes(doc.status) && body.status && body.status !== doc.status) {
      throw bad('Refunded payments cannot change status');
    }
    if (['refunded', 'partially_refunded'].includes(body.status) && !doc?.refundAmount) throw bad('Use the Refund action to refund a payment');
    if (status === 'failed' && !(body.failureReason ?? doc?.failureReason)) throw bad('Enter a failure reason for failed payments');
    const { commissionPercent } = await getSettings('pricing');
    const amount = Number(body.amount ?? doc?.amount ?? 0);
    body.commissionAmount = Math.round(amount * commissionPercent) / 100;
    if (status === 'success' && !doc?.paidAt) body.paidAt = new Date();
  },
  afterSave: (d) => syncBooking(d.booking),
  afterDelete: (d) => syncBooking(d.booking),
  canDelete: async (d) => (d.refundAmount > 0 ? 'Refunded payments are kept for records' : null),
});

async function refund(req, res) {
  const p = await Payment.findById(req.params.id);
  if (!p) return res.status(404).json({ message: 'Payment not found' });
  if (!['success', 'partially_refunded'].includes(p.status)) return res.status(400).json({ message: 'Only successful payments can be refunded' });
  const amount = Number(req.body.amount);
  const left = p.amount - p.refundAmount;
  if (!(amount > 0) || amount > left) return res.status(400).json({ message: `Enter a refund amount between 1 and ${left}` });
  if (!req.body.reason) return res.status(400).json({ message: 'A refund reason is required' });
  p.refundAmount += amount;
  p.refundReason = req.body.reason;
  p.refundedAt = new Date();
  p.status = p.refundAmount >= p.amount ? 'refunded' : 'partially_refunded';
  await p.save();
  await syncBooking(p.booking);
  await audit(req, 'REFUND_PAYMENT', 'payments', String(p._id), `${p.code}: Rs ${amount} - ${req.body.reason}`);
  res.json(await Payment.findById(p._id).populate(POP));
}

async function summary(req, res) {
  const rows = await Payment.aggregate([{ $group: { _id: '$status', total: { $sum: '$amount' }, refunds: { $sum: '$refundAmount' }, n: { $sum: 1 } } }]);
  const by = Object.fromEntries(rows.map((r) => [r._id, r]));
  const sum = (...k) => k.reduce((s, x) => s + (by[x]?.total || 0), 0);
  res.json({
    collected: sum('success', 'partially_refunded', 'refunded'),
    pending: sum('pending'), pendingCount: by.pending?.n || 0,
    failed: sum('failed'), failedCount: by.failed?.n || 0,
    refunded: rows.reduce((s, r) => s + r.refunds, 0),
  });
}

// Per-professional earnings ledger
async function ledger(req, res) {
  const pay = await Payment.aggregate([
    { $match: { professional: { $ne: null }, status: { $in: ['success', 'partially_refunded', 'refunded'] } } },
    { $group: { _id: '$professional', gross: { $sum: '$amount' }, refunds: { $sum: '$refundAmount' }, commission: { $sum: '$commissionAmount' }, jobs: { $sum: 1 } } },
  ]);
  const out = await Payout.aggregate([{ $group: { _id: '$professional', paid: { $sum: '$amount' } } }]);
  const paid = Object.fromEntries(out.map((o) => [String(o._id), o.paid]));
  const names = await Professional.find({ _id: { $in: pay.map((p) => p._id) } }, 'name phone');
  const nm = Object.fromEntries(names.map((n) => [String(n._id), n]));
  const rows = pay.map((p) => {
    const net = p.gross - p.refunds - p.commission;
    const pd = paid[String(p._id)] || 0;
    return { professional: nm[String(p._id)] || { _id: p._id, name: 'Deleted' }, jobs: p.jobs, gross: p.gross, refunds: p.refunds, commission: p.commission, net, paid: pd, due: net - pd };
  }).sort((a, b) => b.due - a.due);
  res.json({ items: rows });
}

const payouts = crud({
  Model: Payout, module: 'payments', label: 'Payout', populate: { path: 'professional', select: 'name phone' },
  filters: ['professional', 'method'], search: ['reference', 'note'], sort: '-paidAt',
  beforeSave: async (body) => { if (!(await Professional.findById(body.professional))) throw bad('Choose a professional'); },
});

module.exports = { ...base, refund, summary, ledger, payouts };
