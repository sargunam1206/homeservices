const { z } = require('zod');
const Customer = require('../models/Customer');
const { Booking } = require('../models/ops');
const { audit } = require('../middleware/auth');

const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

exports.list = async (req, res) => {
  const { search = '', status, city, page = 1, limit = 10 } = req.query;
  const q = {};
  if (status) q.status = status;
  if (city) q['addresses.city'] = new RegExp(`^${esc(city)}$`, 'i');
  if (search) {
    const r = new RegExp(esc(search), 'i');
    q.$or = [{ name: r }, { phone: r }, { email: r }];
  }
  const p = Math.max(1, +page), l = Math.min(100, +limit || 10);
  const [items, total, cities] = await Promise.all([
    Customer.find(q).sort('-createdAt').skip((p - 1) * l).limit(l),
    Customer.countDocuments(q),
    Customer.distinct('addresses.city'),
  ]);
  res.json({ items, total, page: p, pages: Math.ceil(total / l), cities: cities.filter(Boolean).sort() });
};

exports.get = async (req, res) => {
  const c = await Customer.findById(req.params.id).populate('blockedBy', 'name');
  if (!c) return res.status(404).json({ message: 'Customer not found' });
  const bookings = await Booking.find({ customer: c._id }).sort('-scheduledAt').limit(25).populate('service', 'name');
  res.json({ customer: c, bookings });
};

exports.setStatus = async (req, res) => {
  const parsed = z
    .object({ status: z.enum(['active', 'blocked']), reason: z.string().trim().optional() })
    .safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ message: 'Invalid status' });
  const { status, reason } = parsed.data;
  if (status === 'blocked' && !reason) return res.status(400).json({ message: 'A reason is required to block a customer' });

  const c = await Customer.findById(req.params.id);
  if (!c) return res.status(404).json({ message: 'Customer not found' });

  c.status = status;
  if (status === 'blocked') {
    c.blockReason = reason; c.blockedAt = new Date(); c.blockedBy = req.admin._id;
  } else {
    c.blockReason = undefined; c.blockedAt = undefined; c.blockedBy = undefined;
  }
  await c.save();
  await audit(req, status === 'blocked' ? 'BLOCK_CUSTOMER' : 'UNBLOCK_CUSTOMER', 'customers', String(c._id),
    `${c.name} (${c.phone})${reason ? ': ' + reason : ''}`);
  res.json(c);
};
