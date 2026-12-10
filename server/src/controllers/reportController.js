const { Booking, Payment, Complaint, Enquiry, Review } = require('../models/ops');
const Professional = require('../models/Professional');
const Customer = require('../models/Customer');

const day = (d) => (d ? new Date(d).toISOString().slice(0, 10) : '');
const money = (n) => Math.round((n || 0) * 100) / 100;

function range(req, field = 'createdAt') {
  const { from, to } = req.query;
  const q = {};
  if (from) q.$gte = new Date(from);
  if (to) q.$lte = new Date(new Date(to).getTime() + 86399999);
  return Object.keys(q).length ? { [field]: q } : {};
}

// Each report returns { rows, summary }. Column order follows the keys of the first row.
const REPORTS = {
  async bookings(req) {
    const match = { ...range(req, 'scheduledAt'), ...(req.query.city && { city: req.query.city }) };
    const items = await Booking.find(match).sort('-scheduledAt').populate('customer', 'name').populate('professional', 'name').populate('service', 'name');
    const by = {};
    items.forEach((b) => { by[b.status] = (by[b.status] || 0) + 1; });
    return {
      rows: items.map((b) => ({
        Code: b.code, Date: day(b.scheduledAt), Customer: b.customer?.name, Service: b.service?.name,
        Professional: b.professional?.name || '-', City: b.city, Status: b.status, Payment: b.paymentStatus, Total: b.total,
      })),
      summary: { 'Total bookings': items.length, Completed: by.completed || 0, Pending: (by.pending || 0) + (by.assigned || 0) + (by.in_progress || 0), Cancelled: by.cancelled || 0 },
    };
  },

  async revenue(req) {
    const items = await Payment.find({ status: { $in: ['success', 'partially_refunded', 'refunded'] }, ...range(req, 'paidAt') }).sort('paidAt');
    const days = {};
    items.forEach((p) => {
      const k = day(p.paidAt || p.createdAt);
      days[k] ||= { Date: k, Transactions: 0, Gross: 0, Refunds: 0, Commission: 0, Net: 0 };
      const d = days[k];
      d.Transactions++; d.Gross += p.amount; d.Refunds += p.refundAmount; d.Commission += p.commissionAmount;
      d.Net += p.amount - p.refundAmount;
    });
    const rows = Object.values(days).map((d) => ({ ...d, Gross: money(d.Gross), Refunds: money(d.Refunds), Commission: money(d.Commission), Net: money(d.Net) }));
    const t = (k) => money(rows.reduce((s, r) => s + r[k], 0));
    return { rows, summary: { 'Gross revenue': t('Gross'), Refunds: t('Refunds'), 'Platform commission': t('Commission'), 'Net revenue': t('Net') } };
  },

  async professionals(req) {
    const match = { professional: { $ne: null }, ...range(req, 'scheduledAt') };
    const agg = await Booking.aggregate([
      { $match: match },
      { $group: { _id: '$professional', jobs: { $sum: 1 },
        completed: { $sum: { $cond: [{ $eq: ['$status', 'completed'] }, 1, 0] } },
        cancelled: { $sum: { $cond: [{ $eq: ['$status', 'cancelled'] }, 1, 0] } },
        value: { $sum: { $cond: [{ $eq: ['$status', 'completed'] }, '$total', 0] } } } },
    ]);
    const pros = await Professional.find({ _id: { $in: agg.map((a) => a._id) } });
    const pm = Object.fromEntries(pros.map((p) => [String(p._id), p]));
    const rows = agg.map((a) => {
      const p = pm[String(a._id)];
      return { Professional: p?.name || 'Deleted', City: p?.city || '', Jobs: a.jobs, Completed: a.completed, Cancelled: a.cancelled,
        'Completion %': a.jobs ? Math.round((a.completed / a.jobs) * 100) : 0, 'Avg rating': p?.rating?.avg || 0, 'Job value': money(a.value) };
    }).sort((a, b) => b.Completed - a.Completed);
    return { rows, summary: { Professionals: rows.length, 'Jobs completed': rows.reduce((s, r) => s + r.Completed, 0), 'Total job value': money(rows.reduce((s, r) => s + r['Job value'], 0)) } };
  },

  async customers(req) {
    const agg = await Booking.aggregate([
      { $match: range(req, 'scheduledAt') },
      { $group: { _id: '$customer', bookings: { $sum: 1 },
        cancelled: { $sum: { $cond: [{ $eq: ['$status', 'cancelled'] }, 1, 0] } },
        spent: { $sum: { $cond: [{ $eq: ['$paymentStatus', 'paid'] }, '$total', 0] } }, last: { $max: '$scheduledAt' } } },
    ]);
    const cs = await Customer.find({ _id: { $in: agg.map((a) => a._id) } });
    const cm = Object.fromEntries(cs.map((c) => [String(c._id), c]));
    const rows = agg.map((a) => ({ Customer: cm[String(a._id)]?.name || 'Deleted', Phone: cm[String(a._id)]?.phone || '', Bookings: a.bookings, Cancelled: a.cancelled, 'Total spent': money(a.spent), 'Last booking': day(a.last) }))
      .sort((a, b) => b.Bookings - a.Bookings);
    const newCustomers = await Customer.countDocuments(range(req));
    return { rows, summary: { 'Active customers': rows.length, 'New sign-ups': newCustomers, 'Total bookings': rows.reduce((s, r) => s + r.Bookings, 0) } };
  },

  async cancellations(req) {
    const items = await Booking.find({ status: 'cancelled', ...range(req, 'scheduledAt') }).sort('-scheduledAt').populate('customer', 'name').populate('service', 'name');
    const total = await Booking.countDocuments(range(req, 'scheduledAt'));
    return {
      rows: items.map((b) => ({ Code: b.code, Date: day(b.scheduledAt), Customer: b.customer?.name, Service: b.service?.name, City: b.city, Value: b.total, Reason: b.cancelReason || '-' })),
      summary: { Cancelled: items.length, 'Cancellation rate %': total ? Math.round((items.length / total) * 100) : 0, 'Value lost': money(items.reduce((s, b) => s + b.total, 0)) },
    };
  },

  async complaints(req) {
    const items = await Complaint.find(range(req)).sort('-createdAt').populate('customer', 'name').populate('professional', 'name').populate('assignedTo', 'name');
    const by = {};
    items.forEach((c) => { by[c.status] = (by[c.status] || 0) + 1; });
    return {
      rows: items.map((c) => ({ Ticket: c.code, Date: day(c.createdAt), Customer: c.customer?.name, Professional: c.professional?.name || '-', Subject: c.subject, Category: c.category, Priority: c.priority, Status: c.status, 'Assigned to': c.assignedTo?.name || '-' })),
      summary: { Total: items.length, Open: (by.open || 0) + (by.in_progress || 0), Resolved: (by.resolved || 0) + (by.closed || 0) },
    };
  },
};

