const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const Company = require('../models/Company');
const { runAs, runUnscoped, current } = require('../lib/tenant');
const Admin = require('../models/Admin');
const AuditLog = require('../models/AuditLog');
const { accessFor, SUPER } = require('../lib/access');

// Verify JWT, attach req.admin / req.company and run the rest of the request inside that company
async function protect(req, res, next) {
  let admin;
  try {
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : null;
    if (!token) return res.status(401).json({ message: 'Not authenticated' });
    const { id } = jwt.verify(token, process.env.JWT_SECRET);
    admin = await Admin.findById(id);
  } catch {
    return res.status(401).json({ message: 'Invalid or expired token' });
  }
  if (!admin || !admin.isActive) return res.status(401).json({ message: 'Account disabled or not found' });

  try {
    let company = null;
    if (admin.role === SUPER) {
      // the super admin may pick one company to work in; without it they see all companies
      const picked = req.headers['x-company-id'];
      if (picked) {
        company = mongoose.isValidObjectId(picked) ? await Company.findById(picked) : null;
        if (!company) return res.status(400).json({ message: 'Company not found', code: 'COMPANY_NOT_FOUND' });
      }
    } else {
      // everyone else is locked to their own company, whatever the request says
      company = admin.company && (await Company.findById(admin.company));
      if (!company || !company.isActive) return res.status(401).json({ message: 'Your company account is inactive' });
    }
    req.admin = admin;
    req.company = company || null;
    Object.assign(req, await accessFor(admin, company)); // req.permissions, req.roleName
    if (company) runAs(company._id, () => next()).catch(next);
    else runUnscoped(() => next()).catch(next);
  } catch (e) {
    next(e);
  }
}

// Changes must be made inside one company, never in the "all companies" view
const needCompany = (req, res, next) =>
  req.method !== 'GET' && !req.company ? res.status(400).json({ message: 'Select a company first to make changes' }) : next();

const enabledFor = (req, module) => require('../lib/access').enabledModules(req.company).includes(module);

// Check module permission: authorize('customers', 'edit')
const authorize = (module, action = 'view') => (req, res, next) => {
  if (!req.permissions?.[module]?.includes(action)) {
    return res.status(403).json({ message: req.company && !enabledFor(req, module) ? 'This feature is not enabled for your company' : 'You do not have permission for this action' });
  }
  next();
};

// Write an audit entry (never throws)
async function audit(req, action, module, targetId, details) {
  try {
    // actions on companies themselves are platform-level: no company may see them in its log
    const company = module === 'companies' ? null : current()?.company || req.company?._id || req.admin?.company || null;
    await runUnscoped(() => AuditLog.create({
      company,
      admin: req.admin?._id,
      adminName: req.admin?.name,
      role: req.roleName || req.admin?.role,
      action, module, targetId, details,
      ip: req.ip,
    }));
  } catch (e) {
    console.error('Audit log failed:', e.message);
  }
}

module.exports = { protect, authorize, needCompany, audit };
