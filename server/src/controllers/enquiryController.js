const crud = require('../lib/crud');
const { Enquiry, Price } = require('../models/ops');
const Professional = require('../models/Professional');
const Customer = require('../models/Customer');
const { nextCode } = require('../models/Counter');
const { audit } = require('../middleware/auth');

const bad = (message) => Object.assign(new Error(message), { status: 400 });
const POP = [
  { path: 'customer', select: 'name phone' },
  { path: 'service', select: 'name' },
  { path: 'quotes.professional', select: 'name phone rating' },
];

const base = crud({
  Model: Enquiry, module: 'quotations', label: 'Enquiry', populate: POP,
  search: ['code', 'title', 'city'], filters: ['status', 'city', 'service', 'customer'],
  extraQuery: async (req) => (req.query.noResponse === 'true' ? { status: 'open', 'quotes.0': { $exists: false } } : {}),
  beforeSave: async (body, req, doc) => {
    delete body.status; delete body.quotes; delete body.code; delete body.closeReason;
    if (!doc) {
      if (!(await Customer.findById(body.customer))) throw bad('Customer not found');
      body.code = await nextCode('EN');
    }
  },
});

// Flag unusual quotes: compare with the service's typical base price
async function autoFlag(enquiry, quote) {
  const prices = await Price.find({ service: enquiry.service._id || enquiry.service, isActive: true });
  if (!prices.length) return;
  const ref = prices.reduce((s, p) => s + p.basePrice, 0) / prices.length;
  if (ref > 0 && (quote.amount > ref * 3 || quote.amount < ref * 0.3)) {
    quote.flagged = true;
    quote.flagReason = `Auto-flag: ${quote.amount > ref ? 'much higher' : 'much lower'} than the usual base price (Rs ${Math.round(ref)})`;
  }
}

function syncStatus(e) {
  if (e.status === 'closed') return;
  if (e.quotes.some((q) => q.customerStatus === 'approved')) e.status = 'accepted';
  else e.status = e.quotes.length ? 'quoted' : 'open';
}

// Admin steps in: add a quote on behalf of a professional
async function addQuote(req, res) {
  const e = await Enquiry.findById(req.params.id);
  if (!e) return res.status(404).json({ message: 'Enquiry not found' });
  if (e.status === 'closed') return res.status(400).json({ message: 'This enquiry is closed' });
  const p = await Professional.findById(req.body.professional);
  if (!p) return res.status(400).json({ message: 'Choose a professional' });
  if (p.status !== 'active') return res.status(400).json({ message: 'Only active professionals can quote' });
  if (e.quotes.some((q) => String(q.professional) === String(p._id))) return res.status(409).json({ message: 'This professional has already quoted' });
  const amount = Number(req.body.amount);
  if (!(amount >= 0)) return res.status(400).json({ message: 'Enter a valid amount' });
  const quote = { professional: p._id, amount, message: req.body.message, etaDays: req.body.etaDays ? Number(req.body.etaDays) : undefined };
  await autoFlag(e, quote);
  e.quotes.push(quote);
  syncStatus(e);
  await e.save();
  await audit(req, 'ADD_QUOTE', 'quotations', String(e._id), `${e.code}: ${p.name} Rs ${amount}`);
  res.status(201).json(await Enquiry.findById(e._id).populate(POP));
}

async function updateQuote(req, res) {
  const e = await Enquiry.findById(req.params.id);
  const q = e?.quotes.id(req.params.quoteId);
  if (!q) return res.status(404).json({ message: 'Quote not found' });
  const { amount, message, etaDays, customerStatus, flagged, flagReason } = req.body;
  if (amount !== undefined) { if (!(Number(amount) >= 0)) return res.status(400).json({ message: 'Invalid amount' }); q.amount = Number(amount); }
  if (message !== undefined) q.message = message;
  if (etaDays !== undefined) q.etaDays = etaDays === '' ? undefined : Number(etaDays);
  if (flagged !== undefined) { q.flagged = !!flagged; q.flagReason = flagged ? flagReason || 'Flagged by admin' : undefined; }
  if (customerStatus) {
    if (!['pending', 'approved', 'rejected'].includes(customerStatus)) return res.status(400).json({ message: 'Invalid status' });
    if (customerStatus === 'approved') e.quotes.forEach((o) => { if (o.customerStatus === 'approved') o.customerStatus = 'pending'; });
    q.customerStatus = customerStatus;
    if (e.status === 'closed') { e.status = 'open'; e.closeReason = undefined; }
  }
  syncStatus(e);
  await e.save();
  await audit(req, 'UPDATE_QUOTE', 'quotations', String(e._id), `${e.code}${customerStatus ? ' -> ' + customerStatus : ''}`);
  res.json(await Enquiry.findById(e._id).populate(POP));
}

async function removeQuote(req, res) {
  const e = await Enquiry.findById(req.params.id);
  const q = e?.quotes.id(req.params.quoteId);
  if (!q) return res.status(404).json({ message: 'Quote not found' });
  q.deleteOne();
  syncStatus(e);
  await e.save();
  await audit(req, 'REMOVE_QUOTE', 'quotations', String(e._id), e.code);
  res.json(await Enquiry.findById(e._id).populate(POP));
}

async function setStatus(req, res) {
  const { status, reason } = req.body;
  const e = await Enquiry.findById(req.params.id);
  if (!e) return res.status(404).json({ message: 'Enquiry not found' });
  if (status === 'closed') {
    if (!reason) return res.status(400).json({ message: 'A reason is required to close an enquiry' });
    e.status = 'closed'; e.closeReason = reason;
  } else if (status === 'open') { // reopen
    e.status = 'open'; e.closeReason = undefined; syncStatus(e);
  } else return res.status(400).json({ message: 'Use close or reopen' });
  await e.save();
  await audit(req, `ENQUIRY_${status.toUpperCase()}`, 'quotations', String(e._id), `${e.code}${reason ? ': ' + reason : ''}`);
  res.json(await Enquiry.findById(e._id).populate(POP));
}

module.exports = { ...base, addQuote, updateQuote, removeQuote, setStatus };
