const mongoose = require('mongoose');
const { Schema } = mongoose;
const { tenantModel } = require('../lib/tenant');
const ref = (name) => ({ type: Schema.Types.ObjectId, ref: name });

const Setting = tenantModel('Setting', new Schema({ key: { type: String, companyUnique: true }, value: Schema.Types.Mixed }));

const Price = tenantModel('Price', new Schema({
  service: { ...ref('Service'), required: true },
  city: { type: String, default: '', trim: true },   // '' = all cities
  zone: { type: String, default: '', trim: true },   // '' = whole city
  basePrice: { type: Number, required: true, min: 0 },
  visitCharge: { type: Number, default: 0, min: 0 },
  taxPercent: { type: Number, min: 0, max: 100 },    // empty = default tax from settings
  isActive: { type: Boolean, default: true },
}, { timestamps: true }));
Price.schema.index({ company: 1, service: 1, city: 1, zone: 1 }, { unique: true });

const timelineSchema = new Schema({
  status: String, note: String, byName: String, at: { type: Date, default: Date.now },
}, { _id: false });

const Booking = tenantModel('Booking', new Schema({
  code: { type: String, companyUnique: true },
  customer: { ...ref('Customer'), required: true },
  professional: ref('Professional'),
  service: { ...ref('Service'), required: true },
  addressText: String,
  city: String,
  zone: String,
  scheduledAt: { type: Date, required: true },
  status: { type: String, enum: ['pending', 'assigned', 'in_progress', 'completed', 'cancelled'], default: 'pending' },
  timeline: [timelineSchema],
  customerNote: String,
  adminNote: String,
  media: [String],               // customer photo/video URLs
  basePrice: { type: Number, default: 0 },
  visitCharge: { type: Number, default: 0 },
  taxAmount: { type: Number, default: 0 },
  total: { type: Number, default: 0 },
  paymentStatus: { type: String, enum: ['unpaid', 'paid', 'refunded'], default: 'unpaid' },
  cancelReason: String,
}, { timestamps: true }));

const quoteSchema = new Schema({
  professional: { ...ref('Professional'), required: true },
  amount: { type: Number, required: true, min: 0 },
  message: String,
  etaDays: Number,
  customerStatus: { type: String, enum: ['pending', 'approved', 'rejected'], default: 'pending' },
  flagged: { type: Boolean, default: false },
  flagReason: String,
  createdAt: { type: Date, default: Date.now },
});

const Enquiry = tenantModel('Enquiry', new Schema({
  code: { type: String, companyUnique: true },
  customer: { ...ref('Customer'), required: true },
  service: { ...ref('Service'), required: true },
  title: { type: String, required: true },
  description: String,
  city: String,
  media: [String],
  status: { type: String, enum: ['open', 'quoted', 'accepted', 'closed'], default: 'open' },
  quotes: [quoteSchema],
  adminNote: String,
  closeReason: String,
}, { timestamps: true }));

const Payment = tenantModel('Payment', new Schema({
  code: { type: String, companyUnique: true },
  booking: ref('Booking'),
  customer: ref('Customer'),
  professional: ref('Professional'),
  amount: { type: Number, required: true, min: 0 },
  commissionAmount: { type: Number, default: 0 },
  gateway: { type: String, enum: ['razorpay', 'upi', 'card', 'cash'], default: 'razorpay' },
  gatewayRef: String,
  status: { type: String, enum: ['pending', 'success', 'failed', 'refunded', 'partially_refunded'], default: 'pending' },
  failureReason: String,
  refundAmount: { type: Number, default: 0 },
  refundReason: String,
  refundedAt: Date,
  paidAt: Date,
}, { timestamps: true }));

const Payout = tenantModel('Payout', new Schema({
  professional: { ...ref('Professional'), required: true },
  amount: { type: Number, required: true, min: 1 },
  method: { type: String, enum: ['bank', 'upi', 'cash'], default: 'bank' },
  reference: String,
  note: String,
  paidAt: { type: Date, default: Date.now },
}, { timestamps: true }));

const Complaint = tenantModel('Complaint', new Schema({
  code: { type: String, companyUnique: true },
  customer: { ...ref('Customer'), required: true },
  booking: ref('Booking'),
  professional: ref('Professional'),
  subject: { type: String, required: true },
  description: String,
  category: { type: String, enum: ['service_quality', 'payment', 'behaviour', 'delay', 'other'], default: 'other' },
  priority: { type: String, enum: ['low', 'medium', 'high'], default: 'medium' },
  status: { type: String, enum: ['open', 'in_progress', 'resolved', 'closed'], default: 'open' },
  assignedTo: ref('Admin'),
  resolution: String,
  // internal = admin-only note; non-internal = update visible to the customer
  notes: [{ text: String, internal: { type: Boolean, default: true }, byName: String, at: { type: Date, default: Date.now } }],
}, { timestamps: true }));

const Review = tenantModel('Review', new Schema({
  booking: ref('Booking'),
  customer: { ...ref('Customer'), required: true },
  professional: { ...ref('Professional'), required: true },
  rating: { type: Number, required: true, min: 1, max: 5 },
  comment: String,
  status: { type: String, enum: ['visible', 'hidden'], default: 'visible' },
  hideReason: String,
}, { timestamps: true }));

const Template = tenantModel('Template', new Schema({
  name: { type: String, required: true, trim: true },
  event: { type: String, trim: true },     // e.g. booking_confirmed
  channel: { type: String, enum: ['push', 'sms', 'email'], default: 'push' },
  subject: String,
  body: { type: String, required: true },
  isActive: { type: Boolean, default: true },
}, { timestamps: true }));

// A broadcast doubles as the delivery log
const Broadcast = tenantModel('Broadcast', new Schema({
  title: { type: String, required: true },
  body: { type: String, required: true },
  channel: { type: String, enum: ['push', 'sms', 'email'], default: 'push' },
  audience: { type: String, enum: ['customers', 'professionals', 'all'], default: 'all' },
  city: String,
  total: { type: Number, default: 0 },
  delivered: { type: Number, default: 0 },
  failed: { type: Number, default: 0 },
  simulated: { type: Boolean, default: true },
  sentBy: String,
}, { timestamps: true }));

const Banner = tenantModel('Banner', new Schema({
  title: { type: String, required: true },
  imageUrl: String,
  link: String,
  order: { type: Number, default: 0 },
  isActive: { type: Boolean, default: true },
}, { timestamps: true }));

const Faq = tenantModel('Faq', new Schema({
  question: { type: String, required: true },
  answer: { type: String, required: true },
  order: { type: Number, default: 0 },
  isActive: { type: Boolean, default: true },
}, { timestamps: true }));

const ContentPage = tenantModel('ContentPage', new Schema({
  key: { type: String, required: true, companyUnique: true, trim: true },  // terms, privacy, cancellation_policy...
  title: { type: String, required: true },
  body: { type: String, default: '' },
  isActive: { type: Boolean, default: true },
}, { timestamps: true }));

module.exports = {
  Setting, Price, Booking, Enquiry, Payment, Payout, Complaint, Review,
  Template, Broadcast, Banner, Faq, ContentPage,
};
