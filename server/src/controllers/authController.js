const jwt = require('jsonwebtoken');
const { z } = require('zod');
const Admin = require('../models/Admin');
const { ROLE_PERMISSIONS } = require('../config/permissions');
const { audit } = require('../middleware/auth');

const sign = (id) =>
  jwt.sign({ id }, process.env.JWT_SECRET, { expiresIn: process.env.JWT_EXPIRES || '8h' });

const publicAdmin = (a) => ({
  id: a._id, name: a.name, email: a.email, phone: a.phone, role: a.role,
  permissions: ROLE_PERMISSIONS[a.role] || {},
});

exports.login = async (req, res) => {
  const parsed = z.object({ email: z.string().email(), password: z.string().min(1) }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ message: 'Email and password are required' });

  const admin = await Admin.findOne({ email: parsed.data.email.toLowerCase() }).select('+password');
  if (!admin || !(await admin.matchPassword(parsed.data.password))) {
    return res.status(401).json({ message: 'Invalid email or password' });
  }
  if (!admin.isActive) return res.status(403).json({ message: 'Account is disabled' });

  admin.lastLoginAt = new Date();
  await admin.save();
  req.admin = admin;
  await audit(req, 'LOGIN', 'auth', String(admin._id), 'Admin logged in');

  res.json({ token: sign(admin._id), admin: publicAdmin(admin) });
};

exports.me = (req, res) => res.json({ admin: publicAdmin(req.admin) });

exports.updateProfile = async (req, res) => {
  const parsed = z.object({ name: z.string().trim().min(2), phone: z.string().trim().optional() }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ message: 'Enter a valid name' });
  req.admin.name = parsed.data.name;
  req.admin.phone = parsed.data.phone;
  await req.admin.save();
  await audit(req, 'UPDATE_PROFILE', 'auth', String(req.admin._id), 'Profile updated');
  res.json({ admin: publicAdmin(req.admin) });
};

exports.changePassword =async (req, res) => {
  const parsed = z
    .object({ currentPassword: z.string(), newPassword: z.string().min(6) })
    .safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ message: 'New password must be at least 6 characters' });

  const admin = await Admin.findById(req.admin._id).select('+password');
  if (!(await admin.matchPassword(parsed.data.currentPassword))) {
    return res.status(400).json({ message: 'Current password is incorrect' });
  }
  admin.password = parsed.data.newPassword;
  await admin.save();
  await audit(req, 'CHANGE_PASSWORD', 'auth', String(admin._id), 'Password changed');
  res.json({ message: 'Password updated' });
};