exports.report = async (req, res) => {
  const fn = REPORTS[req.params.type];
  if (!fn) return res.status(404).json({ message: 'Unknown report' });
  res.json(await fn(req));
};

exports.dashboard = async (req, res) => {
  const start = new Date(); start.setHours(0, 0, 0, 0);
  const end = new Date(start.getTime() + 86400000);
  const week = new Date(start.getTime() - 6 * 86400000);
  const [todays, pendingPros, pendingDocs, openEnq, noResp, openComp, revToday, byDay, byStatus, recent, revDays] = await Promise.all([
    Booking.countDocuments({ scheduledAt: { $gte: start, $lt: end } }),
    Professional.countDocuments({ status: 'pending' }),
    Professional.countDocuments({ 'documents.status': 'pending' }),
    Enquiry.countDocuments({ status: { $in: ['open', 'quoted'] } }),
    Enquiry.countDocuments({ status: 'open', 'quotes.0': { $exists: false } }),
    Complaint.countDocuments({ status: { $in: ['open', 'in_progress'] } }),
    Payment.aggregate([{ $match: { status: { $in: ['success', 'partially_refunded', 'refunded'] }, paidAt: { $gte: start, $lt: end } } }, { $group: { _id: null, t: { $sum: { $subtract: ['$amount', '$refundAmount'] } } } }]),
    Booking.aggregate([{ $match: { scheduledAt: { $gte: week, $lt: end } } }, { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$scheduledAt' } }, n: { $sum: 1 } } }]),
    Booking.aggregate([{ $group: { _id: '$status', n: { $sum: 1 } } }]),
    Booking.find().sort('-createdAt').limit(6).populate('customer', 'name').populate('service', 'name'),
    Payment.aggregate([{ $match: { status: { $in: ['success', 'partially_refunded', 'refunded'] }, paidAt: { $gte: week, $lt: end } } }, { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$paidAt' } }, t: { $sum: { $subtract: ['$amount', '$refundAmount'] } } } }]),
  ]);
  const bd = Object.fromEntries(byDay.map((x) => [x._id, x.n]));
  const rd = Object.fromEntries(revDays.map((x) => [x._id, x.t]));
  const series = [];
  for (let i = 0; i < 7; i++) {
    const d = new Date(week.getTime() + i * 86400000);
    const k = d.toLocaleDateString('en-CA');
    series.push({ date: d.toLocaleDateString('en-IN', { weekday: 'short' }), bookings: bd[k] || 0, revenue: rd[k] || 0 });
  }
  res.json({
    todaysBookings: todays, pendingVerifications: pendingPros, pendingDocuments: pendingDocs,
    openEnquiries: openEnq, noResponseEnquiries: noResp, openComplaints: openComp,
    revenueToday: revToday[0]?.t || 0, series,
    byStatus: Object.fromEntries(byStatus.map((x) => [x._id, x.n])), recent,
  });
};
