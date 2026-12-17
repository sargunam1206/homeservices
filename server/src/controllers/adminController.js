const { z } = require('zod');
const Admin = require('../models/Admin');
const AuditLog = require('../models/AuditLog');
const Role = require('../models/Role');
const { accessFor, clean, within, isOwnerRole, enabledModules, SUPER, OWNER } = require('../lib/access');
const { audit } = require('../middleware/auth');

const { esc } = require('../lib/crud');
// users of the current company only (the super admin's all-companies view sees everyone)
const mine = (req) => (req.company ? { company: req.company._id } : {});

const createSchema = z.object({
  name: z.string().min(2),
  email: z.string().email(),
  phone: z.string().optional(),
  password: z.string().min(6),
  role: z.string().trim().min(1, 'Choose a role'),
});
const updateSchema = z.object({
  name: z.string().min(2).optional(),
  phone: z.string().optional(),
  password: z.string().min(6).optional().or(z.literal('')),
  role: z.string().trim().min(1).optional(),
  isActive: z.boolean().optional(),
});

// There is exactly one super admin, so that role is never handed out. Roles come from the company's own list,
// and nobody can give a role that has more access than they have themselves.
async function checkRole(req, key) {
  if (key === SUPER) return 'There is only one super admin';
  if (key === OWNER) return isOwnerRole(req.admin.role) ? null : 'Only a company admin can make someone a company admin';
  const role = await Role.findOne({ key });
  if (!role) return 'Choose a valid role';
  if (!isOwnerRole(req.admin.role) && !within(role.permissions, req.permissions)) return 'You cannot give a role more access than you have';
  return null;
}
// may this person change the other user? (not someone with more access than themselves)
async function canManage(req, target) {
  if (isOwnerRole(req.admin.role)) return true;
  if (isOwnerRole(target.role)) return false;
  const role = await Role.findOne({ key: target.role });
  return !!role && within(role.permissions, req.permissions);
}

exports.list = async (req, res) => {
  const { search = '', role, page = 1, limit = 10 } = req.query;
  const q = mine(req);
  if (role) q.role = role;
  if (search) q.$or = [{ name: new RegExp(esc(search), 'i') }, { email: new RegExp(esc(search), 'i') }];
  const p = Math.max(1, +page), l = Math.min(100, +limit || 10);
  const [items, total] = await Promise.all([
    Admin.find(q).sort('-createdAt').skip((p - 1) * l).limit(l),
    Admin.countDocuments(q),
  ]);
  const roles = await Role.find();
  const names = Object.fromEntries(roles.map((r) => [`${r.company}:${r.key}`, r.name]));
  const label = (a) => (a.role === SUPER ? 'Super Admin' : a.role === OWNER ? 'Company Admin' : names[`${a.company}:${a.role}`] || a.role);
  res.json({ items: items.map((a) => ({ ...a.toJSON(), roleName: label(a) })), total, page: p, pages: Math.ceil(total / l) });
};

exports.create = async (req, res) => {
  const parsed = createSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ message: parsed.error.issues[0].message });
  if (await Admin.findOne({ email: parsed.data.email.toLowerCase() })) {
    return res.status(409).json({ message: 'Email already in use' });
  }
  const problem = await checkRole(req, parsed.data.role);
  if (problem) return res.status(problem.startsWith('Choose') ? 400 : 403).json({ message: problem });
  const admin = await Admin.create({ ...parsed.data, company: req.company._id });
  await audit(req, 'CREATE_ADMIN', 'admins', String(admin._id), `Created ${admin.email} as ${admin.role}`);
  res.status(201).json(admin);
};

exports.update = async (req, res) => {
  const parsed = updateSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ message: parsed.error.issues[0].message });
  const admin = await Admin.findOne({ _id: req.params.id, ...mine(req) });
  if (!admin) return res.status(404).json({ message: 'Admin not found' });

  if (!(await canManage(req, admin))) return res.status(403).json({ message: 'You cannot change a user who has more access than you' });
  if (parsed.data.role && parsed.data.role !== admin.role) {
    const problem = await checkRole(req, parsed.data.role);
    if (problem) return res.status(problem.startsWith('Choose') ? 400 : 403).json({ message: problem });
  }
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
  const target = await Admin.findOne({ _id: req.params.id, ...mine(req), role: { $ne: SUPER } });
  if (!target) return res.status(404).json({ message: 'Admin not found' });
  if (!(await canManage(req, target))) return res.status(403).json({ message: 'You cannot delete a user who has more access than you' });
  const admin = await Admin.findOneAndDelete({ _id: target._id });
  await audit(req, 'DELETE_ADMIN', 'admins', String(admin._id), `Deleted ${admin.email}`);
  res.json({ message: 'Deleted' });
};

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
