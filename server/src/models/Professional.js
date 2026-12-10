const mongoose = require('mongoose');
const { Schema } = mongoose;

const documentSchema = new Schema({
  docType: { type: String, enum: ['id_proof', 'address_proof', 'skill_certificate', 'photo', 'other'], required: true },
  number: String,
  fileUrl: String,
  status: { type: String, enum: ['pending', 'approved', 'rejected'], default: 'pending' },
  rejectReason: String,
  reviewedAt: Date,
  reviewedBy: String,
});

const professionalSchema = new Schema({
  name: { type: String, required: true, trim: true },
  phone: { type: String, required: true, unique: true, trim: true },
  email: { type: String, lowercase: true, trim: true },
  city: { type: String, trim: true },
  address: String,
  bio: String,
  experienceYears: { type: Number, default: 0, min: 0 },
  skills: [{ type: Schema.Types.ObjectId, ref: 'Category' }],
  documents: [documentSchema],
  // pending = awaiting verification, active = can receive jobs
  status: { type: String, enum: ['pending', 'active', 'rejected', 'suspended'], default: 'pending' },
  statusReason: String,
  isAvailable: { type: Boolean, default: true },
  workingDays: { type: [String], default: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] },
  workingFrom: { type: String, default: '09:00' },
  workingTo: { type: String, default: '18:00' },
  rating: { avg: { type: Number, default: 0 }, count: { type: Number, default: 0 } },
}, { timestamps: true });

module.exports = mongoose.model('Professional', professionalSchema);
