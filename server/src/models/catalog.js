const mongoose = require('mongoose');
const { Schema } = mongoose;
const { tenantModel } = require('../lib/tenant');
const ref = (name) => ({ type: Schema.Types.ObjectId, ref: name });

const Category = tenantModel('Category', new Schema({
  name: { type: String, required: true, companyUnique: true, trim: true },
  icon: String,       // emoji or short text
  image: String,      // image URL
  description: String,
  order: { type: Number, default: 0 },
  isActive: { type: Boolean, default: true },
}, { timestamps: true }));

const SubCategory = tenantModel('SubCategory', new Schema({
  category: { ...ref('Category'), required: true },
  name: { type: String, required: true, trim: true },
  icon: String,
  image: String,
  order: { type: Number, default: 0 },
  isActive: { type: Boolean, default: true },
}, { timestamps: true }));

const Service = tenantModel('Service', new Schema({
  category: { ...ref('Category'), required: true },
  subCategory: ref('SubCategory'),
  name: { type: String, required: true, trim: true },
  description: String,
  icon: String,
  image: String,
  // direct = customer books at a fixed price; enquiry = professionals send quotes
  bookingType: { type: String, enum: ['direct', 'enquiry'], default: 'direct' },
  isActive: { type: Boolean, default: true },
}, { timestamps: true }));

const ServiceArea = tenantModel('ServiceArea', new Schema({
  city: { type: String, required: true, companyUnique: true, trim: true },
  state: { type: String, default: 'Tamil Nadu' },
  zones: [{ name: { type: String, required: true }, pincodes: [String] }],
  isActive: { type: Boolean, default: true },
}, { timestamps: true }));

module.exports = { Category, SubCategory, Service, ServiceArea };
