const Upload = require('../models/Upload');
const { runUnscoped } = require('../lib/tenant');

const bad = (message, status = 400) => Object.assign(new Error(message), { status });

// which modules allow each kind of upload
const PURPOSES = {
  document: ['professionals'],
  attachment: ['bookings', 'quotations'],
  image: ['categories', 'content'],
  logo: ['companies'],
};

// decide the type from the file's first bytes, never from what the browser claims
function detect(b) {
  if (b.length < 12) return null;
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  if (b.toString('hex', 0, 4) === '89504e47') return 'image/png';
  if (b.toString('ascii', 0, 4) === 'RIFF' && b.toString('ascii', 8, 12) === 'WEBP') return 'image/webp';
  if (b.toString('ascii', 0, 5) === '%PDF-') return 'application/pdf';
  return null;
}

// POST /api/files?purpose=document  (body = the raw file)
async function upload(req, res) {
  const { purpose } = req.query;
  if (!Object.hasOwn(PURPOSES, purpose)) throw bad('Unknown upload purpose');
  const perms = req.permissions || {};
  if (!PURPOSES[purpose].some((m) => perms[m]?.includes('create') || perms[m]?.includes('edit'))) {
    throw bad('You do not have permission to upload this', 403);
  }
  if (purpose !== 'logo' && !req.company) throw bad('Select a company first to upload files');
  if (!Buffer.isBuffer(req.body) || !req.body.length) throw bad('No file received');

  const mime = detect(req.body);
  if (!mime) throw bad('Only JPG, PNG, WebP or PDF files are allowed');
  const isPublic = purpose === 'image' || purpose === 'logo';
  if (isPublic && mime === 'application/pdf') throw bad('Choose an image file');

  let name = 'file';
  try { name = decodeURIComponent(req.headers['x-file-name'] || 'file'); } catch { /* keep default */ }
  const doc = {
    name: name.replace(/[^\w. ()-]/g, '_').slice(-120), mime, size: req.body.length, data: req.body,
    purpose, visibility: isPublic ? 'public' : 'private', uploadedBy: req.admin._id,
  };
  const file = purpose === 'logo' ? await runUnscoped(() => Upload.create(doc)) : await Upload.create(doc);
  res.status(201).json({ url: `/api/files/${file._id}`, name: file.name, mime });
}

function send(res, file, cache) {
  res.set({
    'Content-Type': file.mime,
    'Content-Disposition': `inline; filename="${file.name}"`,
    'Cache-Control': cache,
  });
  res.send(file.data);
}

// public images need no login; anything else falls through to the protected handler
async function servePublic(req, res, next) {
  const file = await runUnscoped(() => Upload.findOne({ _id: req.params.id, visibility: 'public' }).select('+data'));
  if (!file) return next();
  res.set('Cross-Origin-Resource-Policy', 'cross-origin');
  send(res, file, 'public, max-age=86400');
}

async function servePrivate(req, res) {
  const file = await Upload.findById(req.params.id).select('+data'); // scoped to the caller's company
  if (!file) return res.status(404).json({ message: 'File not found' });
  if (file.purpose === 'document' && !req.permissions?.professionals?.includes('view')) {
    return res.status(403).json({ message: 'You do not have permission to view this file' });
  }
  send(res, file, 'private, no-store');
}

// remove a private file once nothing refers to it any more
async function deleteFile(url) {
  const id = /^\/api\/files\/([a-f0-9]{24})$/.exec(url || '')?.[1];
  if (id) await Upload.deleteOne({ _id: id, visibility: 'private' });
}

module.exports = { upload, servePublic, servePrivate, deleteFile };
