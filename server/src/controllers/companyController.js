const mongoose = require('mongoose');
const crud = require('../lib/crud');
const Company = require('../models/Company');
const Admin = require('../models/Admin');
const { Counter } = require('../models/Counter');
const Upload = require('../models/Upload');
const Role = require('../models/Role');
const { runAs } = require('../lib/tenant');
const { seedRoles } = require('../lib/access');
const { COMPANY_MODULES, ALWAYS_ON } = require('../config/permissions');
const { saveSettings } = require('../lib/settings');
const { audit } = require('../middleware/auth');

const { esc, strip } = crud;
const bad = (message, status = 400) => Object.assign(new Error(message), { status });
// records that make a company "in use"
const DATA = ['Customer', 'Professional', 'Category', 'Service', 'ServiceArea', 'Price', 'Booking', 'Enquiry',
  'Payment', 'Payout', 'Complaint', 'Review', 'Template', 'Broadcast', 'Banner', 'Faq', 'ContentPage'];

// the modules a company may use, as chosen by the super admin (unknown names are dropped, essentials stay on)
const sanitizeModules = (list) => [...new Set([...ALWAYS_ON, ...(Array.isArray(list) ? list : []).filter((m) => COMPANY_MODULES.includes(m))])];

const base = crud({
  Model: Company, module: 'companies', label: 'Company', search: ['name', 'email', 'phone'], filters: ['isActive'], sort: 'name',
  beforeSave: async (body) => { if ('modules' in body) body.modules = sanitizeModules(body.modules); },
});

// A new company is created together with its first admin, so someone can sign in to it
async function create(req, res) {
  const { adminName, adminEmail, adminPassword, ...body } = strip(req.body);
  const name = String(body.name || '').trim();
  if (!name) throw bad('Company name is required');
  const email = String(adminEmail || '').trim().toLowerCase();
  if (!adminName || !/^\S+@\S+\.\S+$/.test(email) || String(adminPassword || '').length < 6) {
    throw bad('Enter the company admin name, a valid email and a password of at least 6 characters');
  }
  if (await Company.findOne({ name: new RegExp(`^${esc(name)}$`, 'i') })) throw bad('That name already exists', 409);
  if (await Admin.findOne({ email })) throw bad('Email already in use', 409);

  if ('modules' in body) body.modules = sanitizeModules(body.modules);
  const company = await Company.create(body);
  try {
    await Admin.create({ name: adminName, email, password: adminPassword, role: 'company_admin', company: company._id });
  } catch (e) {
    await company.deleteOne();
    throw e;
  }
  await seedRoles(company._id);
  await runAs(company._id, () => saveSettings('app', { supportPhone: company.phone || '', supportEmail: company.email || '' }));
  await audit(req, 'CREATE_COMPANY', 'companies', String(company._id), company.name);
  res.status(201).json(company);
}

async function remove(req, res) {
  const company = await Company.findById(req.params.id);
  if (!company) return res.status(404).json({ message: 'Company not found' });
  const inUse = await runAs(company._id, async () => {
    for (const name of DATA) if (await mongoose.model(name).exists({})) return true;
    return false;
  });
  if (inUse) return res.status(409).json({ message: 'This company has data. Deactivate it instead' });

  await runAs(company._id, () => mongoose.model('Setting').deleteMany({}));
  await runAs(company._id, () => Upload.deleteMany({}));
  await runAs(company._id, () => Role.deleteMany({}));
  await Counter.deleteMany({ _id: new RegExp(`^${company._id}:`) });
  await Admin.deleteMany({ company: company._id, role: { $ne: 'super_admin' } });
  await company.deleteOne();
  await audit(req, 'DELETE_COMPANY', 'companies', String(company._id), company.name);
  res.json({ message: 'Deleted' });
}

module.exports = { ...base, create, remove };
