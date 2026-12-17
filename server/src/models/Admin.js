const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const adminSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    phone: { type: String, trim: true },
    password: { type: String, required: true, select: false, minlength: 6 },
    // 'super_admin', 'company_admin', or the key of one of the company's roles (see the Role model)
    role: { type: String, required: true, lowercase: true, trim: true },
    // empty only for the super admin, who belongs to the platform and not to a company
    company: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', index: true },
    isActive: { type: Boolean, default: true },
    lastLoginAt: Date,
  },
  { timestamps: true, toJSON: { transform: (doc, ret) => { delete ret.password; return ret; } } }
);

// the database itself allows only one super admin
adminSchema.index({ role: 1 }, { unique: true, partialFilterExpression: { role: 'super_admin' } });

adminSchema.pre('save', async function () {
  if (!this.isModified('password')) return;
  this.password = await bcrypt.hash(this.password, 10);
});

adminSchema.methods.matchPassword = function (plain) {
  return bcrypt.compare(plain, this.password);
};

module.exports = mongoose.model('Admin', adminSchema);
