const mongoose = require('mongoose');

// A company using the platform. Every other record (except the super admin) belongs to one.
const color = { type: String, trim: true, match: [/^(#[0-9a-fA-F]{6})?$/, 'Colour must look like #14257A'] };

module.exports = mongoose.model('Company', new mongoose.Schema({
  name: { type: String, required: true, unique: true, trim: true },
  email: { type: String, lowercase: true, trim: true },
  phone: String,
  address: String,
  logoUrl: String,
  primaryColor: color,
  accentColor: color,
  // modules this company may use. Not set = all of them. Set by the super admin.
  modules: { type: [String], default: undefined },
  isActive: { type: Boolean, default: true },
}, {
  timestamps: true,
  // always show the full list so screens and the app never have to guess
  toJSON: { transform: (doc, ret) => { ret.modules = require('../lib/access').enabledModules(ret); return ret; } },
}));
