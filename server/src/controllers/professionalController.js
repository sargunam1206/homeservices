const crud = require('../lib/crud');
const Professional = require('../models/Professional');
const { Booking, Payment, Payout, Review } = require('../models/ops');
const { audit } = require('../middleware/auth');
const { deleteFile } = require('./fileController');

const base = crud({
  Model: Professional, module: 'professionals', label: 'Professional', search: ['name', 'phone', 'email'],
  filters: ['status', 'city', 'isAvailable'], populate: { path: 'skills', select: 'name' },
  beforeSave: async (body, req, doc) => {
    // status and rating are changed through their own actions
    delete body.status; delete body.statusReason; delete body.rating;
    // documents can be added, changed and removed here; approval stays on the profile
    if (!doc) body.documents = [].concat(body.documents || []).filter((d) => d?.docType).map(fields);
    else {
      if (body.documents) req.unusedFiles = mergeDocuments(doc, body.documents);
      delete body.documents;
    }
  },
  // only after a successful save, so a rejected edit never loses a file
  afterSave: async (d, req) => { for (const url of req.unusedFiles || []) await deleteFile(url); },
  afterDelete: async (d) => { for (const x of d.documents) await deleteFile(x.fileUrl); },
  canDelete: async (d) => ((await Booking.exists({ professional: d._id })) ? 'This professional has jobs on record. Suspend them instead' : null),
  extraQuery: async (req) => (req.query.docStatus ? { 'documents.status': req.query.docStatus } : {}),
});

const fields = ({ docType, number, fileUrl }) => ({ docType, number: number || '', fileUrl: fileUrl || '' });

// Apply the edit form's document list: rows kept (by _id), added and removed.
// Returns the files that are no longer referenced.
function mergeDocuments(doc, list) {
  const rows = [].concat(list || []).filter((d) => d?.docType);
  const kept = new Set(rows.map((d) => String(d._id || '')));
  const unused = [];
  for (const d of [...doc.documents]) {
    if (kept.has(String(d._id))) continue;
    unused.push(d.fileUrl);
    doc.documents.pull(d._id);
  }
  for (const row of rows) {
    const d = row._id && doc.documents.id(row._id);
    const next = fields(row);
    if (!d) { doc.documents.push(next); continue; }
    if (d.docType === next.docType && (d.number || '') === next.number && (d.fileUrl || '') === next.fileUrl) continue;
    if (d.fileUrl !== next.fileUrl) unused.push(d.fileUrl);
    // a changed document has to be reviewed again
    d.set({ ...next, status: 'pending', rejectReason: undefined, reviewedAt: undefined, reviewedBy: undefined });
  }
  return unused;
}

// Earnings summary from payments and payouts
async function earningsOf(id) {
  const [pay] = await Payment.aggregate([
    { $match: { professional: id, status: { $in: ['success', 'refunded', 'partially_refunded'] } } },
    { $group: { _id: null, gross: { $sum: '$amount' }, refunds: { $sum: '$refundAmount' }, commission: { $sum: '$commissionAmount' }, count: { $sum: 1 } } },
  ]);
  const [out] = await Payout.aggregate([{ $match: { professional: id } }, { $group: { _id: null, paid: { $sum: '$amount' } } }]);
  const g = pay || { gross: 0, refunds: 0, commission: 0, count: 0 };
  const net = g.gross - g.refunds - g.commission;
  return { gross: g.gross, refunds: g.refunds, commission: g.commission, net, paid: out?.paid || 0, due: net - (out?.paid || 0), payments: g.count };
}

async function profile(req, res) {
  const p = await Professional.findById(req.params.id).populate('skills', 'name');
  if (!p) return res.status(404).json({ message: 'Professional not found' });
  const [jobs, earnings, reviews, stats] = await Promise.all([
    Booking.find({ professional: p._id }).sort('-scheduledAt').limit(15).populate('service', 'name').populate('customer', 'name'),
    earningsOf(p._id),
    Review.find({ professional: p._id }).sort('-createdAt').limit(5).populate('customer', 'name'),
    Booking.aggregate([{ $match: { professional: p._id } }, { $group: { _id: '$status', n: { $sum: 1 } } }]),
  ]);
  res.json({ professional: p, jobs, earnings, reviews, jobStats: Object.fromEntries(stats.map((s) => [s._id, s.n])) });
}

async function setStatus(req, res) {
  const { status, reason } = req.body;
  if (!['pending', 'active', 'rejected', 'suspended'].includes(status)) return res.status(400).json({ message: 'Invalid status' });
  if (['rejected', 'suspended'].includes(status) && !reason) return res.status(400).json({ message: 'A reason is required' });
  const p = await Professional.findById(req.params.id);
  if (!p) return res.status(404).json({ message: 'Professional not found' });
  if (status === 'active') {
    if (!p.documents.length) return res.status(400).json({ message: 'Add and approve at least one document before activating' });
    if (p.documents.some((d) => d.status === 'pending')) return res.status(400).json({ message: 'Some documents are still pending review' });
    if (p.documents.some((d) => d.status === 'rejected')) return res.status(400).json({ message: 'Rejected documents must be replaced or removed first' });
  }
  p.status = status; p.statusReason = reason || undefined;
  await p.save();
  await audit(req, `PROFESSIONAL_${status.toUpperCase()}`, 'professionals', String(p._id), `${p.name}${reason ? ': ' + reason : ''}`);
  res.json(p);
}

async function addDocument(req, res) {
  const p = await Professional.findById(req.params.id);
  if (!p) return res.status(404).json({ message: 'Professional not found' });
  p.documents.push({ docType: req.body.docType, number: req.body.number, fileUrl: req.body.fileUrl });
  await p.save();
  await audit(req, 'ADD_DOCUMENT', 'professionals', String(p._id), `${p.name}: ${req.body.docType}`);
  res.status(201).json(p);
}

async function reviewDocument(req, res) {
  const p = await Professional.findById(req.params.id);
  const d = p?.documents.id(req.params.docId);
  if (!d) return res.status(404).json({ message: 'Document not found' });
  const { status, rejectReason, number, fileUrl } = req.body;
  if (number !== undefined) d.number = number;
  const replaced = fileUrl !== undefined && fileUrl !== d.fileUrl ? d.fileUrl : null;
  if (fileUrl !== undefined) d.fileUrl = fileUrl;
  if (status) {
    if (!['pending', 'approved', 'rejected'].includes(status)) return res.status(400).json({ message: 'Invalid status' });
    if (status === 'rejected' && !rejectReason) return res.status(400).json({ message: 'A reason is required to reject a document' });
    d.status = status; d.rejectReason = status === 'rejected' ? rejectReason : undefined;
    d.reviewedAt = new Date(); d.reviewedBy = req.admin.name;
  }
  await p.save();
  await deleteFile(replaced);
  await audit(req, `DOCUMENT_${(status || 'EDIT').toUpperCase()}`, 'professionals', String(p._id), `${p.name}: ${d.docType}${rejectReason ? ' - ' + rejectReason : ''}`);
  res.json(p);
}

async function removeDocument(req, res) {
  const p = await Professional.findById(req.params.id);
  const d = p?.documents.id(req.params.docId);
  if (!d) return res.status(404).json({ message: 'Document not found' });
  d.deleteOne();
  await p.save();
  await deleteFile(d.fileUrl);
  await audit(req, 'REMOVE_DOCUMENT', 'professionals', String(p._id), `${p.name}: ${d.docType}`);
  res.json(p);
}

module.exports = { ...base, profile, setStatus, addDocument, reviewDocument, removeDocument, earningsOf };
