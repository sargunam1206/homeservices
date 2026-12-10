const crud = require('../lib/crud');
const { Complaint } = require('../models/ops');
const { nextCode } = require('../models/Counter');
const { audit } = require('../middleware/auth');

const POP = [
  { path: 'customer', select: 'name phone' },
  { path: 'booking', select: 'code' },
  { path: 'professional', select: 'name' },
  { path: 'assignedTo', select: 'name' },
];

const base = crud({
  Model: Complaint, module: 'complaints', label: 'Complaint', populate: POP,
  search: ['code', 'subject'], filters: ['status', 'priority', 'category', 'assignedTo', 'customer', 'professional'],
  beforeSave: async (body, req, doc) => {
    delete body.notes; delete body.code;
    for (const k of ['booking', 'professional', 'assignedTo']) if (body[k] === '') body[k] = undefined;
    if (!doc) body.code = await nextCode('TK');
    else if (body.status && body.status !== doc.status) {
      if (['resolved', 'closed'].includes(body.status) && !(body.resolution ?? doc.resolution)) {
        throw Object.assign(new Error('Add a resolution note before resolving or closing'), { status: 400 });
      }
      // Customer-visible status update
      doc.notes.push({ text: `Status changed to ${body.status.replace('_', ' ')}`, internal: false, byName: req.admin.name });
    }
  },
});

async function addNote(req, res) {
  const c = await Complaint.findById(req.params.id);
  if (!c) return res.status(404).json({ message: 'Complaint not found' });
  if (!req.body.text?.trim()) return res.status(400).json({ message: 'Write a note first' });
  c.notes.push({ text: req.body.text.trim(), internal: req.body.internal !== false, byName: req.admin.name });
  await c.save();
  await audit(req, req.body.internal === false ? 'COMPLAINT_CUSTOMER_UPDATE' : 'COMPLAINT_NOTE', 'complaints', String(c._id), c.code);
  res.status(201).json(await Complaint.findById(c._id).populate(POP));
}

async function removeNote(req, res) {
  const c = await Complaint.findById(req.params.id);
  const n = c?.notes.id(req.params.noteId);
  if (!n) return res.status(404).json({ message: 'Note not found' });
  n.deleteOne();
  await c.save();
  await audit(req, 'COMPLAINT_NOTE_DELETE', 'complaints', String(c._id), c.code);
  res.json(await Complaint.findById(c._id).populate(POP));
}

module.exports = { ...base, addNote, removeNote };
