const mongoose = require('mongoose');
const { tenantModel } = require('../lib/tenant');

// A role belongs to one company and lists what its users may do: { bookings: ['view', 'edit'], ... }
// (the super admin and "company_admin" are built in and have no record here)
module.exports = tenantModel('Role', new mongoose.Schema({
  key: { type: String, required: true, companyUnique: true, lowercase: true, trim: true, match: /^[a-z0-9_]+$/ },
  name: { type: String, required: true, trim: true },
  description: { type: String, trim: true },
  permissions: { type: mongoose.Schema.Types.Mixed, default: {} },
}, { timestamps: true, minimize: false }));
