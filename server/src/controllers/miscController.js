const crud = require('../lib/crud');
const { esc } = crud;
const { Price, Review, Template, Broadcast, Banner, Faq, ContentPage, Booking } = require('../models/ops');
const { Category, SubCategory, Service, ServiceArea } = require('../models/catalog');
const Professional = require('../models/Professional');
const Customer = require('../models/Customer');
const Admin = require('../models/Admin');
const { GROUPS, getSettings, saveSettings } = require('../lib/settings');
const { ROLE_PERMISSIONS } = require('../config/permissions');
const { audit } = require('../middleware/auth');

const bad = (message, status = 400) => Object.assign(new Error(message), { status });
const clearEmpty = (body, keys) => keys.forEach((k) => { if (body[k] === '' || body[k] === null) body[k] = undefined; });

const prices = crud({
  Model: Price, module: 'pricing', label: 'Price', populate: { path: 'service', select: 'name category', populate: { path: 'category', select: 'name' } },
  search: ['city', 'zone'], filters: ['service', 'city', 'isActive'], sort: 'city',
  beforeSave: async (body) => {
    if (body.taxPercent === '' || body.taxPercent === null) body.taxPercent = undefined;
    body.city = (body.city || '').trim(); body.zone = body.city ? (body.zone || '').trim() : '';
  },
});

// Recalculate a professional's average from visible reviews only
async function recomputeRating(professionalId) {
  if (!professionalId) return;
  const [r] = await Review.aggregate([
    { $match: { professional: professionalId, status: 'visible' } },
    { $group: { _id: null, avg: { $avg: '$rating' }, count: { $sum: 1 } } },
  ]);
  await Professional.findByIdAndUpdate(professionalId, { rating: { avg: r ? Math.round(r.avg * 10) / 10 : 0, count: r?.count || 0 } });
}

const reviews = crud({
  Model: Review, module: 'reviews', label: 'Review',
  populate: [{ path: 'customer', select: 'name' }, { path: 'professional', select: 'name' }, { path: 'booking', select: 'code' }],
  search: ['comment'], filters: ['status', 'rating', 'professional', 'customer'],
  beforeSave: async (body) => {
    clearEmpty(body, ['booking']);
    if (body.status === 'hidden' && !body.hideReason) throw bad('A reason is required to hide a review');
    if (body.status === 'visible') body.hideReason = undefined;
  },
  afterSave: (d) => recomputeRating(d.professional),
  afterDelete: (d) => recomputeRating(d.professional),
});

const templates = crud({
  Model: Template, module: 'notifications', label: 'Template', search: ['name', 'event', 'body'], filters: ['channel', 'isActive'], sort: 'name',
});

// Delivery is simulated until an SMS/push provider is connected
const broadcasts = crud({
  Model: Broadcast, module: 'notifications', label: 'Broadcast', search: ['title', 'body'], filters: ['channel', 'audience'],
  beforeSave: async (body, req, doc) => {
    if (doc) throw bad('Sent broadcasts cannot be edited', 405);
    const city = (body.city || '').trim();
    let total = 0;
    if (['customers', 'all'].includes(body.audience)) {
      total += await Customer.countDocuments({ status: 'active', ...(city && { 'addresses.city': new RegExp(`^${esc(city)}$`, 'i') }) });
    }
    if (['professionals', 'all'].includes(body.audience)) {
      total += await Professional.countDocuments({ status: 'active', ...(city && { city: new RegExp(`^${esc(city)}$`, 'i') }) });
    }
    if (!total) throw bad('No recipients match this audience');
    Object.assign(body, { city, total, delivered: total, failed: 0, simulated: true, sentBy: req.admin.name });
  },
});

const banners = crud({ Model: Banner, module: 'content', label: 'Banner', search: ['title'], filters: ['isActive'], sort: 'order' });
const faqs = crud({ Model: Faq, module: 'content', label: 'FAQ', search: ['question', 'answer'], filters: ['isActive'], sort: 'order' });
const pages = crud({
  Model: ContentPage, module: 'content', label: 'ContentPage', search: ['key', 'title'], filters: ['isActive'], sort: 'key',
  beforeSave: async (body) => { if (body.key) body.key = body.key.trim().toLowerCase().replace(/\s+/g, '_'); },
});

// Settings groups: pricing / matching / app
const settings = {
  async get(req, res) {
    if (!GROUPS[req.params.group]) return res.status(404).json({ message: 'Unknown settings group' });
    res.json(await getSettings(req.params.group));
  },
  async put(req, res) {
    const g = GROUPS[req.params.group];
    if (!g) return res.status(404).json({ message: 'Unknown settings group' });
    if (!(ROLE_PERMISSIONS[req.admin.role]?.[g.module] || []).includes('edit')) return res.status(403).json({ message: 'You do not have permission for this action' });
    const out = await saveSettings(req.params.group, req.body);
    await audit(req, 'UPDATE_SETTINGS', g.module, req.params.group, JSON.stringify(req.body).slice(0, 200));
    res.json(out);
  },
};

// Lightweight option lists for dropdowns in forms and filters
async function lookup(req, res) {
  const { q = '', status, category, limit = 200 } = req.query;
  const rx = q ? new RegExp(esc(q), 'i') : null;
  const L = Math.min(500, +limit);
  const out = (rows, label) => res.json(rows.map((r) => ({ value: String(r._id), label: label(r), extra: r })));
  switch (req.params.name) {
    case 'customers': return out(await Customer.find(rx ? { $or: [{ name: rx }, { phone: rx }] } : {}).sort('name').limit(L), (r) => `${r.name} (${r.phone})`);
    case 'professionals': return out(await Professional.find({ ...(status && { status }), ...(rx && { name: rx }) }).sort('name').limit(L), (r) => `${r.name}${r.city ? ' - ' + r.city : ''}`);
    case 'categories': return out(await Category.find().sort('order name'), (r) => r.name);
    case 'subcategories': return out(await SubCategory.find(category ? { category } : {}).sort('name'), (r) => r.name);
    case 'services': return out(await Service.find({ ...(category && { category }), ...(rx && { name: rx }) }).sort('name').limit(L), (r) => r.name);
    case 'cities': return out((await ServiceArea.find({ isActive: true }).sort('city')).map((r) => ({ _id: r.city, city: r.city })), (r) => r.city);
    case 'admins': return out(await Admin.find({ isActive: true }).sort('name'), (r) => r.name);
    case 'bookings': return out(await Booking.find(rx ? { code: rx } : {}).sort('-createdAt').limit(100).populate('customer', 'name'), (r) => `${r.code} - ${r.customer?.name || ''}`);
    default: return res.status(404).json({ message: 'Unknown lookup' });
  }
}

module.exports = { prices, reviews, templates, broadcasts, banners, faqs, pages, settings, lookup };
