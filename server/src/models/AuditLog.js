const mongoose = require('mongoose');
const { tenantModel } = require('../lib/tenant');

const auditLogSchema = new mongoose.Schema(
  {
    admin: { type: mongoose.Schema.Types.ObjectId, ref: 'Admin' },
    adminName: String,
    role: String,
    action: { type: String, required: true }, // e.g. LOGIN, CREATE_ADMIN
    module: String,
    targetId: String,
    details: String,
    ip: String,
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

auditLogSchema.index({ createdAt: -1 });

module.exports = tenantModel('AuditLog', auditLogSchema, { optional: true });
