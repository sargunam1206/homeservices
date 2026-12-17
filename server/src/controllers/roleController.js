const Role = require('../models/Role');
const Admin = require('../models/Admin');
const { MODULE_CATALOG, ACTIONS, PLATFORM } = require('../config/permissions');
const { enabledModules, clean, isOwnerRole, OWNER, SUPER } = require('../lib/access');
const { audit } = require('../middleware/auth');

const bad = (message, status = 400) => Object.assign(new Error(message), { status });
const slug = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');

// modules a role in this company can be given access to
const usable = (company) => MODULE_CATALOG.filter((m) => !PLATFORM.includes(m.key) && enabledModules(company).includes(m.key));

// only the company's own administrator (or the super admin) may change roles
exports.ownerOnly = (req, res, next) =>
  isOwnerRole(req.admin.role) ? next() : res.status(403).json({ message: 'Only a company admin can manage roles' });

exports.list = async (req, res) => {
  const modules = usable(req.company);
  if (!req.company) return res.json({ roles: [], modules, actions: ACTIONS, canManage: false });
  const [roles, counts] = await Promise.all([
    Role.find().sort('name'),
    Admin.aggregate([{ $match: { company: req.company._id } }, { $group: { _id: '$role', n: { $sum: 1 } } }]),
  ]);
  const users = Object.fromEntries(counts.map((c) => [c._id, c.n]));
  const full = Object.fromEntries(modules.map((m) => [m.key, [...ACTIONS]]));
  res.json({
    roles: [
      { key: OWNER, name: 'Company Admin', description: 'Full access to everything your company has. Cannot be changed.', permissions: full, isSystem: true, users: users[OWNER] || 0 },
      ...roles.map((r) => ({ key: r.key, name: r.name, description: r.description, permissions: clean(r.permissions, modules.map((m) => m.key)), isSystem: false, users: users[r.key] || 0 })),
    ],
    modules, actions: ACTIONS, canManage: isOwnerRole(req.admin.role),
  });
};

const read = (req) => {
  const name = String(req.body.name || '').trim();
  if (name.length < 2) throw bad('Enter a role name');
  const permissions = clean(req.body.permissions, usable(req.company).map((m) => m.key));
  if (!Object.keys(permissions).length) throw bad('Give this role access to at least one module');
  return { name, description: String(req.body.description || '').trim(), permissions };
};

exports.create = async (req, res) => {
  const data = read(req);
  const key = slug(data.name);
  if (!key || [SUPER, OWNER].includes(key)) throw bad('Choose a different role name');
  if (await Role.exists({ key })) throw bad('A role with this name already exists', 409);
  const role = await Role.create({ ...data, key });
  await audit(req, 'CREATE_ROLE', 'admins', String(role._id), role.name);
  res.status(201).json(role);
};

exports.update = async (req, res) => {
  const role = await Role.findOne({ key: req.params.key });
  if (!role) throw bad('Role not found', 404);
  role.set(read(req));
  await role.save();
  await audit(req, 'UPDATE_ROLE', 'admins', String(role._id), role.name);
  res.json(role);
};

exports.remove = async (req, res) => {
  const role = await Role.findOne({ key: req.params.key });
  if (!role) throw bad('Role not found', 404);
  const n = await Admin.countDocuments({ company: req.company._id, role: role.key });
  if (n) throw bad(`${n} user${n > 1 ? 's have' : ' has'} this role. Give them another role first`, 409);
  await role.deleteOne();
  await audit(req, 'DELETE_ROLE', 'admins', String(role._id), role.name);
  res.json({ message: 'Deleted' });
};

// modules a company can be given (for the super admin's company form)
exports.catalog = (req, res) => res.json(MODULE_CATALOG.filter((m) => !PLATFORM.includes(m.key)));
