const crud = require('../lib/crud');
const { Booking, Payment, Review } = require('../models/ops');
const Professional = require('../models/Professional');
const Customer = require('../models/Customer');
const { Service } = require('../models/catalog');
const { nextCode } = require('../models/Counter');
const { resolvePrice } = require('../lib/settings');
const { audit } = require('../middleware/auth');

const bad = (message) => Object.assign(new Error(message), { status: 400 });
const num = (v) => (v === '' || v == null ? undefined : Number(v));

const POP = [
  { path: 'customer', select: 'name phone' },
  { path: 'professional', select: 'name phone' },
  { path: 'service', select: 'name bookingType' },
];

const base = crud({
  Model: Booking, module: 'bookings', label: 'Booking', populate: POP, dateField: 'scheduledAt', sort: '-scheduledAt',
  search: ['code', 'addressText', 'city'], filters: ['status', 'city', 'customer', 'professional', 'service', 'paymentStatus'],
  beforeSave: async (body, req, doc) => {
    // status, assignment and timeline only change through their own actions
    delete body.status; delete body.timeline; delete body.code; delete body.cancelReason;
    if (doc || !body.professional) delete body.professional; // reassign via the assign action
    ['basePrice', 'visitCharge', 'taxAmount'].forEach((k) => { if (k in body) body[k] = num(body[k]); });

    if (!doc) {
      if (!(await Customer.findById(body.customer))) throw bad('Customer not found');
      if (!(await Service.findById(body.service))) throw bad('Service not found');
      body.code = await nextCode('BK');
      // Auto-fill price from Pricing Management when left blank
      const price = await resolvePrice(body.service, body.city, body.zone);
      if (body.basePrice === undefined) body.basePrice = price.basePrice;
      if (body.visitCharge === undefined) body.visitCharge = price.visitCharge;
      if (body.taxAmount === undefined) body.taxAmount = Math.round(((body.basePrice || 0) + (body.visitCharge || 0)) * price.taxPercent) / 100;
      body.timeline = [{ status: 'pending', note: 'Booking created by admin', byName: req.admin.name }];
      if (body.professional) {
        const p = await Professional.findById(body.professional);
        if (!p || p.status !== 'active') throw bad('Only active (verified) professionals can be assigned');
        body.status = 'assigned';
        body.timeline.push({ status: 'assigned', note: `Assigned to ${p.name}`, byName: req.admin.name });
      }
    } else if (body.scheduledAt && new Date(body.scheduledAt).getTime() !== doc.scheduledAt.getTime()) {
      if (['completed', 'cancelled'].includes(doc.status)) throw bad(`A ${doc.status} booking cannot be rescheduled`);
      doc.timeline.push({ status: 'rescheduled', byName: req.admin.name, note: `Rescheduled to ${new Date(body.scheduledAt).toLocaleString('en-IN')}${body.rescheduleNote ? ': ' + body.rescheduleNote : ''}` });
    }
    delete body.rescheduleNote;
    const cur = doc || {};
    const b = body.basePrice ?? cur.basePrice ?? 0, v = body.visitCharge ?? cur.visitCharge ?? 0, t = body.taxAmount ?? cur.taxAmount ?? 0;
    body.total = b + v + t;
  },
  canDelete: async (d) => {
    if (await Payment.exists({ booking: d._id, status: { $in: ['success', 'refunded', 'partially_refunded'] } })) return 'This booking has payments on record. Cancel it instead';
    return null;
  },
  afterDelete: async (d) => { await Review.deleteMany({ booking: d._id }); },
});

async function get(req, res) {
  const b = await Booking.findById(req.params.id).populate(POP).populate('customer', 'name phone email addresses');
  if (!b) return res.status(404).json({ message: 'Booking not found' });
  const payments = await Payment.find({ booking: b._id }).sort('-createdAt');
  res.json({ booking: b, payments });
}

async function assign(req, res) {
  const b = await Booking.findById(req.params.id);
  if (!b) return res.status(404).json({ message: 'Booking not found' });
  if (['completed', 'cancelled'].includes(b.status)) return res.status(400).json({ message: `Cannot assign a ${b.status} booking` });
  const p = await Professional.findById(req.body.professionalId);
  if (!p) return res.status(404).json({ message: 'Professional not found' });
  if (p.status !== 'active') return res.status(400).json({ message: 'Only active (verified) professionals can be assigned' });
  const was = b.professional;
  b.professional = p._id;
  if (b.status === 'pending') b.status = 'assigned';
  b.timeline.push({ status: 'assigned', byName: req.admin.name, note: `${was ? 'Reassigned' : 'Assigned'} to ${p.name}${req.body.note ? ': ' + req.body.note : ''}` });
  await b.save();
  await audit(req, was ? 'REASSIGN_BOOKING' : 'ASSIGN_BOOKING', 'bookings', String(b._id), `${b.code} -> ${p.name}`);
  res.json(b);
}

const FLOW = {
  pending: ['assigned', 'cancelled'],
  assigned: ['in_progress', 'cancelled', 'pending'],
  in_progress: ['completed', 'cancelled'],
  completed: [],
  cancelled: [],
};

async function setStatus(req, res) {
  const { status, note, force } = req.body;
  const b = await Booking.findById(req.params.id);
  if (!b) return res.status(404).json({ message: 'Booking not found' });
  if (!FLOW[status] && !['pending', 'assigned', 'in_progress', 'completed', 'cancelled'].includes(status)) return res.status(400).json({ message: 'Invalid status' });
  if (status === b.status) return res.status(400).json({ message: 'Booking is already ' + status });
  // Override lets an admin move a booking out of normal order; it is recorded in the timeline
  if (!force && !FLOW[b.status].includes(status)) return res.status(400).json({ message: `Cannot move from ${b.status} to ${status}. Use override if you really need to` });
  if (status === 'cancelled' && !note) return res.status(400).json({ message: 'A reason is required to cancel' });
  if (['assigned', 'in_progress', 'completed'].includes(status) && !b.professional) return res.status(400).json({ message: 'Assign a professional first' });
  b.status = status;
  if (status === 'cancelled') b.cancelReason = note;
  b.timeline.push({ status, byName: req.admin.name, note: `${force ? '[Override] ' : ''}${note || ''}`.trim() });
  await b.save();
  await audit(req, force ? 'OVERRIDE_BOOKING' : 'BOOKING_STATUS', 'bookings', String(b._id), `${b.code} -> ${status}${note ? ': ' + note : ''}`);
  res.json(b);
}

module.exports = { ...base, get, assign, setStatus };
