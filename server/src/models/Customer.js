const mongoose = require('mongoose');
const { tenantModel } = require('../lib/tenant');

const addressSchema = new mongoose.Schema({
  label: { type: String, default: 'Home' }, // Home / Work / Other
  line1: { type: String, required: true },
  area: String,
  city: String,
  pincode: String,
  isDefault: { type: Boolean, default: false },
});

const customerSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    phone: { type: String, required: true, companyUnique: true, trim: true },
    email: { type: String, lowercase: true, trim: true },
    addresses: [addressSchema],
    status: { type: String, enum: ['active', 'blocked'], default: 'active' },
    blockReason: String,
    blockedAt: Date,
    blockedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'Admin' },
  },
  { timestamps: true }
);

customerSchema.index({ name: 'text', email: 'text' });

module.exports = tenantModel('Customer', customerSchema);
