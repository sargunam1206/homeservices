const mongoose = require('mongoose');
const { tenantModel } = require('../lib/tenant');

// Uploaded files live in the database: they are backed up with it, separated by company,
// and never sit in a web-served folder.
module.exports = tenantModel('Upload', new mongoose.Schema({
  name: String,
  mime: { type: String, required: true },
  size: Number,
  data: { type: Buffer, required: true, select: false },
  purpose: { type: String, enum: ['document', 'attachment', 'image', 'logo'], required: true },
  visibility: { type: String, enum: ['public', 'private'], required: true },
  uploadedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'Admin' },
}, { timestamps: true }), { optional: true }); // logos are platform files without a company
