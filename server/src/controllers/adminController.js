const { z } = require('zod');
const Admin = require('../models/Admin');
const AuditLog = require('../models/AuditLog');
const { ROLE_PERMISSIONS } = require('../config/permissions');
const { audit } = require('../middleware/auth');

const ROLES = ['super_admin', 'operations', 'finance', 'support'];

const createSchema = z.object({
  name: z.string().min(2),
  email: z.string().email(),
  phone: z.string().optional(),
  password: z.string().min(6),
  role: z.enum(ROLES),
});
const updateSchema = z.object({
  name: z.string().min(2).optional(),
  phone: z.string().optional(),
  password: z.string().min(6).optional().or(z.literal('')),
  role: z.enum(ROLES).optional(),
  isActive: z.boolean().optional(),
});

exports.list = async (req, res) => {
  const { search = '', role, page = 1, limit = 10 } = req.query;
  const q = {};
  if (role) q.role = role;
  if (search) q.$or = [{ name: new RegExp(search, 'i') }, { email: new RegExp(search, 'i') }];
  const p = Math.max(1, +page), l = Math.min(100, +limit || 10);
  const [items, total] = await Promise.all([
    Admin.find(q).sort('-createdAt').skip((p - 1) * l).limit(l),
    Admin.countDocuments(q),
  ]);
  res.json({ items, total, page: p, pages: Math.ceil(total / l) });
};

exports.create = async (req, res) => {
  const parsed = createSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ message: parsed.error.issues[0].message });
  if (await Admin.findOne({ email: parsed.data.email.toLowerCase() })) {
    return res.status(409).json({ message: 'Email already in use' });
  }
  const admin = await Admin.create(parsed.data);
  await audit(req, 'CREATE_ADMIN', 'admins', String(admin._id), `Created ${admin.email} as ${admin.role}`);
  res.status(201).json(admin);
};

exports.update = async (req, res) => {
  const parsed = updateSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ message: parsed.error.issues[0].message });
  const admin = await Admin.findById(req.params.id);
  if (!admin) return res.status(404).json({ message: 'Admin not found' });

  const isSelf = String(admin._id) === String(req.admin._id);
  if (isSelf && (parsed.data.isActive === false || (parsed.data.role && parsed.data.role !== admin.role))) {
    return res.status(400).json({ message: 'You cannot change your own role or disable yourself' });
  }
  const { password, ...rest } = parsed.data;
  Object.assign(admin, rest);
  if (password) admin.password = password;
  await admin.save();
  await audit(req, 'UPDATE_ADMIN', 'admins', String(admin._id), `Updated ${admin.email}`);
  res.json(admin);
};

exports.remove = async (req, res) => {
  if (req.params.id === String(req.admin._id)) {
    return res.status(400).json({ message: 'You cannot delete yourself' });
  }
  const admin = await Admin.findByIdAndDelete(req.params.id);
  if (!admin) return res.status(404).json({ message: 'Admin not found' });
  await audit(req, 'DELETE_ADMIN', 'admins', String(admin._id), `Deleted ${admin.email}`);
  res.json({ message: 'Deleted' });
};

exports.roles = (req, res) => res.json(ROLE_PERMISSIONS);

exports.auditLogs = async (req, res) => {
  const { page = 1, limit = 20, module, action } = req.query;
  const q = {};
  if (module) q.module = module;
  if (action) q.action = new RegExp(action, 'i');
  const p = Math.max(1, +page), l = Math.min(100, +limit || 20);
  const [items, total] = await Promise.all([
    AuditLog.find(q).sort('-createdAt').skip((p - 1) * l).limit(l),
    AuditLog.countDocuments(q),
  ]);
  res.json({ items, total, page: p, pages: Math.ceil(total / l) });
};
